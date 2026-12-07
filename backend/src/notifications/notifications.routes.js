import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { AppError } from '../utils/app-error.js';

const querySchema = z.strictObject({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    isRead: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
});
const markReadSchema = z.strictObject({ isRead: z.literal(true) });

export function createNotificationsRouter(authService, notificationsService) {
    const router = Router();
    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
    router.use(requireAuth(authService), requireRole('VISITOR', 'VENDOR', 'ORGANIZER'));
    router.get('/', async (req, res) => {
        const query = querySchema.safeParse(req.query);
        if (!query.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid notification filters');
        res.json(await notificationsService.list(req.auth.user.id, query.data));
    });
    router.patch('/:notificationId', validateBody(markReadSchema), async (req, res) => {
        const id = req.params.notificationId;
        if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
            throw new AppError(422, 'VALIDATION_ERROR', 'Invalid notification ID');
        }
        res.json(await notificationsService.markRead(req.auth.user.id, id));
    });
    return router;
}
