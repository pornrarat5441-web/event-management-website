// routes/vendor-applications.routes.js
import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';

export function createVendorApplicationsRouter({
  authService,
  vendorApplicationsService,
}) {
  const router = Router();

  const authenticate = requireAuth(authService);
  const requireVendor = requireRole('VENDOR');

  // GET /api/vendor/applications (ดึงรายการใบสมัครของฉัน)
  router.get(
    '/',
    authenticate,   // บังคับต้อง Login
    requireVendor,  // บังคับต้องเป็น Role VENDOR เท่านั้น
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');

      const applications =
        await vendorApplicationsService.listMyApplications(
          req.auth.user.id,
        );

      res.status(200).json(applications);
    },
  );

  return router;
}