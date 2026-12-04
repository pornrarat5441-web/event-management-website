import { Router } from 'express';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { AppError } from '../utils/app-error.js';

import {
    listFavoritesQuerySchema,
    favoriteEventIdSchema,
    saveFavoriteBodySchema,
} from './favorites.schemas.js';
//ให้ Frontend สามารถเรียกใช้งาน Favorites ผ่าน API ได้
export function createFavoritesRouter({
    authService,
    favoritesService,
}) {

    const router = Router();

    const authenticate = requireAuth(authService);
    const requireVisitor = requireRole('VISITOR');

    // ไม่อนุญาตให้ Cache ข้อมูลส่วนตัว
    router.use((req, res, next) => {

        res.setHeader('Cache-Control', 'no-store');

        next();
    });

    // ทุก Endpoint ต้อง Login และมี Role เป็น VISITOR
    router.use(
        authenticate,
        requireVisitor,
    );      //ใช้ Middleware ตรวจสอบสิทธิ์ครอบทุก Endpoint ใน Favorites เลย จึงไม่ต้องเขียนตรวจสอบซ้ำใน GET, PUT และ DELETE แต่ละตัว

    // ตรวจสอบข้อมูลที่ได้รับจาก Request
    function parseInput(schema, input, message) {

        const parsed = schema.safeParse(input);

        if (!parsed.success) {

            const details = parsed.error.issues.map(
                (issue) => ({
                    field: issue.path.join('.') || 'input',
                    message: issue.message,
                }),
            );

            throw new AppError(
                422,
                'VALIDATION_ERROR',
                message,
                details,
            );
        }

        return parsed.data;
    }


    // GET /api/me/favorites
    // ดึงรายการโปรดของผู้ใช้
    router.get('/', async (req, res) => {

        const query = parseInput(
            listFavoritesQuerySchema,
            req.query,
            'Invalid favorite filters',
        );

        const result =
            await favoritesService.listFavorites(
                query,
                req.auth.user.id,
            );

        res.status(200).json(result);
    });


    // PUT /api/me/favorites/:eventId
    // บันทึกอีเวนต์ลงรายการโปรด
    router.put('/:eventId', async (req, res) => {

        const eventId = parseInput(
            favoriteEventIdSchema,
            req.params.eventId,
            'Invalid event ID',
        );

        parseInput(
            saveFavoriteBodySchema,
            req.body === undefined ? {} : req.body,
            'Invalid favorite body',
        );

        const result =
            await favoritesService.saveFavorite(
                req.auth.user.id,
                eventId,
            );

        res.status(200).json(result);
    });


    // DELETE /api/me/favorites/:eventId
    // ลบอีเวนต์ออกจากรายการโปรด
    router.delete('/:eventId', async (req, res) => {

        const eventId = parseInput(
            favoriteEventIdSchema,
            req.params.eventId,
            'Invalid event ID',
        );

        await favoritesService.removeFavorite(
            req.auth.user.id,
            eventId,
        );

        res.status(204).end();
    });

    return router;
}