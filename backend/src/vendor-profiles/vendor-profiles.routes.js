import { Router } from 'express';

import { requireAuth } from '../middleware/require-auth.js';
import { AppError } from '../utils/app-error.js';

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

    return router;
}
