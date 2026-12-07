import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { AppError } from '../utils/app-error.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireIdempotencyKey } from '../middleware/require-idempotency-key.js';
import { parseBoothRequest } from './public-booths.js';
import { parseTicketRequest } from './public-ticket-types.js';
import { admissionStates } from '../tickets/attendees.service.js';
import { listMyApplicationsQuerySchema } from '../vendorApplication/vendor-applications.schemas.js';

const positiveIntegerQuery = z.string()
    .regex(/^[1-9][0-9]*$/)
    .max(5)
    .transform(Number);

const listEventsQuerySchema = z.strictObject({
    page: positiveIntegerQuery
        .pipe(z.number().int().min(1).max(10000))
        .optional()
        .default(1),
    limit: positiveIntegerQuery
        .pipe(z.number().int().min(1).max(50))
        .optional()
        .default(20),
    q: z.string().trim().min(1).max(100).optional(),
    upcoming: z.enum(['true']).optional(),
    status: z.string().transform(value => value.split(',')).pipe(z.array(z.enum([
        'DRAFT', 'VENDOR_OPEN', 'PUBLISHED', 'ONGOING', 'COMPLETED', 'CANCELLED',
    ])).min(1).max(6)).optional(),
});

const eventIdSchema = z.string()
    .regex(/^[1-9][0-9]{0,18}$/)
    .refine(
        (value) => (
            /^[1-9][0-9]{0,18}$/.test(value)
            && BigInt(value) <= 9223372036854775807n
        ),
        { error: 'Invalid event ID' },
    );

function parseEventId(value) {
    const parsed = eventIdSchema.safeParse(value);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid event ID');
    return parsed.data;
}

function organizerRouter(authService) {
    const router = Router();
    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
    router.use(requireAuth(authService), requireRole('ORGANIZER'));
    return router;
}

export function createOrganizerProfileRouter({ authService, organizerEventsService }) {
    const router = organizerRouter(authService);
    router.get('/', async (req, res) => {
        res.json({ data: await organizerEventsService.getMyProfile(req.auth.user.id) });
    });
    return router;
}

export function createOrganizerEventsRouter({
    authService,
    organizerEventsService,
}) {
    const router = organizerRouter(authService);

    router.get('/events', async (req, res) => {
        const parsed = listEventsQuerySchema.safeParse(req.query);

        if (!parsed.success) {
            throw new AppError(
                400,
                'VALIDATION_ERROR',
                'Invalid pagination query',
            );
        }

        const result = await organizerEventsService.listMyEvents({
            userId: req.auth.user.id,
            ...parsed.data,
        });

        res.status(200).json(result);
    });

    router.get('/events/:eventId', async (req, res) => {
        const event = await organizerEventsService.getMyEvent({
            userId: req.auth.user.id,
            eventId: parseEventId(req.params.eventId),
        });

        res.status(200).json({
            data: event,
        });
    });

    router.get('/events/:eventId/booths', async (req, res) => {
        const input = parseBoothRequest(req.params.eventId, req.query);
        if (input.bookableForMe) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid Organizer booth filter');
        res.json(await organizerEventsService.listBooths(req.auth.user.id, input));
    });

    router.get('/events/:eventId/ticket-types', async (req, res) => {
        const input = parseTicketRequest(req.params.eventId, req.query);
        res.json(await organizerEventsService.listTicketTypes(req.auth.user.id, input));
    });

    router.get('/events/:eventId/vendor-applications', async (req, res) => {
        const parsed = listMyApplicationsQuerySchema.omit({ eventId: true }).safeParse(req.query);
        if (!parsed.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid application filters');
        res.json(await organizerEventsService.listApplications(req.auth.user.id, parseEventId(req.params.eventId), parsed.data));
    });

    const financeStatuses = {
        payments: ['PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED'],
        refunds: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'],
        payouts: ['PENDING', 'READY', 'PROCESSING', 'PAID', 'FAILED'],
    };
    const financePagination = {
        page: positiveIntegerQuery.pipe(z.number().min(1).max(10000)).default(1),
        pageSize: positiveIntegerQuery.pipe(z.number().min(1).max(100)).default(20),
    };
    for (const [kind, statuses] of Object.entries(financeStatuses)) {
        router.get(`/events/:eventId/${kind}`, async (req, res) => {
            const query = z.strictObject({
                ...financePagination,
                status: z.enum(statuses).optional(),
            }).safeParse(req.query);
            if (!query.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid financial filters');
            res.json(await organizerEventsService.finance.list(req.auth.user.id, parseEventId(req.params.eventId), kind, query.data));
        });
    }
    router.get('/events/:eventId/payouts/:payoutId', async (req, res) => {
        const payoutId = eventIdSchema.safeParse(req.params.payoutId);
        if (!payoutId.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid payout ID');
        const query = z.strictObject(financePagination).safeParse(req.query);
        if (!query.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid allocation pagination');
        res.json(await organizerEventsService.finance.detail(req.auth.user.id, parseEventId(req.params.eventId), payoutId.data, query.data));
    });

    const attendeeQuery = z.strictObject({
        ...financePagination,
        q: z.string().trim().min(1).max(100).optional(),
        status: z.enum(['ACTIVE', 'USED', 'CANCELLED', 'EXPIRED', 'REFUNDED']).optional(),
        admissionStatus: z.enum(admissionStates).optional(),
    });
    router.get('/events/:eventId/attendees', async (req, res) => {
        const query = attendeeQuery.safeParse(req.query);
        if (!query.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid attendee filters');
        res.json(await organizerEventsService.listAttendees(req.auth.user.id, parseEventId(req.params.eventId), query.data));
    });
    router.post('/events/:eventId/check-ins',
        validateBody(z.strictObject({ qrToken: z.string().trim().regex(/^[0-9a-f]{64}$/) })),
        async (req, res) => {
            res.json(await organizerEventsService.checkIn(req.auth.user.id, parseEventId(req.params.eventId), req.body.qrToken));
        });
    router.get('/events/:eventId/analytics', async (req, res) => {
        if (Object.keys(req.query).length) throw new AppError(422, 'VALIDATION_ERROR', 'Unexpected analytics filters');
        res.json(await organizerEventsService.analytics(req.auth.user.id, parseEventId(req.params.eventId)));
    });

    router.post('/events/:eventId/publish', requireIdempotencyKey, validateBody(z.strictObject({})), async (req, res) => {
        const result = await organizerEventsService.publish({
            userId: req.auth.user.id,
            eventId: parseEventId(req.params.eventId),
            idempotencyKey: req.idempotencyKey,
        });
        res.status(result.status).json(result.body);
    });

    return router;
}

//GET /api/organizer/events
//GET /api/organizer/events?page=2&limit=10
//เราไม่รับ userId หรือ organizerProfileId จาก query หากส่งเพิ่มจะถูกปฏิเสธด้วย 400 เพราะใช้ strictObject
