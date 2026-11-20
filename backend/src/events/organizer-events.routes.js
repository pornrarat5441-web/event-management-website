import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { AppError } from '../utils/app-error.js';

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

export function createOrganizerEventsRouter({
    authService,
    organizerEventsService,
}) {
    const router = Router();

    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    router.use(requireAuth(authService));
    router.use(requireRole('ORGANIZER'));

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
            page: parsed.data.page,
            limit: parsed.data.limit,
        });

        res.status(200).json(result);
    });

    router.get('/events/:eventId', async (req, res) => {
        const parsed = eventIdSchema.safeParse(req.params.eventId);

        if (!parsed.success) {
            throw new AppError(
                400,
                'VALIDATION_ERROR',
                'Invalid event ID',
            );
        }

        const event = await organizerEventsService.getMyEvent({
            userId: req.auth.user.id,
            eventId: parsed.data,
        });

        res.status(200).json({
            data: event,
        });
    });

    return router;
}

//GET /api/organizer/events
//GET /api/organizer/events?page=2&limit=10
//เราไม่รับ userId หรือ organizerProfileId จาก query หากส่งเพิ่มจะถูกปฏิเสธด้วย 400 เพราะใช้ strictObject