import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { requireRole } from '../middleware/require-role.js';
import { validateBody } from '../middleware/validate-body.js';
import { requireIdempotencyKey } from '../middleware/require-idempotency-key.js';
import { AppError } from '../utils/app-error.js';
import {
    createVendorApplicationSchema,
    applicationParamsSchema,
    listMyApplicationsQuerySchema,
    emptyBodySchema,
    rejectionSchema,
} from './vendor-applications.schemas.js';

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

export function createVendorApplicationsRouter({
    authService,
    vendorApplicationsService,
}) {
    const router = Router();
    const authenticate = requireAuth(authService);
    const requireVendor = requireRole('VENDOR');

    // Legacy endpoint: GET /api/vendor/applications
    router.get(
        '/',
        authenticate,
        requireVendor,
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Deprecation', '@1796518800');
            res.setHeader('Link', '</api/me/vendor-applications>; rel="successor-version"');
            const applications = await vendorApplicationsService.listMyApplications(
                req.auth.user.id,
            );
            res.status(200).json(applications);
        },
    );

    return router;
}

export function createContractVendorApplicationsRouter({
    authService,
    vendorApplicationsService,
    sandboxAvailable = () => false,
}) {
    const router = Router();
    const authenticate = requireAuth(authService);
    const requireVendor = requireRole('VENDOR');

    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    // POST /api/vendor-applications
    router.post(
        '/',
        authenticate,
        requireVendor,
        requireIdempotencyKey,
        validateBody(createVendorApplicationSchema),
        async (req, res) => {
            const result = await vendorApplicationsService.createApplication({
                userId: req.auth.user.id,
                body: req.body,
                idempotencyKey: req.idempotencyKey,
            });
            if (result.location) {
                res.setHeader('Location', result.location);
            }
            res.status(result.status).json(result.body);
        },
    );

    // GET /api/vendor-applications/:applicationId
    router.get(
        '/:applicationId',
        authenticate,
        requireRole('VENDOR', 'ORGANIZER'),
        async (req, res) => {
            const { applicationId } = parseRequest(applicationParamsSchema, req.params);
            const result = await vendorApplicationsService.getApplicationById({
                userId: req.auth.user.id,
                role: req.auth.user.role,
                applicationId,
            });
            res.status(200).json(req.auth.user.role === 'VENDOR' && await sandboxAvailable()
                ? { ...result, data: { ...result.data, paymentSandboxEnabled: true } } : result);
        },
    );

    for (const [action, schema] of [['approve', emptyBodySchema], ['reject', rejectionSchema]]) {
        router.post(
            `/:applicationId/${action}`, authenticate, requireRole('ORGANIZER'), requireIdempotencyKey,
            validateBody(schema), async (req, res) => {
                const { applicationId } = parseRequest(applicationParamsSchema, req.params);
                if (action === 'reject' && !await sandboxAvailable()) {
                    throw new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Payment sandbox is unavailable');
                }
                const result = await vendorApplicationsService.reviewApplication({
                    userId: req.auth.user.id, applicationId, idempotencyKey: req.idempotencyKey, body: req.body, action,
                });
                res.status(result.status).json(result.body);
            },
        );
    }

    // POST /api/vendor-applications/:applicationId/cancel
    router.post(
        '/:applicationId/cancel',
        authenticate,
        requireVendor,
        requireIdempotencyKey,
        validateBody(emptyBodySchema),
        async (req, res) => {
            const { applicationId } = parseRequest(applicationParamsSchema, req.params);
            const result = await vendorApplicationsService.cancelApplication({
                userId: req.auth.user.id,
                applicationId,
                idempotencyKey: req.idempotencyKey,
            });
            res.status(result.status).json(result.body);
        },
    );

    return router;
}

export function createMyVendorApplicationsRouter({
    authService,
    vendorApplicationsService,
    sandboxAvailable = () => false,
}) {
    const router = Router();
    const authenticate = requireAuth(authService);
    const requireVendor = requireRole('VENDOR');

    router.get(
        '/',
        authenticate,
        requireVendor,
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            const query = parseRequest(listMyApplicationsQuerySchema, req.query);
            const result = await vendorApplicationsService.listMyApplicationsContract({
                userId: req.auth.user.id,
                query,
            });
            res.status(200).json(await sandboxAvailable() ? { ...result, meta: { ...result.meta, paymentSandboxEnabled: true } } : result);
        },
    );

    return router;
}
