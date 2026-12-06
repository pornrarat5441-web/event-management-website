import { createNotificationsRouter } from './notifications/notifications.routes.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { AppError } from './utils/app-error.js';
import { errorHandler } from './middleware/error-handler.js';
import { createAuthRouter } from './auth/auth.routes.js';
import { createOrganizerEventsRouter, createOrganizerProfileRouter } from './events/organizer-events.routes.js';
import { createPublicEventsRouter } from './events/public-events.routes.js';
import { createFavoritesRouter } from './favorites/favorites.routes.js';
import { createTicketOrdersRouter,createMyTicketOrdersRouter  } from './ticket-orders/ticket-orders.routes.js';
import { createTicketsRouter} from './tickets/tickets.routes.js';

import { createVendorProfilesRouter } from './vendor-profiles/vendor-profiles.routes.js';
import { createVendorProductsRouter } from './vendor-products/vendor-products.routes.js';
import {
    createVendorApplicationsRouter,
    createContractVendorApplicationsRouter,
    createMyVendorApplicationsRouter,
} from './vendorApplication/vendor-applications.routes.js';
import { createPaymentsRouter, createPaymentsWebhook, createRefundReadRouter } from './payments/payments.routes.js';
import { mountFrontend } from './operations/frontend-static.js';

export function createApp({
    checkDatabase,
    readiness,
    apiLimit = 300,
    frontendUrl = 'http://localhost:5173',
    isProduction = false,
    frontendDirectory,
    authService,
    authConfig,
    organizerEventsService,
    vendorCategoriesService,
    vendorProfilesService,
    vendorProductsService,
    vendorApplicationsService,
    publicEventsService,
    favoritesService,
    ticketOrdersService,
    ticketsService,
    paymentsService,
    paymentEvents,
    isHostedFinanceEnabled,
    notificationsService,
}) {

    const app = express();
    const paymentSandboxEnabled = paymentsService?.sandboxEnabled === true && (!isProduction || Boolean(isHostedFinanceEnabled));
    async function sandboxAvailable() {
        return paymentSandboxEnabled && (!isHostedFinanceEnabled || await isHostedFinanceEnabled());
    }

    app.use((req, res, next) => {                 //แต่ละ request จะได้ ID ใหม่ และส่งกลับทั้งใน header และใน JSON เมื่อเกิด error
        req.requestId = randomUUID();
        res.setHeader('X-Request-Id', req.requestId);
        next();
    });

    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                upgradeInsecureRequests: isProduction ? [] : null,
                ...(frontendDirectory && { imgSrc: ["'self'", 'data:', 'https:'] }),
            },
        },
        strictTransportSecurity: isProduction ? undefined : false,
    }));

    app.use(cors({

        origin: frontendUrl,

        credentials: true,

        exposedHeaders: [
            'X-Request-Id',   //ใช้ติดตาม Request ที่เกิดปัญหา
            'Location',       //ระบุตำแหน่ง Order ที่สร้างสำเร็จ
            'Retry-After',    //ระบุเวลาที่ควรรอก่อนส่งคำขออีกครั้ง
        ],
    }));

    app.use('/api', rateLimit({         //เมื่อเรียกถี่เกินไป จะส่ง error ไปยัง handler กลาง แทนการตอบ JSON
        windowMs: 15 * 60 * 1000,
        limit: apiLimit,
        skip: req => Boolean(frontendDirectory && readiness && ['GET', 'HEAD'].includes(req.method)
            && req.path === '/health/ready'),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(
                new AppError(
                    429,
                    'RATE_LIMITED',
                    'Too many requests. Please try again later.',
                ),
            );
        },
    }));

    if (!frontendDirectory) {
        app.get('/', (req, res) => {
            res.send('EventHub Backend is running');
        });
    }

    app.get('/api/health', (req, res) => {
        res.json({
            status: 'ok',
            message: 'EventHub API is running',
        });
    });

    app.get('/api/health/db', async (req, res) => {
        try {
            await checkDatabase();

            res.json({
                status: 'ok',
                database: 'connected',
            });
        } catch {
            console.error('Database health check failed');

            res.status(503).json({
                status: 'error',
                database: 'unavailable',
            });
        }
    });

    if (readiness) {
        app.get('/api/health/ready', async (req, res) => {
            const state = await readiness.status();
            res.setHeader('Cache-Control', 'no-store');
            res.status(state.runtime === 'ready' ? 200 : 503).json(state);
        });
        app.use('/api', (req, res, next) => {
            if (!readiness.acceptsBusinessTraffic()) {
                return next(new AppError(503, 'SERVICE_NOT_READY', 'EventHub is temporarily unavailable'));
            }
            next();
        });
    }

    if (paymentsService) app.post('/api/payments/webhook', ...createPaymentsWebhook(!isProduction && paymentSandboxEnabled ? paymentEvents : null));
    app.use(express.json({ limit: 64 * 1024 }));         //65,536 bytes หรือ 64 KiB ส่วน JSON เสียรูปแบบและ body เกินขนาดจะถูกแปลงเป็น 400 และ 413 ใน error handler ที่เราเพิ่มไว้
    app.use(cookieParser());

    //vendor profile service
    if (vendorProfilesService) {
        if (!authService) {
            throw new Error('Vendor profile routes require authService');
        }

        app.use('/api', createVendorProfilesRouter({
            authService,
            vendorProfilesService,
        }));
    }

    if (vendorProductsService) {
        if (!authService) {
            throw new Error('Vendor products routes require authService');
        }

        app.use('/api/me/vendor-products', createVendorProductsRouter({
            authService,
            vendorProductsService,
        }));
    }

    if (vendorApplicationsService) {
        if (!authService) {
            throw new Error(
                'Vendor application routes require authService',
            );
        }

        app.use(
            '/api/vendor/applications',
            createVendorApplicationsRouter({
                authService,
                vendorApplicationsService,
            }),
        );

        app.use(
            '/api/vendor-applications',
            createContractVendorApplicationsRouter({
                authService,
                vendorApplicationsService,
                sandboxAvailable,
            }),
        );

        app.use(
            '/api/me/vendor-applications',
            createMyVendorApplicationsRouter({
                authService,
                vendorApplicationsService,
                sandboxAvailable,
            }),
        );
    }

    if (paymentsService) {
        if (!authService) {
            throw new Error('Payments routes require authService');
        }

        app.use(
            '/api/payments',
            createPaymentsRouter({
                authService,
                paymentsService,
                sandboxAvailable,
            }),
        );
        if (paymentsService.getRefundById) app.use('/api/refunds', createRefundReadRouter({ authService, paymentsService }));
    }

    if (vendorCategoriesService) {
        app.get('/api/vendor-categories', async (req, res, next) => {
            try {
                const data = await vendorCategoriesService.listActive();
                res.status(200).json({ data, meta: { total: data.length } });
            } catch (error) {
                next(error);
            }
        });
    }

    

    // Public Events
    if (publicEventsService) {
        app.get('/api/event-categories', async (req, res) => {
            res.json(await publicEventsService.listCategories());
        });

        app.use('/api/events', createPublicEventsRouter({
            authService,
            publicEventsService,
        }));
    }

    // Favorites — เฉพาะ Visitor
    if (favoritesService) {

        if (!authService) {
            throw new Error(
                'Favorites routes require authService',
            );
        }

        app.use('/api/me/favorites', createFavoritesRouter({
            authService,
            favoritesService,
        }));
    }

    // Ticket Orders — สำหรับ Visitor
    if (ticketOrdersService) {

        if (!authService) {

            throw new Error(
                'Ticket Orders routes require authService',
            );
        }

        app.use(
            '/api/ticket-orders',

            createTicketOrdersRouter({
                authService,
                ticketOrdersService,
                sandboxAvailable,
            }),
        );

        app.use(
            '/api/me/ticket-orders',

            createMyTicketOrdersRouter({
                authService,
                ticketOrdersService,
            }),
        );
    }

    if (notificationsService) app.use('/api/me/notifications', createNotificationsRouter(authService, notificationsService));

    if (authService) {
        app.use('/api/auth', createAuthRouter({
            authService,
            authConfig,
            frontendUrl,
        }));
    }

    if (organizerEventsService) {
        if (!authService) {
            throw new Error(
                'Organizer routes require authService',
            );
        }

        app.use('/api/organizer', createOrganizerEventsRouter({
            authService,
            organizerEventsService,
        }));
        app.use('/api/me/organizer-profile', createOrganizerProfileRouter({ authService, organizerEventsService }));
    }

    // My Tickets และ Ticket Detail
    if (ticketsService) {

        if (!authService) {

            throw new Error(
                'Tickets routes require authService',
            );
        }

        app.use(
            '/api',

            createTicketsRouter({
                authService,
                ticketsService,
            }),
        );
    }

    const notFound = (req, res, next) => {
        next(
            new AppError(
                404,
                'ROUTE_NOT_FOUND',
                'The requested endpoint does not exist',
            ),
        );
    };

    if (frontendDirectory) {
        app.use('/api', notFound);
        mountFrontend(app, frontendDirectory);
    }
    app.use(notFound);

    app.use(errorHandler);


    return app;
}
