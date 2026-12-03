//รับ Request จาก Frontend ตรวจ Query ตรวจสิทธิ์ผู้ใช้ในกรณีที่จำเป็น และเรียก Service ที่เพิ่งสร้าง
import { Router } from 'express';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { AppError } from '../utils/app-error.js';

import {
    listPublicEventsQuerySchema,
} from './public-events.schemas.js';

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
                    req.auth?.user.id,
                );

            res.status(200).json(result);
        },
    );

    return router;
}