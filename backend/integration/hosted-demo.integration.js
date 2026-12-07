import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/index.js';
import { createApp } from '../src/app.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { hashPassword } from '../src/auth/password.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { createOrganizerEventsService } from '../src/events/organizer-events.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { hostedFinanceEnabled, identityQuery, requireHostedFinance, verifyHostedIdentity } from '../src/hosted-demo/config.js';
import { createHostedInbox, createHostedRecovery } from '../src/hosted-demo/inbox.js';
import { parseOperatorArgs, runOperatorCommand } from '../src/hosted-demo/operator.js';
import { createVendorApplicationsService } from '../src/vendorApplication/vendor-applications.service.js';
import { advanceHostedSample, provisionHostedSample } from '../src/hosted-demo/provision.js';
import { makeCommand } from '../src/hosted-demo/protocol.js';
import { checkReleaseSchema } from '../src/operations/schema-readiness.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

const manifest = {
    deploymentId: randomUUID(), projectName: 'eventhub-zero-demo', projectId: 'fixture-project',
    branchId: 'br-fixture', databaseHost: 'ep-fixture.ap-southeast-1.aws.neon.tech', databaseName: 'eventhub_demo',
    renderServiceId: 'srv-fixture', origin: 'https://eventhub-zero-demo.onrender.com',
};
const alpha = { manifest, role: 'eventhub_operator_alpha', key: randomBytes(32) };
const beta = { manifest, role: 'eventhub_operator_beta', key: randomBytes(32) };
const config = {
    manifest, role: 'eventhub_demo_runtime', keys: new Map([[alpha.role, alpha.key], [beta.role, beta.key]]),
    payment: { secret: randomBytes(32), qrLifetimeMs: 60_000, requireSignedEvents: true },
};
let owner, db, runtime, operator, other, server, auth, events, inbox, testUrl, fixtures, fixturePassword, sample;

function connectionString(role) {
    const url = new URL(testUrl);
    url.username = role;
    return url.href;
}

function newRuntime() {
    const pool = new pg.Pool({
        connectionString: connectionString(config.role), max: 4,
        onConnect: async conn => verifyHostedIdentity((await conn.query(identityQuery)).rows, config),
    });
    return new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });
}

function apply(file, role) {
    execFileSync('psql', ['-X', testUrl, '-v', `manifest=${JSON.stringify(manifest)}`, '-v', `operator_role=${role}`, '-f', file]);
}

beforeAll(async () => {
    testUrl = URL.parse(process.env.EVENTHUB_TEST_DEMO_URL ?? '');
    if (!testUrl || testUrl.protocol !== 'postgresql:' || testUrl.hostname !== '127.0.0.1'
        || testUrl.pathname !== '/eventhub_demo' || testUrl.username !== 'eventhub_fixture' || testUrl.search
        || !process.env.EVENTHUB_TEST_DATA_DIRECTORY?.includes('/eventhub-m2.')) throw new Error('Isolated demo cluster required');
    testUrl = testUrl.href;
    owner = new pg.Client({ connectionString: testUrl });
    await owner.connect();
    const { rows: [identity] } = await owner.query("SELECT current_setting('data_directory') AS directory, host(inet_server_addr()) AS host");
    expect(identity).toEqual({ directory: process.env.EVENTHUB_TEST_DATA_DIRECTORY, host: '127.0.0.1' });
    await owner.query(`
        CREATE ROLE eventhub_demo_runtime LOGIN NOINHERIT;
        CREATE ROLE eventhub_operator_alpha LOGIN NOINHERIT;
        CREATE ROLE eventhub_operator_beta LOGIN NOINHERIT;
    `);
    apply('prisma/hosted-demo-control.sql', alpha.role);
    apply('prisma/hosted-demo-operator.sql', beta.role);
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl }) });
    const passwords = Object.fromEntries(['ORGANIZER', 'VENDOR', 'VISITOR', 'VISITOR2'].map(alias =>
        [`EVENTHUB_DEMO_${alias}_PASSWORD`, randomBytes(24).toString('hex')]));
    sample = await provisionHostedSample(db, passwords);
    expect(sample).toMatchObject({ created: true, events: [expect.anything(), expect.anything()] });
    expect((await provisionHostedSample(db, passwords)).created).toBe(false);
    runtime = newRuntime();
    expect(await hostedFinanceEnabled(runtime, config)).toBe(false);
    expect((await checkReleaseSchema(runtime, { databaseName: 'eventhub_demo', databaseIdentityMatches: true })).code).toBe('READY');
    await owner.query('UPDATE hosted_demo.identity SET enabled = true');
    operator = new pg.Client({ connectionString: connectionString(alpha.role) });
    other = new pg.Client({ connectionString: connectionString(beta.role) });
    await Promise.all([operator.connect(), other.connect()]);
    events = createPaymentEventsService({ prisma: runtime, config: config.payment });
    inbox = createHostedInbox({ prisma: runtime, config });
    fixturePassword = randomBytes(24).toString('hex');
    const passwordHash = await hashPassword(fixturePassword);
    fixtures = createPublicVisitorFixtures(db, passwordHash);
    const authConfig = loadAuthConfig({ NODE_ENV: 'test', JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        JWT_ISSUER: 'eventhub-hosted-integration', JWT_AUDIENCE: 'eventhub-hosted-integration' });
    auth = createAuthService({ prisma: runtime, authConfig, accessTokenService: createAccessTokenService(authConfig), dummyPasswordHash: passwordHash });
    server = createApp({
        isProduction: true, authService: auth, authConfig,
        isHostedFinanceEnabled: () => hostedFinanceEnabled(runtime, config),
        paymentsService: createPaymentsService({ prisma: runtime, config: config.payment,
            hostedFinanceGuard: tx => requireHostedFinance(tx, config) }),
        paymentEvents: events,
        vendorApplicationsService: createVendorApplicationsService({ prisma: runtime,
            hostedFinanceGuard: tx => requireHostedFinance(tx, config) }),
        organizerEventsService: createOrganizerEventsService({ prisma: runtime }),
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
});

afterAll(async () => {
    if (server) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await Promise.all([operator?.end(), other?.end(), owner?.end(), db?.$disconnect(), runtime?.$disconnect()]);
});

const submit = (operation, resource, id, client = operator, account = alpha) =>
    runOperatorCommand(client, account, parseOperatorArgs(account, ['submit', operation, resource, ...(id ? [id] : [])]));
const status = (id, client = operator, account = alpha) => runOperatorCommand(client, account, { id });

async function execute(operation, resource, client = operator, account = alpha) {
    const entry = await submit(operation, String(resource), undefined, client, account);
    await inbox.sweep();
    return status(entry.id, client, account);
}

async function api(path, user, body) {
    const token = user && (await auth.login({ email: user.email, password: fixturePassword })).data.accessToken;
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID(),
            ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
}

async function newEvent() {
    const organizer = await fixtures.user('ORGANIZER');
    const profile = await fixtures.organizer(organizer);
    return { organizer, event: await fixtures.event(profile, { published_at: new Date(Date.now() - 60_000) }) };
}

async function book(event) {
    const account = await fixtures.user();
    const type = await fixtures.ticketType(event, { price: '12.34' });
    const result = await createTicketOrdersService({ prisma: runtime }).createTicketOrder({
        userId: account.id, idempotencyKey: randomUUID(), body: { eventId: String(event.id), ticketTypeId: String(type.id) },
    });
    return { account, orderId: result.body.data.id };
}

async function initiate({ account, orderId }) {
    const response = await api('/api/payments', account, { ticketOrderId: orderId });
    expect(response.status).toBe(201);
    return db.payments.findUniqueOrThrow({ where: { id: BigInt(response.body.data.id) } });
}

it('enforces real role scopes, per-operator command visibility and target identity on a new connection', async () => {
    await expect(operator.query('SELECT id FROM public.payments')).rejects.toMatchObject({ code: '42501' });
    await expect(operator.query('CREATE TABLE hosted_demo.evil (id int)')).rejects.toMatchObject({ code: '42501' });
    await expect(operator.query('SET ROLE eventhub_demo_runtime')).rejects.toMatchObject({ code: '42501' });
    await expect(operator.query('UPDATE hosted_demo.identity SET enabled = false')).rejects.toMatchObject({ code: '42501' });
    await expect(runtime.$executeRaw`UPDATE hosted_demo.identity SET enabled = false`).rejects.toThrow();
    const record = await submit('inspect-payment', `sbx_pi_${randomUUID()}`);
    await expect(status(record.id, other, beta)).rejects.toThrow('command unavailable');
    await expect(operator.query('UPDATE hosted_demo.inbox SET status = $1 WHERE id = $2', ['SUCCEEDED', record.id])).rejects.toMatchObject({ code: '42501' });
    await expect(operator.query('SELECT signature FROM hosted_demo.inbox')).rejects.toMatchObject({ code: '42501' });
    await expect(status(record.id, operator, beta)).rejects.toMatchObject({ code: 'HOSTED_IDENTITY_MISMATCH' });
    await expect(status(record.id, operator, { ...alpha, manifest: { ...manifest, deploymentId: randomUUID() } }))
        .rejects.toMatchObject({ code: 'HOSTED_IDENTITY_MISMATCH' });
    expect(await submit(record.operation, record.resource, record.id)).toMatchObject({ id: record.id, status: 'QUEUED' });
    await inbox.sweep();
    expect(await status(record.id)).toMatchObject({ status: 'REJECTED', result: { code: 'SANDBOX_RESOURCE_NOT_FOUND' } });
});

it('processes two simulated ticket payments, one refund, one payout and private QR check-in', async () => {
    const { organizer, event } = await newEvent();
    const refundBooking = await book(event);
    const retainedBooking = await book(event);
    expect((await api('/api/payments', null, { ticketOrderId: refundBooking.orderId })).status).toBe(401);
    expect((await api('/api/payments/webhook', refundBooking.account, { type: 'CAPTURED' })).status).toBe(503);
    const [refundable, retained] = await Promise.all([initiate(refundBooking), initiate(retainedBooking)]);
    const first = await submit('capture', refundable.payment_no);
    const duplicate = await submit('capture', refundable.provider_reference, undefined, other, beta);
    const second = await submit('capture', retained.provider_reference);
    const concurrent = createHostedInbox({ prisma: runtime, config });
    await Promise.all([inbox.sweep(), concurrent.sweep()]);
    expect((await status(first.id)).result).toEqual((await status(duplicate.id, other, beta)).result);
    expect((await status(second.id)).status).toBe('SUCCEEDED');
    await events.sweep();
    expect(await db.payment_captures.count({ where: { payment_id: refundable.id } })).toBe(1);
    const refunded = await execute('request-refund', refundBooking.orderId);
    expect(refunded.result.outcome).toBe('REFUND');
    await events.sweep();
    expect((await execute('complete-refund', refunded.result.refundReference)).status).toBe('SUCCEEDED');
    await events.sweep();
    const refund = await db.refunds.findUniqueOrThrow({ where: { refund_no: refunded.result.refundReference }, include: { capture: true } });
    expect(refund).toMatchObject({ payment_id: refundable.id, status: 'COMPLETED', capture: { amount_satang: 1234n } });

    const ticket = orderId => db.tickets.findFirstOrThrow({ where: { order_item_relation: { order_id: BigInt(orderId) } } });
    await db.events.update({ where: { id: event.id }, data: { status: 'ONGOING', start_at: new Date(Date.now() - 60_000) } });
    const path = `/api/organizer/events/${event.id}/check-ins`;
    expect((await api(path, retainedBooking.account, { qrToken: (await ticket(retainedBooking.orderId)).qr_token })).status).toBe(403);
    expect((await api(path, organizer, { qrToken: (await ticket(refundBooking.orderId)).qr_token })).status).toBe(409);
    const qr = { qrToken: (await ticket(retainedBooking.orderId)).qr_token };
    expect((await Promise.all([api(path, organizer, qr), api(path, organizer, qr)])).map(response => response.status).sort()).toEqual([200, 409]);

    await db.events.update({ where: { id: event.id }, data: { status: 'COMPLETED',
        start_at: new Date(Date.now() - 120_000), end_at: new Date(Date.now() - 60_000) } });
    expect((await execute('preview-settlement', event.id)).result).toMatchObject({ proposedNet: 12.34, blockers: [] });
    const prepared = await execute('create-settlement', event.id);
    expect(prepared.status).toBe('SUCCEEDED');
    await events.sweep();
    expect((await execute('complete-payout', prepared.result.payoutReference)).status).toBe('SUCCEEDED');
    await events.sweep();
    const payout = await db.payouts.findUniqueOrThrow({ where: { id: BigInt(prepared.result.payoutId) } });
    expect(payout.status).toBe('PAID');
    expect(payout.net_amount.toFixed(2)).toBe('12.34');
    expect(await db.payout_capture_allocations.count({ where: { payout_id: payout.id, capture: { payment_id: retained.id } } })).toBe(1);
});

it('recovers only accepted provider facts with restart, and gates browser actions and inbox with the database kill switch', async () => {
    const { event } = await newEvent();
    const booking = await book(event);
    const payment = await initiate(booking);
    const entry = await submit('capture', payment.provider_reference, undefined, other, beta);
    await owner.query('UPDATE hosted_demo.identity SET enabled = false');
    const recover = createHostedRecovery({ prisma: runtime, config, paymentEvents: events });
    expect(await recover()).toEqual({ disabled: true });
    expect((await status(entry.id, other, beta)).status).toBe('QUEUED');
    await expect(submit('capture', payment.provider_reference, undefined, other, beta)).rejects.toThrow('disabled');
    expect((await api('/api/payments', booking.account, { ticketOrderId: booking.orderId })).status).toBe(503);
    await owner.query('UPDATE hosted_demo.identity SET enabled = true');
    const fresh = newRuntime();
    try {
        const newWorker = createPaymentEventsService({ prisma: fresh, config: config.payment });
        expect(await createHostedRecovery({ prisma: fresh, config, paymentEvents: newWorker })()).toMatchObject({ commands: 1, events: 1, failed: 0 });
        const result = await status(entry.id, other, beta);
        expect(result).toMatchObject({ status: 'SUCCEEDED', result: { status: 'ACCEPTED_FOR_RECOVERY' } });
        expect(await db.payment_captures.count({ where: { payment_id: payment.id } })).toBe(1);

        const unpaid = await initiate(await book(event));
        const unsigned = await createSandboxSimulator(db).recordPayment(unpaid.provider_reference, 'CAPTURED');
        await newWorker.sweep();
        expect(await db.payment_captures.count({ where: { payment_id: unpaid.id } })).toBe(0);
        const { body, headers } = signSandboxEvent(config.payment.secret, { ...unsigned.facts, amountSatang: '1' });
        await expect(newWorker.receive(body, headers['X-EventHub-Timestamp'], headers['X-EventHub-Signature']))
            .rejects.toMatchObject({ code: 'PROVIDER_EVENT_CONFLICT' });
        expect((await db.sandbox_payment_events.findUniqueOrThrow({ where: { id: unsigned.id } })).accepted_at).toBeNull();
        const rejected = await execute('capture', unpaid.provider_reference, other, beta);
        expect(rejected).toMatchObject({ status: 'REJECTED', result: { code: 'NON_HOSTED_PROVIDER_FACT' } });
    } finally {
        await fresh.$disconnect();
    }
});

it('rolls back command facts with the inbox on interruption, rejects forged commands and completes cancellation work', async () => {
    // Separate test operator so the rate limit still applies across the entire hosted database.
    const { event } = await newEvent();
    const payment = await initiate(await book(event));
    const queued = await submit('capture', payment.provider_reference, undefined, other, beta);
    await owner.query(`
        CREATE FUNCTION hosted_demo.fixture_interrupt() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF NEW.status = 'SUCCEEDED' THEN RAISE EXCEPTION 'fixture interruption'; END IF;
            RETURN NEW;
        END $$;
        CREATE TRIGGER fixture_interrupt BEFORE UPDATE ON hosted_demo.inbox
            FOR EACH ROW EXECUTE FUNCTION hosted_demo.fixture_interrupt();
    `);
    try {
        await inbox.sweep();
        expect(await status(queued.id, other, beta)).toMatchObject({ status: 'QUEUED', attempts: 1,
            result: { code: 'RETRY_SCHEDULED' } });
        expect(await db.sandbox_payment_events.count({ where: { payment_id: payment.id } })).toBe(0);
    } finally {
        await owner.query('DROP TRIGGER fixture_interrupt ON hosted_demo.inbox; DROP FUNCTION hosted_demo.fixture_interrupt()');
    }
    await owner.query('UPDATE hosted_demo.inbox SET retry_at = now() WHERE id = $1', [queued.id]);
    await inbox.sweep();
    await events.sweep();
    expect(await db.payment_captures.count({ where: { payment_id: payment.id } })).toBe(1);

    const wrongKey = makeCommand({ ...beta, key: randomBytes(32) }, 'capture', payment.provider_reference);
    const expired = makeCommand(beta, 'capture', payment.provider_reference, randomUUID(), Date.now() - 301_000);
    await expect(runOperatorCommand(other, beta, { command: expired })).rejects.toThrow('submission refused');
    await runOperatorCommand(other, beta, { command: wrongKey });
    await inbox.sweep();
    expect(await status(wrongKey.id, other, beta)).toMatchObject({ status: 'REJECTED', result: { code: 'INVALID_COMMAND_SIGNATURE' } });

    expect((await execute('cancel-event', event.id, other, beta)).status).toBe('SUCCEEDED');
    await events.sweep(); // Cancellation schedules its refunds after the pending-refund pass.
    await events.sweep();
    const refund = await db.refunds.findFirstOrThrow({ where: { payment_id: payment.id } });
    expect(refund.status).toBe('PROCESSING');
    const completed = await execute('complete-refund', refund.refund_no, other, beta);
    expect(completed.status).toBe('SUCCEEDED');
    await events.sweep();
    expect((await execute('inspect-cancellation', event.id, other, beta)).result).toMatchObject({ complete: true });
});

it('demonstrates a hosted vendor payment, guarded Organizer rejection and booth release', async () => {
    await owner.query("UPDATE hosted_demo.submission_limits SET reset_at = now()");
    const { event, organizer } = await newEvent();
    const vendor = await fixtures.user('VENDOR');
    const profile = await fixtures.vendor(vendor);
    const category = await fixtures.vendorCategory('Hosted vendor');
    const booth = await fixtures.booth(event, 'DEMO-01');
    await db.vendor_profile_categories.create({ data: { vendor_profile_id: profile.id, vendor_category_id: category.id } });
    await db.event_allowed_vendor_categories.create({ data: { event_id: event.id, vendor_category_id: category.id } });
    const application = await api('/api/vendor-applications', vendor, { eventId: String(event.id), boothId: String(booth.id) });
    expect(application.status).toBe(201);
    const id = application.body.data.id;
    const attempt = await api('/api/payments', vendor, { vendorApplicationId: id });
    expect(attempt.status).toBe(201);
    const payment = await db.payments.findUniqueOrThrow({ where: { id: BigInt(attempt.body.data.id) } });
    expect((await execute('capture', payment.provider_reference)).status).toBe('SUCCEEDED');
    await events.sweep();

    const request = { rejectionReason: 'Synthetic review' };
    const reject = `/api/vendor-applications/${id}/reject`;
    await owner.query('UPDATE hosted_demo.identity SET enabled = false');
    expect((await api(reject, organizer, request)).status).toBe(503);
    await owner.query('UPDATE hosted_demo.identity SET enabled = true');
    expect((await api(reject, vendor, request)).status).toBe(403);
    const reviewed = await api(reject, organizer, request);
    expect(reviewed.status).toBe(202);
    expect((await db.booths.findUniqueOrThrow({ where: { id: booth.id } })).status).toBe('REFUND_HOLD');
    await events.sweep();
    expect((await execute('complete-refund', reviewed.body.data.refund.refundNo)).status).toBe('SUCCEEDED');
    await events.sweep();
    expect((await db.booths.findUniqueOrThrow({ where: { id: booth.id } })).status).toBe('AVAILABLE');
});

it('enforces the database command quota and advances only the two-stage synthetic fixture', async () => {
    await owner.query("UPDATE hosted_demo.submission_limits SET reset_at = now()");
    const reference = `sbx_pi_${randomUUID()}`;
    for (let index = 0; index < 10; index++) {
        expect((await submit('inspect-payment', reference)).status).toBe('QUEUED');
    }
    await expect(submit('inspect-payment', reference)).rejects.toThrow('submission limit');
    expect((await submit('inspect-payment', reference, undefined, other, beta)).status).toBe('QUEUED');
    await inbox.sweep();
    await inbox.sweep();
    const market = sample.events.find(event => event.slug.endsWith('-market'));
    await expect(advanceHostedSample(db, 'complete-event')).rejects.toThrow('wrong stage');
    expect(await advanceHostedSample(db, 'open-check-in')).toEqual({ eventId: market.id, status: 'ONGOING' });
    expect(await advanceHostedSample(db, 'complete-event')).toEqual({ eventId: market.id, status: 'COMPLETED' });
    expect(await advanceHostedSample(db, 'complete-event')).toEqual({ eventId: market.id, status: 'COMPLETED' });
});
