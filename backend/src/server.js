import 'dotenv/config';

import { randomBytes } from 'node:crypto';

import { createApp } from './app.js';
import { prisma } from './prisma.js';

import { loadAuthConfig } from './config/auth.js';

import { createMailer } from './services/mailer.js';

import { createAuthService } from './auth/auth.service.js';
import { hashPassword } from './auth/password.js';
import { createAccessTokenService } from './auth/access-token.js';

import { createOrganizerEventsService } from './events/organizer-events.service.js';
import { createVendorCategoriesService } from './categories/vendor-categories.service.js';
import { createPublicEventsService } from './events/public-events.service.js';
import { createFavoritesService } from './favorites/favorites.service.js';
import { createTicketOrdersService } from './ticket-orders/ticket-orders.service.js';
import { createTicketsService } from './tickets/tickets.service.js';

import { createVendorProfilesService } from './vendor-profiles/vendor-profiles.service.js';
import { createVendorProductsService } from './vendor-products/vendor-products.service.js';
import { createVendorApplicationsService } from './vendorApplication/vendor-applications.service.js';
import { createPaymentsService } from './payments/payments.service.js';


const port = Number(process.env.PORT || 3000);

const authConfig = loadAuthConfig();

const accessTokenService =
    createAccessTokenService(authConfig);

const dummyPasswordHash = await hashPassword(
    randomBytes(32).toString('hex'),
);

const mailer = createMailer();

const authService = createAuthService({
    prisma,
    mailer,
    authConfig,
    accessTokenService,
    dummyPasswordHash,
});

const organizerEventsService =
    createOrganizerEventsService({
        prisma,
    });

const vendorCategoriesService =
    createVendorCategoriesService({
        prisma,
    });

const vendorProfilesService =
    createVendorProfilesService({
        prisma,
    });

const vendorProductsService =
    createVendorProductsService({
        prisma,
    });

const vendorApplicationsService =
    createVendorApplicationsService({
        prisma,
    });

    const publicEventsService =
    createPublicEventsService({
        prisma,
    });

const favoritesService =
    createFavoritesService({
        prisma,
    });

const ticketOrdersService =
    createTicketOrdersService({
        prisma,
    });

const ticketsService =
    createTicketsService({
        prisma,
    });

const paymentsService =
    createPaymentsService({
        prisma,
    });

const app = createApp({
    checkDatabase: () =>
        prisma.$queryRaw`SELECT 1`,

    frontendUrl:
        process.env.FRONTEND_URL ||
        'http://localhost:5173',

    isProduction:
        process.env.NODE_ENV === 'production',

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
});

app.listen(port, 'localhost', (error) => {
    if (error) {
        console.error('Failed to start EventHub API:', error);
        process.exit(1);
    }

    console.log(
        `EventHub API: http://localhost:${port}`,
    );
});