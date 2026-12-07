import { Router } from 'express';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { AppError } from '../utils/app-error.js';
import { updateMyVendorProfileSchema, vendorProfileIdSchema } from './vendor-profiles.schemas.js';
import { listPublicProductsQuerySchema } from '../vendor-products/vendor-products.schemas.js';

export function createVendorProfilesRouter({
    authService,
    vendorProfilesService,
}) {
    const router = Router();

    function noStore(req, res, next) {
        res.setHeader('Cache-Control', 'no-store');
        next();
    }

    function publicProfileId(req) {
        const result = vendorProfileIdSchema.safeParse(req.params.vendorProfileId);
        if (!result.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid Vendor profile ID');
        return result.data;
    }

    router.get('/vendors/:vendorProfileId', noStore, async (req, res) => {
        res.json({ data: await vendorProfilesService.getPublic(publicProfileId(req)) });
    });

    router.get('/vendors/:vendorProfileId/products', noStore, async (req, res) => {
        const query = listPublicProductsQuerySchema.safeParse(req.query);
        if (!query.success) throw new AppError(422, 'VALIDATION_ERROR', 'Invalid product filters');
        res.json(await vendorProfilesService.listPublicProducts(publicProfileId(req), query.data));
    });

    router.get(
        '/me/vendor-profile',
        noStore,
        requireAuth(authService),
        requireRole('VENDOR'),
        async (req, res) => {
            const data = await vendorProfilesService.getMine(
                req.auth.user.id,
            );

            res.status(200).json({ data });
        },
    );

    router.patch(
        '/me/vendor-profile',
        noStore,
        requireAuth(authService),
        requireRole('VENDOR'),
        validateBody(updateMyVendorProfileSchema),
        async (req, res) => {
            const data = await vendorProfilesService.updateMine(
                req.auth.user.id,
                req.body,
            );
            res.status(200).json({ data });
        },
    );

    return router;
}
