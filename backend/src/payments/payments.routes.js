import { raw, Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireIdempotencyKey } from '../middleware/require-idempotency-key.js';
import { AppError } from '../utils/app-error.js';
import {
    createPaymentSchema,
    paymentParamsSchema,
    refundParamsSchema,
} from './payments.schemas.js';
import { webhookBytes } from './sandbox-protocol.js';

function parseRequest(schema, value) {
    const result = schema.safeParse(value);
    if (!result.success) {
        const details = result.error.issues.map((issue) => ({
            field: issue.path.join('.') || 'request',
            code: issue.code,
            message: issue.message,
        }));
        throw new AppError(422, 'VALIDATION_ERROR', 'Request validation failed', details);
    }
    return result.data;
}

export function createPaymentsRouter({
    authService,
    paymentsService,
    sandboxAvailable = () => false,
}) {
    const router = Router();
    const authenticate = requireAuth(authService);

    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    // POST /api/payments
    router.post(
        '/',
        authenticate,
        requireRole('VENDOR', 'VISITOR'),
        requireIdempotencyKey,
        validateBody(createPaymentSchema),
        async (req, res) => {
            if (!await sandboxAvailable()) throw new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Payment sandbox is unavailable');
            const result = await paymentsService.createPayment({
                userId: req.auth.user.id, role: req.auth.user.role, body: req.body, idempotencyKey: req.idempotencyKey,
            });
            if (result.location) res.location(result.location);
            res.status(result.status).json(result.body);
        },
    );

    // GET /api/payments/:paymentId
    router.get(
        '/:paymentId',
        authenticate,
        requireRole('VENDOR', 'VISITOR', 'ORGANIZER'),
        async (req, res) => {
            const { paymentId } = parseRequest(paymentParamsSchema, req.params);
            const result = await paymentsService.getPaymentById({
                userId: req.auth.user.id,
                role: req.auth.user.role,
                paymentId,
                allowQr: await sandboxAvailable(),
            });
            res.status(200).json(result);
        },
    );

    return router;
}

// Mounted before the general JSON parser so the signature covers the transmitted bytes.
export function createPaymentsWebhook(paymentEvents) {
    return [
        (req, res, next) => {
            res.set('Cache-Control', 'no-store');
            if (!paymentEvents) throw new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Payment sandbox is unavailable');
            if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.get('Content-Type') ?? '')) {
                throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Expected application/json');
            }
            next();
        },
        raw({ type: () => true, limit: webhookBytes, inflate: false }),
        async (req, res) => {
            const result = await paymentEvents.receive(req.body, req.get('X-EventHub-Timestamp'), req.get('X-EventHub-Signature'));
            res.status(202).json(result);
        },
    ];
}

export function createRefundReadRouter({ authService, paymentsService }) {
    const router = Router();
    router.get('/:refundId', requireAuth(authService), requireRole('VISITOR', 'VENDOR', 'ORGANIZER'), async (req, res) => {
        res.set('Cache-Control', 'no-store');
        const { refundId } = parseRequest(refundParamsSchema, req.params);
        res.json(await paymentsService.getRefundById({ userId: req.auth.user.id, role: req.auth.user.role, refundId }));
    });
    return router;
}
