import { Router } from 'express';

import { z } from 'zod';

import {
    requireAuth,
} from '../middleware/require-auth.js';

import {
    requireRole,
} from '../middleware/require-role.js';

import {
    AppError,
} from '../utils/app-error.js';


// ตรวจสอบ ID ให้รองรับ PostgreSQL BigInt
const idSchema = z.string()
    .regex(/^[1-9][0-9]{0,18}$/)
    .refine(
        (value) => (
            /^[1-9][0-9]{0,18}$/.test(value) &&
            BigInt(value) <= 9223372036854775807n
        ),
    );


// ตรวจสอบ Pagination
const positiveInteger = z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.int().positive());


// Query สำหรับหน้ารวมตั๋ว
const listTicketsQuerySchema = z.strictObject({

    page: positiveInteger.default(1),

    pageSize: positiveInteger
        .pipe(z.int().max(100))
        .default(20),

    eventId: idSchema.optional(),

    status: z.enum([
        'ACTIVE',
        'USED',
        'CANCELLED',
        'EXPIRED',
        'REFUNDED',
    ]).optional(),
});


// ฟังก์ชันตรวจสอบข้อมูล
function parse(schema, value) {

    const result = schema.safeParse(value);

    if (!result.success) {

        throw new AppError(
            422,
            'VALIDATION_ERROR',
            'Invalid ticket request',
        );
    }

    return result.data;
}


export function createTicketsRouter({
    authService,
    ticketsService,
}) {

    const router = Router();


    // Middleware สำหรับ API ตั๋วของ Visitor
    const visitorOnly = [

        (req, res, next) => {

            res.setHeader(
                'Cache-Control',
                'no-store',
            );

            next();
        },

        requireAuth(authService),

        requireRole('VISITOR'),
    ];


    // GET /api/me/tickets
    // ดูตั๋วทั้งหมดของผู้ใช้
    router.get(

        '/me/tickets',

        ...visitorOnly,

        async (req, res) => {

            const query = parse(
                listTicketsQuerySchema,
                req.query,
            );

            const result =
                await ticketsService.listMyTickets({

                    ...query,

                    userId: req.auth.user.id,
                });

            res.status(200).json(result);
        },
    );


    // GET /api/tickets/:ticketId
    // ดูรายละเอียดตั๋วและ QR Token
    router.get(

        '/tickets/:ticketId',

        ...visitorOnly,

        async (req, res) => {

            const result =
                await ticketsService.getMyTicket({

                    userId: req.auth.user.id,

                    ticketId: parse(
                        idSchema,
                        req.params.ticketId,
                    ),
                });

            res.status(200).json(result);
        },
    );


    return router;
}