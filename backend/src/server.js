import { createNotificationsService } from './notifications/notifications.service.js';
import 'dotenv/config';

import { randomBytes } from 'node:crypto';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { createApp } from './app.js';
import { hostedRuntime, prisma } from './prisma.js';

import { loadAuthConfig } from './config/auth.js';
import { loadRuntimeConfig } from './config/runtime.js';
import { createHostedMailer } from './hosted-demo/mailer.js';
import { createHostedRecovery } from './hosted-demo/inbox.js';
import { hostedFinanceEnabled, requireHostedFinance } from './hosted-demo/config.js';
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
const frontendRoot = new URL('../../frontend/dist/', import.meta.url);
const frontendDirectory = runtime.serveFrontend ? fileURLToPath(frontendRoot) : undefined;
if (frontendDirectory) {
    await access(new URL('index.html', frontendRoot)).catch(() => {
        throw new Error('React production build is missing. Build frontend/dist before starting EventHub');
    });
}

const authConfig = loadAuthConfig();

const accessTokenService =
    createAccessTokenService(authConfig);

const dummyPasswordHash = await hashPassword(
    randomBytes(32).toString('hex'),
);

const transport = createMailer();
const hostedMailer = hostedRuntime || (process.env.RENDER === 'true' && process.env.RENDER_SERVICE_NAME === 'eventhub-zero-demo');
const mailer = hostedMailer ? createHostedMailer(transport) : transport;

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

const hostedFinanceGuard = hostedRuntime ? db => requireHostedFinance(db, hostedRuntime) : undefined;
const isHostedFinanceEnabled = hostedRuntime
    ? () => hostedFinanceEnabled(prisma, hostedRuntime).catch(() => false)
    : undefined;

const vendorApplicationsService =
    createVendorApplicationsService({
        prisma, hostedFinanceGuard,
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
    if (release.code === 'READY') sandbox = hostedRuntime?.payment ?? await loadPaymentSandbox(prisma);
} catch {
    release = { code: 'DATABASE_PREFLIGHT_FAILED' };
}
if (release.code !== 'READY') console.error(JSON.stringify({ event: 'release_preflight_blocked', ...release }));

const paymentsService = createPaymentsService({ prisma, config: sandbox, hostedFinanceGuard });
const paymentEvents = sandbox && createPaymentEventsService({ prisma, config: sandbox });
const paymentWorker = paymentEvents && createReservationWorker({
    sweep: hostedRuntime ? createHostedRecovery({ prisma, config: hostedRuntime, paymentEvents }) : paymentEvents.sweep,
    intervalMs: sandbox.recoveryMs, name: 'payment_recovery',
});

const checkDatabase = () => prisma.$queryRaw`SELECT 1`;
const databaseConnected = () => checkDatabase().then(() => true, () => false);
let probe;
let probeUntil = 0;
function checkReadinessDatabase() {
    if (probe && Date.now() < probeUntil) return probe;

    // Render probes every few seconds. Reuse the result briefly and coalesce concurrent probes.
    probeUntil = Infinity;
    probe = databaseConnected().then(connected => {
        probeUntil = Date.now() + 10000;
        return connected;
    });
    return probe;
}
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
            const connected = await (runtime.serveFrontend ? checkReadinessDatabase() : databaseConnected());
            const ready = acceptsBusinessTraffic() && connected;
            const financeEnabled = ready && await isHostedFinanceEnabled?.();
            return {
                status: ready ? 'ok' : 'error', database: connected ? 'connected' : 'unavailable',
                schema: release.code === 'READY' ? 'ready' : 'unavailable', runtime: ready ? 'ready' : 'unavailable',
                workers: {
                    reservation: acceptsBusinessTraffic() ? (workerConfig.enabled ? worker.status() : 'disabled') : 'blocked',
                    paymentRecovery: acceptsBusinessTraffic()
                        ? (hostedRuntime && !financeEnabled ? 'disabled' : paymentWorker?.status() ?? 'disabled') : 'blocked',
                    ...(hostedRuntime && { hostedSandbox: financeEnabled ? 'enabled' : 'disabled' }),
                },
            };
        },
    },

    frontendUrl: runtime.frontendUrl,
    isProduction: runtime.production,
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
    notificationsService: createNotificationsService(prisma),
});

const host = runtime.serveFrontend ? '0.0.0.0' : 'localhost';
const server = app.listen(port, host, error => {
    if (error) {
        console.error('Failed to start EventHub API');
        process.exit(1);
    }

    if (acceptsBusinessTraffic()) {
        if (workerConfig.enabled) worker.start();
        paymentWorker?.start();
        if (hostedRuntime && mailer.verifyTransport) {
            void mailer.verifyTransport().then(
                () => console.log(JSON.stringify({ event: 'hosted_smtp_verify', outcome: 'connected' })),
                () => console.error(JSON.stringify({ event: 'hosted_smtp_verify', outcome: 'failed' })),
            );
        }
    }
    console.log(`EventHub is listening on ${host}:${port}`);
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
