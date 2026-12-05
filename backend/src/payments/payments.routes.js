import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireIdempotencyKey } from '../middleware/require-idempotency-key.js';
import { AppError } from '../utils/app-error.js';
import {
    createPaymentSchema,
    paymentParamsSchema,
} from './payments.schemas.js';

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
}) {
    const router = Router();
    const authenticate = requireAuth(authService);

    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    // Confirmation stays disabled until the sandbox trust and transaction gates pass.
    router.post('/webhook', () => {
        throw new AppError(
            503,
            'PAYMENT_PROVIDER_UNAVAILABLE',
            'Payment confirmation is temporarily disabled',
        );
    });

    // POST /api/payments
    router.post(
        '/',
        authenticate,
        requireRole('VENDOR', 'VISITOR'),
        requireIdempotencyKey,
        validateBody(createPaymentSchema),
        async (req, res) => {
            if (req.auth.user.role === 'VISITOR' && req.body.ticketOrderId) {
                throw new AppError(
                    503,
                    'PAYMENT_PROVIDER_UNAVAILABLE',
                    'Ticket payments are temporarily disabled',
                );
            }

            const result = await paymentsService.createPayment({
                userId: req.auth.user.id,
                role: req.auth.user.role,
                body: req.body,
                idempotencyKey: req.idempotencyKey,
            });
            if (result.location) {
                res.setHeader('Location', result.location);
            }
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
            });
            res.status(200).json(result);
        },
    );

    return router;
}
