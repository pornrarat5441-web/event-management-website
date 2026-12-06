import { Router } from 'express';

import {
    requireAuth,
} from '../middleware/require-auth.js';

import {
    requireRole,
} from '../middleware/require-role.js';

import {
    validateBody,
} from '../middleware/validate-body.js';

import {
    requireIdempotencyKey,
} from '../middleware/require-idempotency-key.js';

import {
    createTicketOrderSchema,
    listMyTicketOrdersQuerySchema,
    ticketOrderParamsSchema,
    emptyBodySchema,
} from './ticket-orders.schemas.js';

import { AppError } from '../utils/app-error.js';

// ตรวจสอบ Query หรือ Params ด้วย Zod
function parseRequest(schema, value) {

    const result = schema.safeParse(value);

    if (!result.success) {

        const details = result.error.issues.map(
            (issue) => ({
                field: issue.path.join('.') || 'request',
                code: issue.code,
                message: issue.message,
            }),
        );

        throw new AppError(
            422,
            'VALIDATION_ERROR',
            'Request validation failed',
            details,
        );
    }

    return result.data;
}

export function createTicketOrdersRouter({
    authService,
    ticketOrdersService,
    sandboxAvailable = () => false,
}) {

    const router = Router();


    // ป้องกันการเก็บ Cache ของข้อมูลคำสั่งซื้อ
    router.use((req, res, next) => {

        res.setHeader(
            'Cache-Control',
            'no-store',
        );

        next();
    });


    // ต้องเข้าสู่ระบบก่อน
    router.use(requireAuth(authService));


    // ใช้ได้เฉพาะบัญชี Visitor
    router.use(requireRole('VISITOR'));


    // POST /api/ticket-orders
    // สร้างคำสั่งซื้อตั๋ว
    router.post(
        '/',

        requireIdempotencyKey,

        validateBody(createTicketOrderSchema),

        async (req, res) => {

            const result =
                await ticketOrdersService.createTicketOrder({

                    userId: req.auth.user.id,

                    body: req.body,

                    idempotencyKey: req.idempotencyKey,
                });


            // ระบุตำแหน่งของคำสั่งซื้อที่สร้างขึ้น
            if (result.location) {

                res.setHeader(
                    'Location',
                    result.location,
                );
            }


            return res
                .status(result.status)
                .json(result.body);
        },
    );

    router.get('/recovery', requireIdempotencyKey, async (req, res) => {
        const body = parseRequest(createTicketOrderSchema, req.query);
        res.json(await ticketOrdersService.recoverBooking({
            userId: req.auth.user.id, idempotencyKey: req.idempotencyKey, body,
        }));
    });

        // GET /api/ticket-orders/:orderId
    router.get(
        '/:orderId',

        async (req, res) => {

            const { orderId } = parseRequest(
                ticketOrderParamsSchema,
                req.params,
            );

            const result =
                await ticketOrdersService.getMyTicketOrder({

                    userId: req.auth.user.id,

                    orderId,
                });

            res.status(200).json(await sandboxAvailable() ? { ...result, data: { ...result.data, paymentSandboxEnabled: true } } : result);
        },
    );

        // POST /api/ticket-orders/:orderId/cancel
    // ยกเลิกคำสั่งซื้อที่ยังไม่ได้ชำระเงิน
    router.post(
        '/:orderId/cancel',

        requireIdempotencyKey,

        validateBody(emptyBodySchema),

        async (req, res) => {

            const { orderId } = parseRequest(
                ticketOrderParamsSchema,
                req.params,
            );

            const result =
                await ticketOrdersService.cancelTicketOrder({

                    userId: req.auth.user.id,

                    orderId,

                    idempotencyKey: req.idempotencyKey,
                });

            return res
                .status(result.status)
                .json(result.body);
        },
    );


    return router;
}

export function createMyTicketOrdersRouter({
    authService,
    ticketOrdersService,
}) {

    const router = Router();

    router.use((req, res, next) => {

        res.setHeader(
            'Cache-Control',
            'no-store',
        );

        next();
    });

    router.use(requireAuth(authService));

    router.use(requireRole('VISITOR'));


    // GET /api/me/ticket-orders
    router.get('/', async (req, res) => {

        const query = parseRequest(
            listMyTicketOrdersQuerySchema,
            req.query,
        );

        const result =
            await ticketOrdersService.listMyTicketOrders({

                userId: req.auth.user.id,

                query,
            });

        res.status(200).json(result);
    });

    return router;
}
