import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { hashPassword } from '../src/auth/password.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { createOrganizerEventsService } from '../src/events/organizer-events.service.js';
import { createNotificationsService, writeNotification } from '../src/notifications/notifications.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { createReservationExpirationService } from '../src/reservations/reservation-expiration.service.js';
import { requestTicketRefund } from '../src/ticket-orders/ticket-refunds.service.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { checkInTicket } from '../src/tickets/check-ins.service.js';
import { createTicketsService } from '../src/tickets/tickets.service.js';
import { createSettlement } from '../src/finance/settlement.service.js';
import { claimPayout } from '../src/finance/payout-recovery.service.js';
import { cancelEvent, sweepEventCancellations } from '../src/finance/event-cancellation.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

const config = { secret: randomBytes(32), qrLifetimeMs: 60_000, recoveryMs: 150 };
let db, server, auth, password, passwordHash, fixtures, organizer, owner, event, orderService, payments, events, visitor;

beforeAll(async () => {
    db = await connectLocalTestDatabase();
    password = randomBytes(24).toString('hex');
    passwordHash = await hashPassword(password);
    const authConfig = loadAuthConfig({ NODE_ENV: 'test', JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        JWT_ISSUER: 'eventhub-m7-test', JWT_AUDIENCE: 'eventhub-m7-test' });
    auth = createAuthService({ prisma: db, authConfig, accessTokenService: createAccessTokenService(authConfig), dummyPasswordHash: passwordHash });
    orderService = createTicketOrdersService({ prisma: db });
    payments = createPaymentsService({ prisma: db, config });
    events = createPaymentEventsService({ prisma: db, config });
    server = createApp({ authService: auth, authConfig, organizerEventsService: createOrganizerEventsService({ prisma: db }),
        notificationsService: createNotificationsService(db), ticketsService: createTicketsService({ prisma: db }),
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
});
beforeEach(async () => {
    fixtures = createPublicVisitorFixtures(db, passwordHash);
    organizer = await fixtures.user('ORGANIZER');
    owner = await fixtures.organizer(organizer);
    event = await fixtures.event(owner, { published_at: new Date() });
    visitor = await fixtures.user();
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
    if (server) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await db?.$disconnect();
});
// The runner discards its own synthetic M6/M7 cluster after immutable ledger verification.
const path = key => `/api/organizer/events/${event.id}/${key}`;
const tokens = async user => (await auth.login({ email: user.email, password })).data.accessToken;
async function api(uri, { token, body, method = body ? 'POST' : 'GET' } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${uri}`, {
        method, headers: { ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, headers: response.headers, body: await response.json() };
}

async function book({ price = '0.00', account = visitor, capture = true, extra = false } = {}) {
    const type = await fixtures.ticketType(event, { price });
    const result = await orderService.createTicketOrder({ userId: account.id, idempotencyKey: randomUUID(), body: {
        eventId: String(event.id), ticketTypeId: String(type.id),
    } });
    const orderId = BigInt(result.body.data.id);
    let payment;
    if (!type.price.isZero()) {
        const initiated = await payments.createPayment({ userId: account.id, role: 'VISITOR', idempotencyKey: randomUUID(),
            body: { ticketOrderId: String(orderId) } });
        payment = await db.payments.findUniqueOrThrow({ where: { id: BigInt(initiated.body.data.id) } });
        if (capture) {
            const simulator = createSandboxSimulator(db);
            await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
            if (extra) await simulator.recordPayment(payment.provider_reference, 'CAPTURED', { additional: true });
            await events.sweep();
        }
    }
    const ticket = await db.tickets.findFirst({ where: { order_item_relation: { order_id: orderId } } });
    return { orderId, ticket, payment, account };
}

function open(status = 'ONGOING', startAt = new Date(Date.now() - 60_000), endAt = new Date(Date.now() + 600_000)) {
    return db.events.update({ where: { id: event.id }, data: { status, start_at: startAt, end_at: endAt } });
}

async function waitForAdmissionLock() {
    for (let attempt = 0; attempt < 100; attempt++) {
        const [row] = await db.$queryRaw`SELECT count(*)::int AS count FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%FOR UPDATE OF e%'`;
        if (row.count > 0) return;
        await delay(20);
    }
    throw new Error('No waiting check-in session observed at the Event lock');
}

it('keeps before-start display separate, validates the private route, consumes one free ticket and conceals other events', async () => {
    const item = await book();
    const organizerToken = await tokens(organizer);
    const submit = (token = organizerToken, qrToken = item.ticket.qr_token, uri = path('check-ins')) =>
        api(uri, { token, method: 'POST', body: { qrToken } });
    const detail = await api(`/api/tickets/${item.ticket.id}`, { token: await tokens(visitor) });
    expect(detail.body.data.qrToken).toBe(item.ticket.qr_token);
    expect((await submit()).body.error).toBe('CHECK_IN_NOT_OPEN');
    expect((await submit(null)).status).toBe(401);
    expect((await submit(await tokens(visitor))).status).toBe(403);
    const outsider = await fixtures.user('ORGANIZER');
    expect((await submit(await tokens(outsider))).body.error).toBe('EVENT_NOT_FOUND');
    await db.users.update({ where: { id: organizer.id }, data: { account_status: 'SUSPENDED' } });
    expect((await submit()).status).toBe(403);
    await db.users.update({ where: { id: organizer.id }, data: { account_status: 'ACTIVE' } });
    expect((await submit('invalid-fixture-token')).status).toBe(401);
    expect((await api(path('check-ins'), { token: organizerToken, body: { qrToken: item.ticket.qr_token, userId: '1' } })).status).toBe(422);
    const other = await fixtures.event(owner);
    expect((await submit(organizerToken, item.ticket.qr_token, `/api/organizer/events/${other.id}/check-ins`)).body.error).toBe('TICKET_NOT_FOUND');
    const unpaid = await book({ price: '1.00', account: await fixtures.user(), capture: false });
    const attempt = await payments.getPaymentById({ userId: unpaid.account.id, role: 'VISITOR', paymentId: String(unpaid.payment.id) });
    expect(Boolean(attempt.data.qrPayload)).toBe(true);
    expect((await submit(organizerToken, attempt.data.qrPayload)).status).toBe(422);
    expect((await submit(organizerToken, randomBytes(32).toString('hex'))).body.error).toBe('TICKET_NOT_FOUND');
    await open('PUBLISHED');
    const parallel = await Promise.all([submit(), submit()]);
    expect(parallel.map(value => value.status).sort()).toEqual([200, 409]);
    const success = parallel.find(value => value.status === 200);
    expect(success.headers.get('Cache-Control')).toBe('no-store');
    expect(success.body.data).toMatchObject({ status: 'USED', ticketId: String(item.ticket.id) });
    expect(JSON.stringify(success.body)).not.toContain(item.ticket.qr_token);
    expect(parallel.find(value => value.status === 409).body.error).toBe('TICKET_ALREADY_USED');
    const saved = await db.tickets.findUniqueOrThrow({ where: { id: item.ticket.id } });
    expect(saved.checked_in_at.toISOString()).toBe(success.body.data.checkedInAt);
    expect((await submit()).body.error).toBe('TICKET_ALREADY_USED');
    expect(await db.payments.count({ where: { ticket_order_id: item.orderId } })).toBe(0);
});

it('uses inclusive start, exclusive end and the accepted event statuses', async () => {
    const item = await book();
    const scan = () => checkInTicket(db, organizer.id, event.id, item.ticket.qr_token);
    const now = new Date();
    for (const status of ['DRAFT', 'VENDOR_OPEN', 'COMPLETED', 'CANCELLED']) {
        await open(status);
        await expect(scan()).rejects.toMatchObject({ code: 'CHECK_IN_NOT_OPEN' });
    }
    await open('ONGOING', new Date(+now - 60000), now);
    vi.setSystemTime(now);
    await expect(scan()).rejects.toMatchObject({ code: 'CHECK_IN_NOT_OPEN' });
    await open('ONGOING', now);
    expect((await scan()).data.checkedInAt).toBe(now.toISOString());
});

it('waits for the Event lock and validates the admission clock after the wait', async () => {
    const item = await book();
    const current = await open();
    const acquired = Promise.withResolvers();
    const released = Promise.withResolvers();
    const lock = db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`;
        acquired.resolve();
        await released.promise;
    }, { timeout: 10000 });
    await Promise.race([acquired.promise, lock]);
    const scan = checkInTicket(db, organizer.id, event.id, item.ticket.qr_token).catch(error => error);
    try {
        await waitForAdmissionLock();
        vi.setSystemTime(current.end_at);
    } finally {
        released.resolve();
        await lock;
    }
    expect(await scan).toMatchObject({ code: 'CHECK_IN_NOT_OPEN' });
    expect((await db.tickets.findUniqueOrThrow({ where: { id: item.ticket.id } })).checked_in_at).toBeNull();
});

it('suspends legitimate paid refunds and preserves admission through an unrelated excess compensation', async () => {
    const first = await book({ price: '12.34' });
    const second = await book({ price: '45.67', account: await fixtures.user(), extra: true });
    await open();
    const scan = () => checkInTicket(db, organizer.id, event.id, first.ticket.qr_token);
    const initial = await requestTicketRefund(db, first.orderId, 'M7 suspension fixture');
    await expect(scan()).rejects.toMatchObject({ code: 'TICKET_NOT_ACTIVE' });
    await events.sweep();
    const provider = createSandboxSimulator(db);
    const refund = await db.refunds.findUniqueOrThrow({ where: { id: BigInt(initial.refund.id) } });
    expect(refund.status).toBe('PROCESSING');
    await expect(scan()).rejects.toMatchObject({ code: 'TICKET_NOT_ACTIVE' });
    await provider.recordRefund(refund.provider_reference, false);
    await events.sweep();
    expect((await db.refunds.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe('FAILED');
    await expect(scan()).rejects.toMatchObject({ code: 'TICKET_NOT_ACTIVE' });
    const excess = await db.refunds.findFirstOrThrow({ where: { payment_id: second.payment.id, effect: 'NONE' } });
    await provider.recordRefund(excess.provider_reference, true);
    await events.sweep();
    expect((await db.refunds.findUniqueOrThrow({ where: { id: excess.id } })).status).toBe('COMPLETED');
    expect((await checkInTicket(db, organizer.id, event.id, second.ticket.qr_token)).data.status).toBe('USED');
    expect((await requestTicketRefund(db, second.orderId, 'used ticket')).outcome).toBe('USED_TICKET_RECONCILIATION');
    expect(await db.refunds.count({ where: { payment_id: second.payment.id, effect: 'REVOKE_TICKET' } })).toBe(0);
    await cancelEvent(db, event.id, 'M7 cancellation fixture');
    await sweepEventCancellations(db);
    expect((await db.tickets.findUniqueOrThrow({ where: { id: second.ticket.id } })).status).toBe('USED');
    await expect(checkInTicket(db, organizer.id, event.id, first.ticket.qr_token))
        .rejects.toMatchObject({ code: 'CHECK_IN_NOT_OPEN' });
});

it('preserves admission across a failed transaction, and resolves simultaneous refund or cancellation correctly', async () => {
    const item = await book({ price: '19.99' });
    await open();
    const interrupted = db.$extends({ query: { tickets: {
        async updateMany({ args, query }) { await query(args); throw new Error('synthetic check-in write failure'); },
    } } });
    await expect(checkInTicket(interrupted, organizer.id, event.id, item.ticket.qr_token)).rejects.toThrow('synthetic check-in write failure');
    expect((await db.tickets.findUniqueOrThrow({ where: { id: item.ticket.id } })).checked_in_at).toBeNull();
    const [scan, refund] = await Promise.allSettled([
        checkInTicket(db, organizer.id, event.id, item.ticket.qr_token), requestTicketRefund(db, item.orderId, 'concurrent fixture'),
    ]);
    expect(refund.status).toBe('fulfilled');
    expect(refund.value.outcome).toBe(scan.status === 'fulfilled' ? 'USED_TICKET_RECONCILIATION' : 'REFUND');
    if (scan.status === 'rejected') expect(scan.reason.code).toBe('TICKET_NOT_ACTIVE');

    const another = await fixtures.event(owner);
    event = another;
    const other = await book();
    await open();
    const [admission, cancellation] = await Promise.allSettled([
        checkInTicket(db, organizer.id, event.id, other.ticket.qr_token), cancelEvent(db, event.id, 'concurrent fixture'),
    ]);
    expect(cancellation.status).toBe('fulfilled');
    await sweepEventCancellations(db);
    const state = await db.tickets.findUniqueOrThrow({ where: { id: other.ticket.id } });
    expect(state.status).toBe(admission.status === 'fulfilled' ? 'USED' : 'CANCELLED');
    if (admission.status === 'rejected') expect(admission.reason.code).toBe('CHECK_IN_NOT_OPEN');
});

it('blocks check-in waiting on uncommitted refund suspension or event cancellation', async () => {
    const paid = await book({ price: '19.99' });
    const free = await book({ account: await fixtures.user() });
    await open();

    async function verifyBlocked(ticket, model, mutate, error) {
        const entered = Promise.withResolvers();
        const release = Promise.withResolvers();
        const paused = db.$extends({ query: { [model]: {
            async update({ args, query }) {
                const row = await query(args);
                entered.resolve();
                await release.promise;
                return row;
            },
        } } });
        const mutation = mutate(paused);
        await Promise.race([entered.promise, mutation]);
        const scan = checkInTicket(db, organizer.id, event.id, ticket.qr_token).catch(result => result);
        try {
            await waitForAdmissionLock();
        } finally {
            release.resolve();
            await mutation;
        }
        expect(await scan).toMatchObject({ code: error });
        expect((await db.tickets.findUniqueOrThrow({ where: { id: ticket.id } })).checked_in_at).toBeNull();
    }
    await verifyBlocked(paid.ticket, 'tickets', client => requestTicketRefund(client, paid.orderId, 'M7 lock fixture'), 'TICKET_NOT_ACTIVE');
    await verifyBlocked(free.ticket, 'events', client => cancelEvent(client, event.id, 'M7 lock fixture'), 'CHECK_IN_NOT_OPEN');
    await sweepEventCancellations(db);
    expect((await db.tickets.findUniqueOrThrow({ where: { id: free.ticket.id } })).status).toBe('CANCELLED');
});

it('scopes minimal attendees and derives inventory, historical admission and M6 financial analytics', async () => {
    const free = await book();
    const paid = await book({ price: '12.34', account: await fixtures.user(), extra: true });
    const suspended = await book({ price: '45.67', account: await fixtures.user() });
    await book({ price: '29.00', account: await fixtures.user(), capture: false });
    await requestTicketRefund(db, suspended.orderId, 'Analytics fixture');
    await fixtures.booth(event);
    await open();
    await checkInTicket(db, organizer.id, event.id, free.ticket.qr_token);
    const token = await tokens(organizer);
    const outsider = await tokens(await fixtures.user('ORGANIZER'));
    expect((await api(path('attendees'), { token: outsider })).body.error).toBe('EVENT_NOT_FOUND');
    expect((await api(path('analytics'), { token: outsider })).body.error).toBe('EVENT_NOT_FOUND');
    const list = await api(path('attendees?pageSize=1&page=2'), { token });
    expect(list.body.meta).toEqual({ page: 2, pageSize: 1, totalItems: 3, totalPages: 3 });
    expect(list.body.data).toHaveLength(1);
    const own = await api(path(`attendees?admissionStatus=VALID&q=${encodeURIComponent(paid.ticket.ticket_code)}`), { token });
    expect(own.body.data[0]).toMatchObject({ ticketId: String(paid.ticket.id), admissionStatus: 'VALID' });
    expect(JSON.stringify(own.body)).not.toMatch(/qrToken|attendeeEmail|password|provider_reference/);
    expect((await api(path('attendees?admissionStatus=SUSPENDED'), { token })).body.meta.totalItems).toBe(1);
    expect((await api(path('attendees?status=USED'), { token })).body.data[0].ticketId).toBe(String(free.ticket.id));
    const now = new Date();
    await open('COMPLETED', new Date(+now - 120000), new Date(+now - 60000));
    const summary = await api(path('analytics'), { token });
    expect(summary.status).toBe(200);
    expect(summary.body.data).toMatchObject({
        booths: { available: 1, total: 1, confirmed: 0, occupancyRate: 0 },
        attendance: { issued: 3, valid: 2, validUnused: 1, checkedIn: 1, checkInRate: 50 },
        financial: { verifiedGrossReceipts: 70.35, outstandingRefundObligations: 58.01, settlementEligibleAmount: 0 },
        timezone: 'Asia/Bangkok',
    });
    expect(summary.body.data.timeseries.reduce((sum, row) => sum + row.issuedTickets, 0)).toBe(3);
    expect(summary.body.data.timeseries.reduce((sum, row) => sum + row.checkIns, 0)).toBe(1);
});

it('lists notifications for all active roles, preserves first-read and emits one expiry notification', async () => {
    const vendor = await fixtures.user('VENDOR');
    const order = await book({ price: '12.34', capture: false });
    const deadline = (await db.ticket_orders.findUniqueOrThrow({ where: { id: order.orderId } })).payment_due_at;
    vi.setSystemTime(deadline);
    const worker = createReservationExpirationService({ prisma: db });
    await Promise.all([worker.processCandidate('TICKET_ORDER', order.orderId), worker.processCandidate('TICKET_ORDER', order.orderId)]);
    vi.useRealTimers();
    await db.$transaction(async tx => {
        for (const user of [visitor, vendor, organizer]) {
            const data = { user_id: user.id, type: 'EVENT', title: 'Fixture notice', message: 'Test content' };
            await writeNotification(tx, `m7-fixture:${user.id}`, data);
            await writeNotification(tx, `m7-fixture:${user.id}`, data);
        }
    });
    const visitorToken = await tokens(visitor);
    const vendorToken = await tokens(vendor);
    const orgToken = await tokens(organizer);
    const endpoint = '/api/me/notifications';
    const notice = await api(endpoint + '?pageSize=1', { token: visitorToken });
    expect(notice.body.meta).toMatchObject({ totalItems: 2, unreadCount: 2 });
    expect(notice.headers.get('Cache-Control')).toBe('no-store');
    const id = notice.body.data[0].id;
    expect((await api(endpoint, { token: vendorToken })).body.meta.unreadCount).toBe(1);
    expect((await api(endpoint, { token: orgToken })).body.meta.unreadCount).toBe(1);
    const mark = (token, body = { isRead: true }) => api(`${endpoint}/${id}`, { token, body, method: 'PATCH' });
    expect((await mark(vendorToken)).body.error).toBe('NOTIFICATION_NOT_FOUND');
    expect((await mark(visitorToken, { isRead: false })).status).toBe(422);
    const [one, two] = await Promise.all([mark(visitorToken), mark(visitorToken)]);
    expect(one.body.data.readAt).toBeTruthy();
    expect(one.body.data.readAt).toBe(two.body.data.readAt);
    expect((await api(endpoint + '?isRead=true', { token: visitorToken })).body.meta)
        .toMatchObject({ totalItems: 1, unreadCount: 1 });
    expect(await db.notifications.count({ where: { deduplication_key: `order:${order.orderId}:expired` } })).toBe(1);
    const rolledBack = 'm7-fixture-rollback';
    await expect(db.$transaction(async tx => {
        await writeNotification(tx, rolledBack, { user_id: visitor.id, type: 'EVENT', title: 'Rollback', message: 'Fixture' });
        throw new Error('synthetic notification rollback');
    })).rejects.toThrow('synthetic notification rollback');
    expect(await db.notifications.count({ where: { deduplication_key: rolledBack } })).toBe(0);
});

it('reports exact verified receipts, completed refunds, payout and post-payout adjustment across all pages', async () => {
    const payable = await book({ price: '12.34', extra: true });
    const refunded = await book({ price: '21.11', account: await fixtures.user() });
    await requestTicketRefund(db, refunded.orderId, 'M7 legitimate refund fixture');
    await events.sweep();
    const provider = createSandboxSimulator(db);
    const refunds = await db.refunds.findMany({
        where: { payment_id: { in: [payable.payment.id, refunded.payment.id] }, status: 'PROCESSING' },
    });
    expect(refunds).toHaveLength(2);
    for (const refund of refunds) await provider.recordRefund(refund.provider_reference, true);
    await events.sweep();
    await open();
    await expect(checkInTicket(db, organizer.id, event.id, refunded.ticket.qr_token)).rejects.toMatchObject({ code: 'TICKET_NOT_ACTIVE' });
    const now = Date.now();
    await open('COMPLETED', new Date(now - 120000), new Date(now - 60000));
    const batch = await createSettlement(db, event.id);
    expect(batch).toMatchObject({ grossAmount: 45.79, refundAmount: 33.45, netAmount: 12.34 });
    await claimPayout(db, BigInt(batch.id));
    const stored = await db.payouts.findUniqueOrThrow({ where: { id: BigInt(batch.id) } });
    await provider.recordPayout(stored.provider_reference, true);
    await events.sweep();
    await requestTicketRefund(db, payable.orderId, 'M7 adjustment fixture');
    const report = (await api(path('analytics'), { token: await tokens(organizer) })).body.data;
    expect(report.financial).toMatchObject({
        verifiedGrossReceipts: 45.79, completedRefunds: 33.45, netVerifiedReceipts: 12.34,
        outstandingRefundObligations: 12.34, previouslySettledAmount: 12.34, paidPayouts: 1,
        settlementEligibleAmount: 0, currentPayoutStatus: 'PAID',
    });
    expect(report.financial.blockers).toContain('FINANCIAL_RECONCILIATION');
    expect(report.timeseries.reduce((sum, row) => sum + row.issuedTickets, 0)).toBe(2);
    expect(report.timeseries.reduce((sum, row) => sum + row.checkIns, 0)).toBe(0);
    expect(report.timeseries.reduce((sum, row) => sum + Math.round(row.receipts * 100), 0)).toBe(4579);
    expect(report.timeseries.reduce((sum, row) => sum + Math.round(row.refunds * 100), 0)).toBe(3345);
    expect(report.attendance.states).toMatchObject({ VALID: 0, SUSPENDED: 1, REFUNDED: 1 });
});

it('distinguishes zero-transfer accounting, empty events and a conflicting paid entitlement', async () => {
    const token = await tokens(organizer);
    const read = async () => (await api(path('analytics'), { token })).body.data;
    const empty = await read();
    expect(empty.booths).toMatchObject({ total: 0, occupancyRate: 0 });
    expect(empty.attendance).toMatchObject({ issued: 0, checkInRate: 0 });
    expect(empty.timeseries).toEqual([]);

    const paid = await book({ price: '12.34' });
    const requested = await requestTicketRefund(db, paid.orderId, 'M7 no transfer fixture');
    await events.sweep();
    const refund = await db.refunds.findUniqueOrThrow({ where: { id: BigInt(requested.refund.id) } });
    await createSandboxSimulator(db).recordRefund(refund.provider_reference, true);
    await events.sweep();
    const now = Date.now();
    await open('COMPLETED', new Date(now - 120000), new Date(now - 60000));
    const batch = await createSettlement(db, event.id);
    expect(batch.outcome).toBe('NO_TRANSFER');
    expect((await read()).financial).toMatchObject({ currentPayoutStatus: 'NO_TRANSFER', paidPayouts: 0,
        previouslySettledAmount: 0, verifiedGrossReceipts: 12.34, completedRefunds: 12.34, netVerifiedReceipts: 0 });

    event = await fixtures.event(owner, { published_at: new Date() });
    const other = await book({ price: '5.67' });
    await open();
    await db.reservation_exceptions.create({ data: {
        resource_type: 'TICKET_ORDER', resource_id: other.orderId, reason: 'SYNTHETIC_CONFLICT', details: {},
    } });
    await expect(checkInTicket(db, organizer.id, event.id, other.ticket.qr_token)).rejects.toMatchObject({ code: 'TICKET_NOT_ACTIVE' });
    expect((await api(path('attendees'), { token })).body.data[0].admissionStatus).toBe('INVALIDATED');
    const blocked = await read();
    expect(blocked.attendance).toMatchObject({ issued: 1, validUnused: 0 });
    expect(blocked.financial).toMatchObject({ verifiedGrossReceipts: 5.67, completedRefunds: 0, paidPayouts: 0 });
    expect(blocked.financial.blockers).toContain('FINANCIAL_RECONCILIATION');
});

it('uses effective availability and counts only matching confirmed inventory as occupied', async () => {
    const profile = await fixtures.vendor(await fixtures.user('VENDOR'));
    const mappings = [
        ['available', 'AVAILABLE', null],
        ['live', 'PAYMENT_HOLD', 'PENDING_PAYMENT'],
        ['review', 'RESERVED_PENDING_REVIEW', 'PAID_PENDING_REVIEW'],
        ['confirmed', 'RESERVED', 'CONFIRMED'],
        ['refund', 'REFUND_HOLD', 'REJECTED'],
        ['unavailable', 'UNAVAILABLE', null],
        ['expired', 'PAYMENT_HOLD', 'PENDING_PAYMENT'],
    ];
    for (const [code, boothStatus, applicationStatus] of mappings) {
        const booth = await fixtures.booth(event, code);
        const application = applicationStatus ? await fixtures.vendorApplication(event, profile, booth, {
            status: applicationStatus, ...(code === 'expired' && { created_at: new Date(Date.now() - 20 * 60000),
                reservation_expires_at: new Date(Date.now() - 5 * 60000) }),
        }) : null;
        await db.booths.update({ where: { id: booth.id }, data: {
            status: boothStatus, held_by_application_id: application?.id ?? null,
            hold_expires_at: boothStatus === 'PAYMENT_HOLD' ? application.reservation_expires_at : null,
        } });
    }
    const report = (await api(path('analytics'), { token: await tokens(organizer) })).body.data;
    expect(report.booths).toMatchObject({ total: 7, confirmed: 1, available: 2, pendingReview: 1,
        states: { AVAILABLE: 2, PAYMENT_HOLD: 1, RESERVED_PENDING_REVIEW: 1, RESERVED: 1, REFUND_HOLD: 1, UNAVAILABLE: 1 },
    });
    expect(report.booths.occupancyRate).toBeCloseTo(100 / 7);
    expect(report.attendance.checkInRate).toBe(0);
    const expired = await db.booths.findFirstOrThrow({ where: { event_id: event.id, booth_code: 'expired' } });
    expect(expired.status).toBe('PAYMENT_HOLD');
});
