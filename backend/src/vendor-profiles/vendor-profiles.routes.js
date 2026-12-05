import { Router } from 'express';

import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { AppError } from '../utils/app-error.js';
import { updateMyVendorProfileSchema } from './vendor-profiles.schemas.js';

export function createVendorProfilesRouter({
    authService,
    vendorProfilesService,
}) {
    const router = Router();

    router.get(
        '/me/vendor-profile',
        requireAuth(authService),
        async (req, res) => {
            if (req.auth.user.role !== 'VENDOR') {
                throw new AppError(
                    403,
                    'FORBIDDEN',
                    'Vendor role is required',
                );
            }

            const data = await vendorProfilesService.getMine(
                req.auth.user.id,
            );

            res.status(200).json({ data });
        },
    );

    router.patch(
        '/me/vendor-profile',
        requireAuth(authService),
        requireRole('VENDOR'),
        validateBody(updateMyVendorProfileSchema),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            const data = await vendorProfilesService.updateMine(
                req.auth.user.id,
                req.body,
            );
            res.status(200).json({ data });
        },
    );

    return router;
}
