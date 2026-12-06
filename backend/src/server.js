import { createNotificationsService } from './notifications/notifications.service.js';
import 'dotenv/config';

import { randomBytes } from 'node:crypto';

import { createApp } from './app.js';
import { prisma } from './prisma.js';

import { loadAuthConfig } from './config/auth.js';
import { loadRuntimeConfig } from './config/runtime.js';
import { checkReleaseSchema } from './operations/schema-readiness.js';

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
import { loadPaymentSandbox } from './payments/sandbox-config.js';
import { createPaymentEventsService } from './payments/payment-events.service.js';
import { createReservationExpirationService } from './reservations/reservation-expiration.service.js';
import { createReservationWorker, reservationWorkerConfig } from './reservations/reservation-worker.js';


const runtime = loadRuntimeConfig();
const { port } = runtime;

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

let release;
let sandbox = null;
try {
    release = await checkReleaseSchema(prisma, runtime);
    if (release.code === 'READY') sandbox = await loadPaymentSandbox(prisma);
} catch {
    release = { code: 'DATABASE_PREFLIGHT_FAILED' };
}
if (release.code !== 'READY') console.error(JSON.stringify({ event: 'release_preflight_blocked', ...release }));

const paymentsService = createPaymentsService({ prisma, config: sandbox });
const paymentEvents = sandbox && createPaymentEventsService({ prisma, config: sandbox });
const paymentWorker = paymentEvents && createReservationWorker({
    sweep: paymentEvents.sweep, intervalMs: sandbox.recoveryMs, name: 'payment_recovery',
});

const checkDatabase = () => prisma.$queryRaw`SELECT 1`;
const workerConfig = reservationWorkerConfig();
const expiration = createReservationExpirationService({ prisma, batchSize: workerConfig.batchSize });
const worker = createReservationWorker({ sweep: expiration.sweep, intervalMs: workerConfig.intervalMs });
let stopping = false;
const acceptsBusinessTraffic = () => release.code === 'READY' && !stopping;

const app = createApp({
    checkDatabase,
    readiness: {
        acceptsBusinessTraffic,
        async status() {
            const connected = await checkDatabase().then(() => true, () => false);
            const ready = acceptsBusinessTraffic() && connected;
            return {
                status: ready ? 'ok' : 'error', database: connected ? 'connected' : 'unavailable',
                schema: release.code === 'READY' ? 'ready' : 'unavailable', runtime: ready ? 'ready' : 'unavailable',
                workers: {
                    reservation: acceptsBusinessTraffic() ? (workerConfig.enabled ? worker.status() : 'disabled') : 'blocked',
                    paymentRecovery: acceptsBusinessTraffic() ? (paymentWorker?.status() ?? 'disabled') : 'blocked',
                },
            };
        },
    },

    frontendUrl: runtime.frontendUrl,
    isProduction: runtime.production,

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
    notificationsService: createNotificationsService(prisma),
});

const server = app.listen(port, 'localhost', error => {
    if (error) {
        console.error('Failed to start EventHub API');
        process.exit(1);
    }

    if (acceptsBusinessTraffic()) {
        if (workerConfig.enabled) worker.start();
        paymentWorker?.start();
    }
    console.log(`EventHub API: http://localhost:${port}`);
});

async function shutdown() {
    if (stopping) return;
    stopping = true;
    const closed = new Promise(resolve => server.close(resolve));
    await Promise.all([worker.stop(), paymentWorker?.stop()]);
    await closed;
    await prisma.$disconnect();
}

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
        shutdown().catch(() => {
            console.error('EventHub shutdown failed');
            process.exitCode = 1;
        });
    });
}
