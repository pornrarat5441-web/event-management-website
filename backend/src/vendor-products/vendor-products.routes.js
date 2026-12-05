import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { AppError } from '../utils/app-error.js';
import {
    createVendorProductSchema,
    listMyProductsQuerySchema,
    productParamsSchema,
    updateVendorProductSchema,
} from './vendor-products.schemas.js';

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

export function createVendorProductsRouter({
    authService,
    vendorProductsService,
}) {
    const router = Router();
    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
    router.use(requireAuth(authService));
    router.use(requireRole('VENDOR'));

    router.get('/', async (req, res) => {
        const query = parseRequest(listMyProductsQuerySchema, req.query);
        const result = await vendorProductsService.listMine({
            userId: req.auth.user.id,
            query,
        });
        res.status(200).json(result);
    });

    router.post(
        '/',
        validateBody(createVendorProductSchema),
        async (req, res) => {
            const result = await vendorProductsService.createMine({
                userId: req.auth.user.id,
                body: req.body,
            });
            res.setHeader('Location', result.location);
            res.status(201).json({ data: result.data });
        },
    );

    router.get('/:productId', async (req, res) => {
        const { productId } = parseRequest(productParamsSchema, req.params);
        const result = await vendorProductsService.getMineById({
            userId: req.auth.user.id,
            productId,
        });
        res.status(200).json(result);
    });

    router.patch(
        '/:productId',
        validateBody(updateVendorProductSchema),
        async (req, res) => {
            const { productId } = parseRequest(productParamsSchema, req.params);
            const result = await vendorProductsService.updateMine({
                userId: req.auth.user.id,
                productId,
                body: req.body,
            });
            res.status(200).json(result);
        },
    );

    router.delete('/:productId', async (req, res) => {
        const { productId } = parseRequest(productParamsSchema, req.params);
        await vendorProductsService.deleteMine({
            userId: req.auth.user.id,
            productId,
        });
        res.status(204).end();
    });

    return router;
}
