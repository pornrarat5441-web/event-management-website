import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { createSandboxSimulator, sandboxReference } from '../src/payments/sandbox-provider.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';
import { createReservationExpirationService } from '../src/reservations/reservation-expiration.service.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createVendorApplicationsService } from '../src/vendorApplication/vendor-applications.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

const config = { secret: randomBytes(32), qrLifetimeMs: 60_000, recoveryMs: 100 };
let db, fixtures, account, other, owner, event, payments, simulator, events, orders, vendors;

beforeAll(async () => { db = await connectLocalTestDatabase(); });
beforeEach(async () => {
    fixtures = createPublicVisitorFixtures(db, 'm5-fixture-password-hash-not-used');
    account = await fixtures.user();
    other = await fixtures.user();
    owner = await fixtures.organizer(await fixtures.user('ORGANIZER'));
    event = await fixtures.event(owner, { max_attendees: 4 });
    payments = createPaymentsService({ prisma: db, config });
    simulator = createSandboxSimulator(db);
    events = createPaymentEventsService({ prisma: db, config });
    orders = createTicketOrdersService({ prisma: db });
    vendors = createVendorApplicationsService({ prisma: db });
});
afterEach(async () => { vi.useRealTimers(); await fixtures.cleanup(); });
afterAll(async () => { await db?.$disconnect(); });

async function order(price = '12.34', user = account, type) {
    const ticket = type ?? await fixtures.ticketType(event, { price });
    const { body } = await orders.createTicketOrder({
        userId: user.id, idempotencyKey: randomUUID(), body: { eventId: String(event.id), ticketTypeId: String(ticket.id) },
    });
    return BigInt(body.data.id);
}

async function vendorHold(booth) {
    const seller = await fixtures.vendor(await fixtures.user('VENDOR'));
    const category = await fixtures.vendorCategory('M5');
    await db.vendor_profile_categories.create({ data: { vendor_profile_id: seller.id, vendor_category_id: category.id } });
    await db.event_allowed_vendor_categories.create({ data: { event_id: event.id, vendor_category_id: category.id } });
    const { body } = await vendors.createApplication({ userId: seller.user_id, idempotencyKey: randomUUID(),
        body: { eventId: String(event.id), boothId: String(booth.id) } });
    return { seller, id: BigInt(body.data.id) };
}

function begin(id, user = account, key = randomUUID()) {
    const ticket = user.role !== 'VENDOR';
    return payments.createPayment({ userId: user.id, role: user.role, idempotencyKey: key,
        body: ticket ? { ticketOrderId: String(id) } : { vendorApplicationId: String(id) } });
}

const getAttempt = result => db.payments.findUniqueOrThrow({ where: { id: BigInt(result.body.data.id) } });
const readOrder = id => db.ticket_orders.findUniqueOrThrow({ where: { id } });
const readApp = id => db.vendor_applications.findUniqueOrThrow({ where: { id } });
const readBooth = booth => db.booths.findUniqueOrThrow({ where: { id: booth.id } });
const ticketCount = id => db.tickets.count({ where: { order_item_relation: { order_id: id } } });
const refundFor = id => db.refunds.findFirstOrThrow({ where: { payment_id: id } });
const vendorActor = seller => ({ id: seller.user_id, role: 'VENDOR' });

function signed(row, at) {
    const { body, headers } = signSandboxEvent(config.secret, row.facts, at);
    return [body, headers['X-EventHub-Timestamp'], headers['X-EventHub-Signature']];
}

it('reuses the one durable exact attempt across different keys, with only the authorized payer receiving QR', async () => {
    const id = await order();
    const originalDeadline = (await readOrder(id)).payment_due_at;
    const key = randomUUID();
    const attempts = await Promise.all([begin(id, account, key), begin(id)]);
    expect(attempts.map(row => row.status).sort()).toEqual([200, 201]);
    const payment = await getAttempt(attempts[0]);
    expect(attempts.every(row => row.body.data.id === String(payment.id))).toBe(true);
    const receipt = await begin(id, account, key);
    expect(receipt.replayed).toBe(true);
    expect(receipt.body.data).toMatchObject({ amount: 12.34, mode: 'sandbox', qrPayload: expect.stringMatching(/^EVENTHUB-SANDBOX:/) });
    const intent = await db.sandbox_payment_intents.findUniqueOrThrow({ where: { payment_id: payment.id } });
    expect(intent.amount_satang).toBe(1234n);
    expect(intent.expires_at <= originalDeadline).toBe(true);
    expect((await readOrder(id)).payment_due_at).toEqual(originalDeadline);
    expect(await db.payments.count({ where: { ticket_order_id: id } })).toBe(1);
    const read = (service, userId, role) => service.getPaymentById({ userId, role, paymentId: payment.id });
    await expect(read(payments, other.id, 'VISITOR')).rejects.toMatchObject({ code: 'PAYMENT_NOT_FOUND' });
    expect((await read(payments, owner.user_id, 'ORGANIZER')).data.qrPayload).toBeNull();
    expect((await read(createPaymentsService({ prisma: db }), account.id, 'VISITOR')).data.qrPayload).toBeNull();
});

it('rejects free orders and keeps known failed and expired attempts independently replaceable', async () => {
    await expect(begin(await order('0.00', other), other)).rejects.toMatchObject({ code: 'PAYMENT_NOT_REQUIRED' });
    const id = await order();
    const deadline = (await readOrder(id)).payment_due_at;
    const failed = await getAttempt(await begin(id));
    await simulator.recordPayment(failed.provider_reference, 'PAYMENT_FAILED');
    await events.sweep();
    const expired = await getAttempt(await begin(id));
    vi.setSystemTime(expired.qr_expires_at);
    await createReservationExpirationService({ prisma: db }).processCandidate('PAYMENT', expired.id);
    const latest = await getAttempt(await begin(id));
    expect(await db.payments.findMany({ where: { ticket_order_id: id }, orderBy: { id: 'asc' }, select: { status: true } }))
        .toEqual([{ status: 'FAILED' }, { status: 'EXPIRED' }, { status: 'PENDING' }]);
    expect(latest.qr_expires_at <= deadline).toBe(true);
    expect((await readOrder(id)).payment_due_at).toEqual(deadline);
});

it('authenticates exact bytes, deduplicates events and captures, and fulfills exactly one ticket', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    const delivery = await simulator.recordPayment(payment.provider_reference, 'CAPTURED', { manual: true });
    const [body, at, signature] = signed(delivery);
    expect(() => events.receive(Buffer.concat([body, Buffer.from(' ')]), at, signature)).toThrowError(/signature/i);
    expect(() => events.receive(...signed(delivery, Date.now() - 360_000))).toThrowError(/signature/i);
    await events.receive(body, at, signature);
    await events.receive(body, at, signature);
    await expect(events.receive(...signed({ ...delivery, facts: { ...delivery.facts, amountSatang: '1' } })))
        .rejects.toMatchObject({ code: 'PROVIDER_EVENT_CONFLICT' });
    await simulator.repeatCapture(delivery.event_key);
    await Promise.all([events.sweep(), createPaymentEventsService({ prisma: db, config }).sweep()]);
    await events.sweep();
    expect((await readOrder(id)).status).toBe('CONFIRMED');
    expect(await ticketCount(id)).toBe(1);
    expect(await db.payment_captures.count({ where: { payment_id: payment.id, outcome: 'FULFILLED' } })).toBe(1);
    expect(await db.notifications.count({ where: { related_payment_id: payment.id, type: 'PAYMENT' } })).toBe(1);
});

it('keeps distinct actual captures and verifies full compensation without revoking the legitimate ticket', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED', { additional: true });
    await events.sweep();
    const refund = await refundFor(payment.id);
    expect(refund.status).toBe('PROCESSING');
    expect(refund.amount.toFixed(2)).toBe('12.34');
    await expect(db.refunds.create({ data: { refund_no: randomUUID(), payment_id: payment.id, amount: '12.34', reason: 'fixture' } })).rejects.toThrow();
    await expect(db.refunds.update({ where: { id: refund.id }, data: { status: 'COMPLETED' } })).rejects.toThrow();
    await simulator.recordRefund(refund.provider_reference, false);
    await events.sweep();
    expect((await refundFor(payment.id)).status).toBe('FAILED');
    const completed = await simulator.recordRefund(refund.provider_reference, true);
    await events.receive(...signed(completed));
    await events.sweep();
    expect((await refundFor(payment.id)).status).toBe('COMPLETED');
    expect(await db.refunds.count({ where: { payment_id: payment.id } })).toBe(1);
    const captures = await db.payment_captures.findMany({
        where: { payment_id: payment.id }, orderBy: { id: 'asc' }, include: { refund: true },
    });
    expect(captures).toHaveLength(2);
    expect(captures[0]).toMatchObject({ outcome: 'FULFILLED', fulfilled_order_id: id, amount_satang: 1234n, refund: null });
    expect(captures[1]).toMatchObject({ outcome: 'COMPENSATE', reason: 'DUPLICATE_CAPTURE', fulfilled_order_id: null,
        amount_satang: 1234n, refund: { id: refund.id, status: 'COMPLETED' } });
    expect(captures[0].reference).not.toBe(captures[1].reference);
    expect((await getAttempt({ body: { data: { id: payment.id } } })).amount.toFixed(2)).toBe('12.34');
    expect((await readOrder(id)).status).toBe('CONFIRMED');
    expect(await db.tickets.findFirst({ where: { order_item_relation: { order_id: id } }, select: { status: true } }))
        .toEqual({ status: 'ACTIVE' });
    expect(await ticketCount(id)).toBe(1);
    await expect(payments.getRefundById({ userId: other.id, role: 'VISITOR', refundId: refund.id }))
        .rejects.toMatchObject({ code: 'REFUND_NOT_FOUND' });
    expect((await payments.getRefundById({ userId: account.id, role: 'VISITOR', refundId: refund.id })).data.status).toBe('COMPLETED');
});

it.each([{ amountSatang: '1235' }, { currency: 'USD' }])('retains exact mismatched capture evidence for reconciliation (%j)', async fields => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED', fields);
    await events.sweep();
    const capture = await db.payment_captures.findFirstOrThrow({ where: { payment_id: payment.id } });
    expect(capture).toMatchObject({ outcome: 'REVIEW', amount_satang: BigInt(fields.amountSatang ?? '1234'), currency: fields.currency ?? 'THB' });
    expect((await readOrder(id)).status).toBe('PENDING_PAYMENT');
    expect(await ticketCount(id)).toBe(0);
    expect(await db.refunds.count({ where: { payment_id: payment.id } })).toBe(0);
});

it('confirms an eligible Vendor and only moves its exact physical booth to awaiting review', async () => {
    const booth = await fixtures.booth(event);
    const { id, seller } = await vendorHold(booth);
    const held = await readBooth(booth);
    await db.booth_types.update({ where: { id: booth.booth_type_id }, data: { price: '129.90' } });
    const payment = await getAttempt(await begin(id, vendorActor(seller)));
    expect(payment.amount.toFixed(2)).toBe('100.00');
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await events.sweep();
    expect(await readApp(id)).toMatchObject({ status: 'PAID_PENDING_REVIEW', reservation_expires_at: held.hold_expires_at });
    expect(await readBooth(booth)).toMatchObject({ status: 'RESERVED_PENDING_REVIEW', held_by_application_id: id, hold_expires_at: null });
    await createReservationExpirationService({ prisma: db }).sweep();
    expect((await readBooth(booth)).status).toBe('RESERVED_PENDING_REVIEW');
});

it('compensates a late Vendor capture without changing a newer hold', async () => {
    const booth = await fixtures.booth(event);
    const { id, seller } = await vendorHold(booth);
    const payment = await getAttempt(await begin(id, vendorActor(seller)));
    vi.setSystemTime((await readApp(id)).reservation_expires_at);
    await createReservationExpirationService({ prisma: db }).sweep();
    const replacement = await vendorHold(booth);
    const newHold = await readBooth(booth);
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await events.sweep();
    expect((await readApp(id)).status).toBe('PAYMENT_EXPIRED');
    expect((await refundFor(payment.id)).reason).toBe('EXPIRED_RESERVATION');
    expect(newHold.held_by_application_id).toBe(replacement.id);
    expect(await readBooth(booth)).toEqual(newHold);
});

it('preserves capture facts on issuance rollback and recovers through a fresh worker', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    const delivery = await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    const injected = db.$extends({ query: { tickets: { async create({ args, query }) {
        await query(args);
        throw new Error('fixture concurrent issuance interruption');
    } } } });
    expect((await createPaymentEventsService({ prisma: injected, config }).sweep()).failed).toBe(1);
    expect((await readOrder(id)).status).toBe('PENDING_PAYMENT');
    expect(await ticketCount(id)).toBe(0);
    expect(await db.payment_captures.count({ where: { payment_id: payment.id, outcome: 'PENDING' } })).toBe(1);
    const row = await db.sandbox_payment_events.findUniqueOrThrow({ where: { id: delivery.id } });
    expect(row.processed_at).toBeNull();
    vi.setSystemTime(row.retry_at);
    await createPaymentEventsService({ prisma: db, config }).sweep();
    expect(await ticketCount(id)).toBe(1);
});

it('samples the deadline after actual PostgreSQL lock waits and keeps cancelled/expired rights closed', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    const delivery = await simulator.recordPayment(payment.provider_reference, 'CAPTURED', { manual: true });
    await events.receive(...signed(delivery));
    // Store receipt first, then pause the protected fulfillment after it contends for Event.
    const start = Promise.withResolvers();
    const release = Promise.withResolvers();
    const barrier = db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`;
        start.resolve();
        await release.promise;
    }, { timeout: 10_000 });
    let processing;
    try {
        await Promise.race([start.promise, barrier]);
        processing = events.process(delivery.id);
        let observed = false;
        for (let i = 0; i < 120 && !observed; i++) {
            const [locks] = await db.$queryRaw`
                SELECT count(*)::int AS waiting FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'
                  AND query LIKE '%FROM events%' AND query LIKE '%FOR UPDATE%'
            `;
            observed = locks.waiting > 0;
            if (!observed) await delay(25);
        }
        expect(observed).toBe(true);
        vi.setSystemTime((await readOrder(id)).payment_due_at);
    } finally {
        release.resolve();
        await barrier;
        await processing;
    }
    expect(await ticketCount(id)).toBe(0);
    expect((await refundFor(payment.id)).reason).toBe('LATE_CONFIRMATION');
    await createReservationExpirationService({ prisma: db }).sweep();
    expect((await readOrder(id)).status).toBe('EXPIRED');
});

it('retains receipts against cancelled orders and denies cancellation once a genuine capture has arrived', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    const snapshot = await readOrder(id);
    const cancel = orderId => orders.cancelTicketOrder({ userId: account.id, orderId: String(orderId), idempotencyKey: randomUUID() });
    await cancel(id);
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await events.sweep();
    expect((await readOrder(id)).status).toBe('CANCELLED');
    expect((await readOrder(id)).payment_due_at).toEqual(snapshot.payment_due_at);
    expect((await refundFor(payment.id)).reason).toBe('CANCELLED_RESERVATION');
    expect(await ticketCount(id)).toBe(0);

    const nextId = await order();
    const next = await getAttempt(await begin(nextId));
    await simulator.recordPayment(next.provider_reference, 'CAPTURED');
    await expect(cancel(nextId)).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await events.sweep();
    expect((await readOrder(nextId)).status).toBe('CONFIRMED');
    expect(await ticketCount(nextId)).toBe(1);
});

it('compensates a second capture from a different attempt and keeps the fulfilled attempt selected', async () => {
    const id = await order();
    const first = await getAttempt(await begin(id));
    await simulator.recordPayment(first.provider_reference, 'PAYMENT_FAILED');
    await events.sweep();
    const second = await getAttempt(await begin(id));
    await simulator.recordPayment(second.provider_reference, 'CAPTURED');
    await events.sweep();
    await simulator.recordPayment(first.provider_reference, 'CAPTURED');
    await events.sweep();
    const summary = (await orders.getMyTicketOrder({ userId: account.id, orderId: String(id) })).data;
    expect(summary.paymentId).toBe(String(second.id));
    expect(summary.compensationPaymentIds).toEqual([String(first.id)]);
    expect((await refundFor(first.id)).reason).toBe('DUPLICATE_CAPTURE');
    expect(await db.refunds.count({ where: { payment_id: second.id } })).toBe(0);
    expect(await ticketCount(id)).toBe(1);
});

it('rejects invalid initiation scope, inactive payers, unavailable parents and a mismatched live booth', async () => {
    const id = await order();
    await expect(begin(id, other)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
    await expect(begin(9999999n)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
    await expect(payments.createPayment({ userId: account.id, role: 'VENDOR', idempotencyKey: randomUUID(), body: { ticketOrderId: String(id) } }))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await db.users.update({ where: { id: account.id }, data: { account_status: 'SUSPENDED' } });
    await expect(begin(id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await db.users.update({ where: { id: account.id }, data: { account_status: 'ACTIVE' } });
    await orders.cancelTicketOrder({ userId: account.id, orderId: String(id), idempotencyKey: randomUUID() });
    await expect(begin(id)).rejects.toMatchObject({ code: 'INVALID_STATE' });
    const expired = await order();
    await db.ticket_orders.update({ where: { id: expired }, data: { payment_due_at: new Date(Date.now() - 1000) } });
    await expect(begin(expired)).rejects.toMatchObject({ code: 'RESERVATION_EXPIRED' });
    const booth = await fixtures.booth(event);
    const { seller, id: applicationId } = await vendorHold(booth);
    await db.booths.update({ where: { id: booth.id }, data: { status: 'UNAVAILABLE' } });
    await expect(begin(applicationId, vendorActor(seller))).rejects.toMatchObject({ code: 'INVALID_HOLD' });
    expect(await db.payments.count({ where: { OR: [{ ticket_order_id: { in: [id, expired] } }, { vendor_application_id: applicationId }] } })).toBe(0);
});

it('compensates a capture exactly at the parent deadline without issuing a ticket', async () => {
    const id = await order('120.00');
    const payment = await getAttempt(await begin(id));
    vi.setSystemTime((await readOrder(id)).payment_due_at);
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await events.sweep();
    const capture = await db.payment_captures.findFirstOrThrow({ where: { payment_id: payment.id } });
    expect(capture.occurred_at).toEqual((await readOrder(id)).payment_due_at);
    expect(capture.outcome).toBe('COMPENSATE');
    expect((await refundFor(payment.id)).amount.toFixed(2)).toBe('120.00');
    expect(await ticketCount(id)).toBe(0);
});

it('rolls back Vendor fulfillment when notification fails and keeps another booth independently payable', async () => {
    const first = await fixtures.booth(event, 'M5-1');
    const second = await fixtures.booth(event, 'M5-2');
    const { id, seller } = await vendorHold(first);
    const actor = vendorActor(seller);
    const result = await vendors.createApplication({ userId: actor.id, idempotencyKey: randomUUID(),
        body: { eventId: String(event.id), boothId: String(second.id) } });
    const secondId = BigInt(result.body.data.id);
    const payment = await getAttempt(await begin(id, actor));
    const secondPayment = await getAttempt(await begin(secondId, actor));
    const originalSecond = await readBooth(second);
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    const injected = db.$extends({ query: { notifications: { async create({ args, query }) {
        await query(args);
        throw new Error('fixture failure after Vendor fulfillment writes');
    } } } });
    expect((await createPaymentEventsService({ prisma: injected, config }).sweep()).failed).toBe(1);
    expect((await readApp(id)).status).toBe('PENDING_PAYMENT');
    expect((await readBooth(first)).status).toBe('PAYMENT_HOLD');
    expect(await readBooth(second)).toEqual(originalSecond);
    const work = await db.sandbox_payment_events.findFirstOrThrow({ where: { payment_id: payment.id } });
    vi.setSystemTime(work.retry_at);
    await simulator.recordPayment(secondPayment.provider_reference, 'CAPTURED');
    await events.sweep();
    await simulator.recordPayment(secondPayment.provider_reference, 'CAPTURED', { additional: true });
    await events.sweep();
    expect((await readApp(id)).status).toBe('PAID_PENDING_REVIEW');
    expect((await readApp(secondId)).status).toBe('PAID_PENDING_REVIEW');
    expect(await readBooth(first)).toMatchObject({ status: 'RESERVED_PENDING_REVIEW', held_by_application_id: id });
    expect(await readBooth(second)).toMatchObject({ status: 'RESERVED_PENDING_REVIEW', held_by_application_id: secondId });
    expect((await refundFor(secondPayment.id)).reason).toBe('DUPLICATE_CAPTURE');
});

it('recovers one refund operation after a provisional provider write rolls back and workers retry together', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED', { additional: true });
    const injected = db.$extends({ query: { sandbox_refund_intents: { async upsert({ args, query }) {
        await query(args);
        throw new Error('fixture failure after provider refund submission');
    } } } });
    expect((await createPaymentEventsService({ prisma: injected, config }).sweep()).failed).toBe(1);
    const refund = await refundFor(payment.id);
    expect(refund.status).toBe('PENDING');
    expect(await db.sandbox_refund_intents.count({ where: { refund_id: refund.id } })).toBe(0);
    const retry = await db.reservation_exceptions.findFirstOrThrow({ where: { resource_type: 'SANDBOX_REFUND', resource_id: refund.id } });
    vi.setSystemTime(new Date(+retry.last_detected_at + 5001));
    await Promise.all([events.sweep(), createPaymentEventsService({ prisma: db, config }).sweep()]);
    expect(await db.sandbox_refund_intents.count({ where: { refund_id: refund.id } })).toBe(1);
    const processing = await refundFor(payment.id);
    expect(processing).toMatchObject({ status: 'PROCESSING', provider_reference: refund.refund_no });
    const completed = await simulator.recordRefund(processing.provider_reference, true);
    await Promise.all([events.receive(...signed(completed)), events.receive(...signed(completed))]);
    await Promise.all([events.sweep(), createPaymentEventsService({ prisma: db, config }).sweep()]);
    expect((await refundFor(payment.id)).status).toBe('COMPLETED');
    expect(await db.notifications.count({ where: { related_refund_id: refund.id, type: 'REFUND' } })).toBe(1);
    expect(await ticketCount(id)).toBe(1);
});

it('quarantines contradictory capture identity and ignores an out-of-order failure after paid fulfillment', async () => {
    const id = await order();
    const payment = await getAttempt(await begin(id));
    const earlyFailure = await simulator.recordPayment(payment.provider_reference, 'PAYMENT_FAILED', { manual: true });
    const capture = await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await events.sweep();
    await events.receive(...signed(earlyFailure));
    const facts = { ...capture.facts, eventId: sandboxReference('evt'), amountSatang: '1235' };
    const conflict = await db.sandbox_payment_events.create({ data: { event_key: facts.eventId, payment_id: payment.id, kind: facts.type, facts } });
    await events.receive(...signed(conflict));
    await events.sweep();
    expect((await db.payments.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe('PAID');
    expect(await db.payment_captures.count({ where: { payment_id: payment.id } })).toBe(1);
    expect(await db.reservation_exceptions.count({ where: { resource_type: 'PAYMENT_EVENT', resource_id: conflict.id, reason: 'CAPTURE_REFERENCE_CONFLICT' } })).toBe(1);
    expect(await db.refunds.count({ where: { payment_id: payment.id } })).toBe(0);
    expect(await ticketCount(id)).toBe(1);
});

it('rolls back tentative Payment and provider creation together and safely retries the original key', async () => {
    const id = await order();
    const key = randomUUID();
    const injected = db.$extends({ query: { sandbox_payment_intents: { async create({ args, query }) {
        await query(args);
        throw new Error('fixture interruption after intent creation');
    } } } });
    const service = createPaymentsService({ prisma: injected, config });
    await expect(service.createPayment({ userId: account.id, role: 'VISITOR', idempotencyKey: key, body: { ticketOrderId: String(id) } }))
        .rejects.toThrow('fixture interruption');
    expect(await db.payments.count({ where: { ticket_order_id: id } })).toBe(0);
    expect(await db.sandbox_payment_intents.count({ where: { payment: { ticket_order_id: id } } })).toBe(0);
    expect(await db.idempotency_keys.count({ where: { user_id: account.id, idempotency_key: key } })).toBe(0);
    const attempt = await begin(id, account, key);
    expect(attempt.status).toBe(201);
    expect(await db.sandbox_payment_intents.count({ where: { payment: { ticket_order_id: id } } })).toBe(1);
});
