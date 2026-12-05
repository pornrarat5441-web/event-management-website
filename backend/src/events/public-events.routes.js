// รับ Request จาก Frontend ตรวจ Query ตรวจสิทธิ์ผู้ใช้
// ในกรณีที่จำเป็น และเรียก Service

import { Router } from 'express';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { AppError } from '../utils/app-error.js';
import { parseTicketRequest } from './public-ticket-types.js';
import { parseBoothRequest } from './public-booths.js';

import {
    listPublicEventsQuerySchema,
} from './public-events.schemas.js';

import {
    registerDetailRoutes,
} from './public-event-detail.js';

export function createPublicEventsRouter({
    authService,
    publicEventsService,
}) {
    const router = Router();

    const authenticate = requireAuth(authService);
    const requireVendor = requireRole('VENDOR');

    // ตรวจสอบ Query ก่อนนำไปค้นหาอีเวนต์
    function validateQuery(req, res, next) {

        res.setHeader('Cache-Control', 'no-store');

        const parsed =
            listPublicEventsQuerySchema.safeParse(req.query);

        if (!parsed.success) {

            const details = parsed.error.issues.map(
                (issue) => ({
                    field: issue.path.join('.') || 'query',
                    message: issue.message,
                }),
            );

            throw new AppError(
                422,
                'VALIDATION_ERROR',
                'Invalid event filters',
                details,
            );
        }

        res.locals.filters = parsed.data;

        next();
    }

    // Guest สามารถดูอีเวนต์ได้
    // หากส่ง Authorization มาต้องตรวจสอบว่าถูกต้อง
    function checkAccount(req, res, next) {

        if (
            req.get('Authorization') !== undefined ||
            res.locals.filters.bookableForMe
        ) {
            return authenticate(req, res, next);
        }

        next();
    }

    // ตัวกรอง bookableForMe ใช้ได้เฉพาะ Vendor
    function checkBookingRole(req, res, next) {

        if (res.locals.filters.bookableForMe) {
            return requireVendor(req, res, next);
        }

        next();
    }

    // ตรวจสอบบัญชีสำหรับหน้า Event Detail
    // Guest สามารถเข้าถึงได้โดยไม่ต้อง Login
    function checkDetailAccount(req, res, next) {

        res.setHeader('Cache-Control', 'no-store');

        if (req.get('Authorization') !== undefined) {
            return authenticate(req, res, next);
        }

        next();
    }

    // GET /api/events
    router.get(
        '/',
        validateQuery,
        checkAccount,
        checkBookingRole,

        async (req, res) => {

            const result =
                await publicEventsService.listEvents(
                    res.locals.filters,
                    req.auth?.user,
                );

            res.status(200).json(result);
        },
    );

    // GET /api/events/:eventId/ticket-types
    // Guest และผู้ใช้ที่เข้าสู่ระบบสามารถดูประเภทตั๋วได้
    router.get(
        '/:eventId/ticket-types',

        checkDetailAccount,

        async (req, res) => {

            const input = parseTicketRequest(
                req.params.eventId,
                req.query,
            );

            const result =
                await publicEventsService.listTicketTypes(
                    input,
                    req.auth?.user,
                );

            res.status(200).json(result);
        },
    );

    // GET /api/events/:eventId/booths
    // Public และ Vendor สามารถดูรายการบูธของอีเวนต์ได้
    router.get(
        '/:eventId/booths',

        checkDetailAccount,

        async (req, res) => {

            const input = parseBoothRequest(
                req.params.eventId,
                req.query,
            );

            if (input.bookableForMe && !req.auth) {
                throw new AppError(401, 'AUTH_REQUIRED', 'Authentication is required');
            }
            if (input.bookableForMe && req.auth.user.role !== 'VENDOR') {
                throw new AppError(403, 'FORBIDDEN', 'Vendor role is required');
            }

            const result =
                await publicEventsService.listBooths(
                    input,
                    req.auth?.user,
                );

            res.status(200).json(result);
        },
    );

    // GET /api/events/by-slug/:slug
    // GET /api/events/:eventId
    registerDetailRoutes(
        router,
        publicEventsService,
        '',
        [checkDetailAccount],
    );

    return router;
}
