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
} from './ticket-orders.schemas.js';


export function createTicketOrdersRouter({
    authService,
    ticketOrdersService,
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


    return router;
}