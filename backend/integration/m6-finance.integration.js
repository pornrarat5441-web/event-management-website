import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';
import { createVendorApplicationsService } from '../src/vendorApplication/vendor-applications.service.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { requestTicketRefund } from '../src/ticket-orders/ticket-refunds.service.js';
import { createTicketsService } from '../src/tickets/tickets.service.js';
import { canUseAdmission } from '../src/tickets/admission-eligibility.js';
import { cancelEvent, inspectCancellation, sweepEventCancellations } from '../src/finance/event-cancellation.service.js';
import { createSettlement, previewSettlement } from '../src/finance/settlement.service.js';
import { claimPayout } from '../src/finance/payout-recovery.service.js';
import { createOrganizerFinanceService } from '../src/finance/organizer-finance.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

const config = { secret: randomBytes(32), qrLifetimeMs: 60_000, recoveryMs: 100 };
let db, fixtures, owner, event, payments, simulator, events, orders, vendors;

beforeAll(async () => { db = await connectLocalTestDatabase(); });
// These synthetic ledgers are immutable. Each test gets a new event in the disposable runner cluster.
beforeEach(async () => {
    vi.useRealTimers();
    fixtures = createPublicVisitorFixtures(db, 'synthetic-only');
    owner = await fixtures.organizer(await fixtures.user('ORGANIZER'));
    event = await fixtures.event(owner, { published_at: new Date(Date.now() - 60_000) });
    payments = createPaymentsService({ prisma: db, config });
    simulator = createSandboxSimulator(db);
    events = createPaymentEventsService({ prisma: db, config });
    orders = createTicketOrdersService({ prisma: db });
    vendors = createVendorApplicationsService({ prisma: db });
});
afterAll(async () => { vi.useRealTimers(); await db?.$disconnect(); });

async function checkout(user, scope, capture = true) {
    const result = await payments.createPayment({ userId: user.id, role: user.role, body: scope, idempotencyKey: randomUUID() });
    const payment = await db.payments.findUniqueOrThrow({ where: { id: BigInt(result.body.data.id) } });
    if (capture) await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    return payment;
}

async function visitor(price = '12.34', capture = true) {
    const user = await fixtures.user();
    const type = await fixtures.ticketType(event, { price });
    const reserve = () => orders.createTicketOrder({ userId: user.id, idempotencyKey: randomUUID(),
        body: { eventId: String(event.id), ticketTypeId: String(type.id) } });
    const result = await reserve();
    const id = BigInt(result.body.data.id);
    const payment = price === '0.00' ? null : await checkout(user, { ticketOrderId: String(id) }, capture);
    return { id, user, payment, reserve, read: () => db.ticket_orders.findUniqueOrThrow({ where: { id } }),
        ticket: () => db.tickets.findFirstOrThrow({ where: { order_item_relation: { order_id: id } } }) };
}

async function vendor(capture = true, boothCode = 'M6-1') {
    const user = await fixtures.user('VENDOR');
    const profile = await fixtures.vendor(user);
    const category = await fixtures.vendorCategory(boothCode);
    const booth = await fixtures.booth(event, boothCode);
    await db.vendor_profile_categories.create({ data: { vendor_profile_id: profile.id, vendor_category_id: category.id } });
    await db.event_allowed_vendor_categories.create({ data: { event_id: event.id, vendor_category_id: category.id } });
    const reserve = () => vendors.createApplication({ userId: user.id, idempotencyKey: randomUUID(),
        body: { eventId: String(event.id), boothId: String(booth.id) } });
    const result = await reserve();
    const id = BigInt(result.body.data.id);
    const payment = await checkout(user, { vendorApplicationId: String(id) }, capture);
    return { id, booth, payment, reserve, user,
        read: () => db.vendor_applications.findUniqueOrThrow({ where: { id } }),
        inventory: () => db.booths.findUniqueOrThrow({ where: { id: booth.id } }) };
}

function review(app, action, options = {}, service = vendors) {
    return service.reviewApplication({ userId: owner.user_id, applicationId: app.id, action,
        body: action === 'approve' ? {} : { rejectionReason: 'Fixture review reason' }, idempotencyKey: randomUUID(), ...options });
}

function refundOf(payment, effect) {
    return db.refunds.findFirstOrThrow({ where: { payment_id: payment.id, effect } });
}
async function completeRefund(payment, effect) {
    await events.sweep();
    const refund = await refundOf(payment, effect);
    const delivered = await simulator.recordRefund(refund.provider_reference, true);
    await receive(delivered);
    await events.sweep();
    return refundOf(payment, effect);
}
function receive(delivery, facts = delivery.facts) {
    const { body, headers } = signSandboxEvent(config.secret, facts);
    return events.receive(body, headers['X-EventHub-Timestamp'], headers['X-EventHub-Signature']);
}
async function endEvent() {
    await db.events.update({ where: { id: event.id }, data: {
        status: 'COMPLETED', start_at: new Date(Date.now() - 120_000), end_at: new Date(Date.now() - 60_000),
    } });
}

it('enforces Organizer ownership, exact review state, protected idempotency and one committed approval', async () => {
    const app = await vendor();
    await expect(review(app, 'approve')).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await events.sweep();
    const outsider = await fixtures.user('ORGANIZER');
    await expect(review(app, 'approve', { userId: outsider.id })).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
    await expect(review(app, 'approve', { userId: app.user.id })).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
    await db.users.update({ where: { id: owner.user_id }, data: { account_status: 'SUSPENDED' } });
    await expect(review(app, 'approve')).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
    await db.users.update({ where: { id: owner.user_id }, data: { account_status: 'ACTIVE' } });
    const idempotencyKey = randomUUID();
    const approval = await Promise.allSettled([review(app, 'approve', { idempotencyKey }), review(app, 'approve', { idempotencyKey })]);
    const committed = approval.filter(row => row.status === 'fulfilled' && !row.value.replayed);
    expect(committed).toHaveLength(1);
    const concurrent = approval.find(row => row !== committed[0]);
    if (concurrent.status === 'rejected') expect(concurrent.reason.code).toBe('REQUEST_IN_PROGRESS');
    else expect(concurrent.value.replayed).toBe(true);
    const replay = await review(app, 'approve', { idempotencyKey });
    expect(replay.replayed).toBe(true);
    expect(replay.body).toEqual(committed[0].value.body);
    await expect(review(app, 'approve')).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(await app.read()).toMatchObject({ status: 'CONFIRMED', reviewed_by_user_id: owner.user_id, approved_at: expect.any(Date) });
    expect(await app.inventory()).toMatchObject({ status: 'RESERVED', held_by_application_id: app.id });
    expect(await db.notifications.count({ where: { deduplication_key: `application:${app.id}:review` } })).toBe(1);
    expect(await db.idempotency_keys.count({ where: { idempotency_key: idempotencyKey } })).toBe(1);
});

it('rejects at the event boundary after an actual PostgreSQL lock wait', async () => {
    const app = await vendor();
    await events.sweep();
    const locked = Promise.withResolvers();
    const release = Promise.withResolvers();
    const barrier = db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`;
        locked.resolve();
        await release.promise;
        await tx.events.update({ where: { id: event.id }, data: { start_at: new Date() } });
    }, { timeout: 10_000 });
    await Promise.race([locked.promise, barrier]);
    const pending = review(app, 'approve').catch(error => error);
    try {
        let waiters = 0;
        for (let i = 0; i < 100 && !waiters; i++) {
            const [row] = await db.$queryRaw`SELECT count(*)::int AS count FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%FOR UPDATE OF e%'`;
            waiters = row.count;
            if (!waiters) await delay(20);
        }
        expect(waiters).toBeGreaterThan(0);
    } finally {
        release.resolve();
        await barrier;
    }
    expect(await pending).toMatchObject({ code: 'EVENT_NOT_REVIEWABLE' });
    expect((await app.read()).status).toBe('PAID_PENDING_REVIEW');
});

it('resolves concurrent approve/reject and rolls back any rejection with a failing notification', async () => {
    const app = await vendor();
    await events.sweep();
    const broken = db.$extends({ query: { notifications: { async upsert({ args, query }) {
        const result = await query(args);
        if (args.where.deduplication_key === `application:${app.id}:review`) throw new Error('injected rollback after writes');
        return result;
    } } } });
    await expect(review(app, 'reject', {}, createVendorApplicationsService({ prisma: broken }))).rejects.toThrow('injected rollback');
    expect((await app.read()).status).toBe('PAID_PENDING_REVIEW');
    expect((await app.inventory()).status).toBe('RESERVED_PENDING_REVIEW');
    expect(await db.refunds.count({ where: { payment_id: app.payment.id } })).toBe(0);
    const results = await Promise.allSettled([review(app, 'approve'), review(app, 'reject')]);
    expect(results.filter(row => row.status === 'fulfilled')).toHaveLength(1);
    expect(results.find(row => row.status === 'rejected').reason.code).toBe('INVALID_STATE');
    const saved = await app.read();
    expect(await db.refunds.count({ where: { payment_id: app.payment.id } })).toBe(saved.status === 'REJECTED' ? 1 : 0);
    expect((await app.inventory()).status).toBe(saved.status === 'REJECTED' ? 'REFUND_HOLD' : 'RESERVED');
});

it('protects the matching booth through definitive failure, trusted completion rollback and replay', async () => {
    const app = await vendor();
    await simulator.recordPayment(app.payment.provider_reference, 'CAPTURED', { additional: true });
    await events.sweep();
    const excess = await completeRefund(app.payment, 'NONE');
    const key = randomUUID();
    const result = await review(app, 'reject', { idempotencyKey: key });
    expect(result).toMatchObject({ status: 202, body: { data: { refund: { status: 'PENDING', effect: 'RELEASE_BOOTH', amount: 100 } } } });
    await expect(review(app, 'reject', { idempotencyKey: key, body: { rejectionReason: 'Different reason' } }))
        .rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    expect((await review(app, 'reject', { idempotencyKey: key })).replayed).toBe(true);
    expect((await app.inventory()).status).toBe('REFUND_HOLD');
    await events.sweep();
    const refund = await refundOf(app.payment, 'RELEASE_BOOTH');
    expect(refund.capture_id).not.toBe(excess.capture_id);
    await simulator.recordRefund(refund.provider_reference, false);
    await events.sweep();
    expect((await refundOf(app.payment, 'RELEASE_BOOTH')).status).toBe('FAILED');
    expect((await app.inventory()).held_by_application_id).toBe(app.id);
    await expect(app.reserve()).rejects.toMatchObject({ code: 'BOOTH_UNAVAILABLE' });

    const delivery = await simulator.recordRefund(refund.provider_reference, true, { manual: true });
    await receive(delivery);
    const broken = db.$extends({ query: { booths: { async updateMany({ args, query }) {
        await query(args);
        throw new Error('injected effect rollback');
    } } } });
    await expect(createPaymentEventsService({ prisma: broken, config }).process(delivery.id)).rejects.toThrow('injected effect rollback');
    expect((await refundOf(app.payment, 'RELEASE_BOOTH')).status).toBe('FAILED');
    expect((await app.inventory()).status).toBe('REFUND_HOLD');
    await Promise.all([events.process(delivery.id), createPaymentEventsService({ prisma: db, config }).process(delivery.id)]);
    expect(await refundOf(app.payment, 'RELEASE_BOOTH')).toMatchObject({ id: refund.id, status: 'COMPLETED', effect_applied_at: expect.any(Date) });
    expect(await app.inventory()).toMatchObject({ status: 'AVAILABLE', held_by_application_id: null });
    const newId = BigInt((await app.reserve()).body.data.id);
    await receive(delivery);
    await events.process(delivery.id);
    expect(newId).not.toBe(app.id);
    expect((await app.inventory()).held_by_application_id).toBe(newId);
    expect(await db.sandbox_refund_intents.count({ where: { refund_id: refund.id } })).toBe(1);
});

it('suspends admission with one full refund and retains issued ticket history and C10', async () => {
    const order = await visitor();
    await events.sweep();
    const ticket = await order.ticket();
    const reads = createTicketsService({ prisma: db });
    expect((await reads.getMyTicket({ userId: order.user.id, ticketId: ticket.id })).data.qrToken).toBe(ticket.qr_token);
    const results = await Promise.all([requestTicketRefund(db, order.id, 'fixture'), requestTicketRefund(db, order.id, 'fixture')]);
    expect(results[0].refund.id).toBe(results[1].refund.id);
    expect((await reads.getMyTicket({ userId: order.user.id, ticketId: ticket.id })).data).toMatchObject({
        qrToken: null, admissionSuspended: true, status: 'ACTIVE', refundStatus: 'PENDING',
    });
    expect(canUseAdmission(await order.ticket(), await order.read(), event)).toBe(false);
    await events.sweep();
    const refund = await refundOf(order.payment, 'REVOKE_TICKET');
    await simulator.recordRefund(refund.provider_reference, false);
    await events.sweep();
    expect((await reads.getMyTicket({ userId: order.user.id, ticketId: ticket.id })).data).toMatchObject({ qrToken: null, refundStatus: 'FAILED' });
    await completeRefund(order.payment, 'REVOKE_TICKET');
    expect(await order.ticket()).toMatchObject({ id: ticket.id, status: 'REFUNDED', qr_token: ticket.qr_token });
    expect((await order.read()).status).toBe('REFUNDED');
    await expect(order.reserve()).rejects.toMatchObject({ code: 'TICKET_ALREADY_BOOKED' });
});

it('recovers cancelled event resources without reversing used history or issuing a late entitlement', async () => {
    const paid = await visitor();
    const free = await visitor('0.00');
    const unpaid = await visitor('20.00', false);
    const used = await visitor('25.00');
    const pendingVendor = await vendor(true, 'paid');
    const confirmedVendor = await vendor(true, 'confirmed');
    const unpaidVendor = await vendor(false, 'unpaid');
    await events.sweep();
    await review(confirmedVendor, 'approve');
    const usedTicket = await used.ticket();
    await db.tickets.update({ where: { id: usedTicket.id }, data: { status: 'USED', checked_in_at: new Date() } });
    expect((await requestTicketRefund(db, used.id, 'fixture')).outcome).toBe('USED_TICKET_RECONCILIATION');
    expect((await requestTicketRefund(db, free.id, 'fixture')).outcome).toBe('FREE_TICKET_NO_REFUND');
    const [first, replay] = await Promise.all([cancelEvent(db, event.id, 'fixture'), cancelEvent(db, event.id, 'fixture')]);
    expect(first.operation_key).toBe(replay.operation_key);
    const closed = await db.events.findUniqueOrThrow({ where: { id: event.id } });
    expect(closed).toMatchObject({ status: 'CANCELLED', published_at: event.published_at });
    const paidTicket = await paid.ticket();
    expect((await createTicketsService({ prisma: db }).getMyTicket({ userId: paid.user.id, ticketId: paidTicket.id })).data.qrToken).toBeNull();
    await expect(review(pendingVendor, 'approve')).rejects.toMatchObject({ code: 'EVENT_NOT_REVIEWABLE' });
    await expect(unpaid.reserve()).rejects.toMatchObject({ code: 'TICKET_SALES_NOT_OPEN' });
    await Promise.all([sweepEventCancellations(db), sweepEventCancellations(db)]);
    expect((await unpaid.read()).status).toBe('CANCELLED');
    expect((await free.ticket()).status).toBe('CANCELLED');
    expect((await used.ticket()).checked_in_at).not.toBeNull();
    expect((await unpaidVendor.inventory()).status).toBe('AVAILABLE');
    expect((await pendingVendor.inventory()).status).toBe('REFUND_HOLD');
    expect((await confirmedVendor.read()).status).toBe('CANCELLED');
    expect(await inspectCancellation(db, event.id)).toMatchObject({ complete: false, outstandingRefunds: 3, exceptions: 1 });
    await simulator.recordPayment(unpaid.payment.provider_reference, 'CAPTURED');
    await events.sweep();
    expect(await refundOf(unpaid.payment, 'NONE')).toMatchObject({ reason: 'EVENT_CANCELLED' });
    expect((await unpaid.read()).status).toBe('CANCELLED');
    expect(await db.tickets.count({ where: { order_item_relation: { order_id: unpaid.id } } })).toBe(0);
});

it('settles exact mixed-event receipts including duplicate same-Payment compensation and preserves a later refund adjustment', async () => {
    const order = await visitor();
    const app = await vendor();
    await simulator.recordPayment(order.payment.provider_reference, 'CAPTURED', { additional: true });
    await events.sweep();
    await review(app, 'approve');
    await completeRefund(order.payment, 'NONE');
    expect((await previewSettlement(db, event.id)).blockers).toContain('EVENT_NOT_COMPLETED');
    await endEvent();
    const preview = await previewSettlement(db, event.id);
    expect(preview).toMatchObject({ verifiedGrossReceipts: 124.68, completedRefunds: 12.34,
        proposedGross: 124.68, proposedRefunds: 12.34, proposedNet: 112.34, blockers: [] });
    const [first, replay] = await Promise.all([createSettlement(db, event.id), createSettlement(db, event.id)]);
    expect(first.id).toBe(replay.id);
    const id = BigInt(first.id);
    expect(await db.payout_capture_allocations.count({ where: { payout_id: id } })).toBe(3);
    await expect(db.payouts.update({ where: { id }, data: { status: 'PAID' } })).rejects.toThrow();
    await Promise.all([claimPayout(db, id), claimPayout(db, id)]);
    const payout = await db.payouts.findUniqueOrThrow({ where: { id }, include: { sandbox_intent: true } });
    expect(payout.sandbox_intent.amount_satang).toBe(11234n);
    await expect(requestTicketRefund(db, order.id, 'wait')).rejects.toMatchObject({ code: 'SETTLEMENT_CONFLICT' });
    const delivery = await simulator.recordPayout(payout.provider_reference, true, { manual: true });
    const pending = await db.payouts.findUniqueOrThrow({ where: { id } });
    expect(pending.status).toBe('PROCESSING');
    await expect(receive(delivery, { ...delivery.facts, amountSatang: '123' })).rejects.toMatchObject({ code: 'PROVIDER_EVENT_CONFLICT' });
    await receive(delivery);
    await Promise.all([events.process(delivery.id), events.process(delivery.id)]);
    const saved = await db.payouts.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({ status: 'PAID', paid_at: expect.any(Date) });
    expect(await db.notifications.count({ where: { related_payout_id: id, type: 'PAYOUT' } })).toBe(1);
    await expect(db.payouts.update({ where: { id }, data: { net_amount: '1.00' } })).rejects.toThrow();
    const adjustment = await requestTicketRefund(db, order.id, 'authorized later refund');
    expect(await db.financial_adjustments.findUniqueOrThrow({ where: { refund_id: BigInt(adjustment.refund.id) } }))
        .toMatchObject({ payout_id: id, amount_satang: 1234n, resolved_at: null });
    await completeRefund(order.payment, 'REVOKE_TICKET');
    expect(await db.payouts.findUniqueOrThrow({ where: { id } })).toEqual(saved);
    const other = await fixtures.user('ORGANIZER');
    const finance = createOrganizerFinanceService(db);
    await expect(finance.detail(other.id, event.id, id)).rejects.toMatchObject({ code: 'EVENT_NOT_FOUND' });
    const differentEvent = await fixtures.event(owner);
    await expect(finance.detail(owner.user_id, differentEvent.id, id)).rejects.toMatchObject({ code: 'PAYOUT_NOT_FOUND' });
    const listed = await finance.list(owner.user_id, event.id, 'payments', { page: 1, pageSize: 1, status: 'PAID' });
    expect(listed.meta.totalItems).toBe(2);
    expect(listed.data[0].qrPayload).toBeNull();
    expect(listed.summary.verifiedGrossReceipts).toBe(124.68);
});

it('invalidates a prepared payout before a new refund and records the eventual zero-net accounting without a transfer', async () => {
    const order = await visitor();
    await events.sweep();
    await endEvent();
    const old = await createSettlement(db, event.id);
    await requestTicketRefund(db, order.id, 'fixture');
    expect(await claimPayout(db, BigInt(old.id))).toMatchObject({ outcome: 'INVALIDATED' });
    expect(await db.sandbox_payout_intents.count({ where: { payout_id: BigInt(old.id) } })).toBe(0);
    await expect(createSettlement(db, event.id)).rejects.toMatchObject({ code: 'SETTLEMENT_BLOCKED' });
    await completeRefund(order.payment, 'REVOKE_TICKET');
    const zero = await createSettlement(db, event.id);
    expect(zero).toMatchObject({ outcome: 'NO_TRANSFER', grossAmount: 12.34, refundAmount: 12.34, netAmount: 0, paidAt: null });
    expect((await createSettlement(db, event.id)).id).toBe(zero.id);
    await events.sweep();
    expect(await db.sandbox_payout_intents.count({ where: { payout_id: BigInt(zero.id) } })).toBe(0);
});

it('recovers durable payout preparation, definitive failure, original-reference retry and lost confirmation effects', async () => {
    await visitor();
    await events.sweep();
    await endEvent();
    const prepared = await createSettlement(db, event.id);
    const id = BigInt(prepared.id);
    await Promise.all([events.sweep(), createPaymentEventsService({ prisma: db, config }).sweep()]);
    const payout = await db.payouts.findUniqueOrThrow({ where: { id } });
    expect(payout.status).toBe('PROCESSING');
    await simulator.recordPayout(payout.provider_reference, false);
    await events.sweep();
    expect((await db.payouts.findUniqueOrThrow({ where: { id } })).status).toBe('FAILED');
    await claimPayout(db, id, { retry: true });
    const delivery = await simulator.recordPayout(payout.provider_reference, true, { manual: true });
    expect(delivery.facts.attempt).toBe(2);
    await receive(delivery);
    const broken = db.$extends({ query: { notifications: { async upsert({ args, query }) {
        await query(args);
        throw new Error('injected payout rollback');
    } } } });
    await expect(createPaymentEventsService({ prisma: broken, config }).process(delivery.id)).rejects.toThrow('injected payout rollback');
    expect((await db.payouts.findUniqueOrThrow({ where: { id } })).status).toBe('PROCESSING');
    expect((await db.sandbox_payout_intents.findUniqueOrThrow({ where: { payout_id: id } })).status).toBe('PAID');
    await Promise.all([createPaymentEventsService({ prisma: db, config }).sweep(), claimPayout(db, id, { retry: true })]);
    expect((await db.payouts.findUniqueOrThrow({ where: { id } })).status).toBe('PAID');
    expect(await db.sandbox_payout_intents.count({ where: { payout_id: id } })).toBe(1);
    expect((await simulator.recordPayout(payout.provider_reference, true)).id).toBe(delivery.id);
});

it('retains a newer booth if trusted completion finds a stale assignment', async () => {
    const app = await vendor();
    await events.sweep();
    await review(app, 'reject');
    await events.sweep();
    const refund = await refundOf(app.payment, 'RELEASE_BOOTH');
    // Synthetic stale-effect history from a separate writer.
    const newerProfile = await fixtures.vendor(await fixtures.user('VENDOR'));
    const newer = await fixtures.vendorApplication(event, newerProfile, app.booth);
    await db.booths.update({ where: { id: app.booth.id }, data: {
        status: 'PAYMENT_HOLD', held_by_application_id: newer.id, hold_expires_at: newer.reservation_expires_at,
    } });
    const saved = await app.inventory();
    await completeRefund(app.payment, 'RELEASE_BOOTH');
    expect(await app.inventory()).toEqual(saved);
    expect(await refundOf(app.payment, 'RELEASE_BOOTH')).toMatchObject({ id: refund.id, status: 'COMPLETED', effect_applied_at: null });
    expect(await db.reservation_exceptions.count({ where: {
        resource_type: 'SANDBOX_REFUND', resource_id: refund.id, reason: 'REFUND_EFFECT_STALE', resolved_at: null,
    } })).toBe(1);
});

it('rejects allocation before end or with unresolved Vendor review and unprocessed capture evidence', async () => {
    const app = await vendor();
    await events.sweep();
    const order = await visitor('20.00', false);
    await simulator.recordPayment(order.payment.provider_reference, 'CAPTURED', { manual: true });
    await db.events.update({ where: { id: event.id }, data: { status: 'COMPLETED' } });
    expect((await previewSettlement(db, event.id)).blockers).toEqual(expect.arrayContaining([
        'EVENT_NOT_ENDED', 'UNRESOLVED_VENDOR_REVIEW', 'UNPROCESSED_PROVIDER_EVENT',
    ]));
    await expect(createSettlement(db, event.id)).rejects.toMatchObject({ code: 'SETTLEMENT_BLOCKED' });
    expect((await app.read()).status).toBe('PAID_PENDING_REVIEW');
    expect(await db.payouts.count({ where: { event_id: event.id } })).toBe(0);
});

it('blocks settlement for a failed legitimate refund and separates unsupported currency from THB totals', async () => {
    const order = await visitor();
    const other = await visitor('34.00', false);
    await simulator.recordPayment(other.payment.provider_reference, 'CAPTURED', { currency: 'USD' });
    await events.sweep();
    await requestTicketRefund(db, order.id, 'fixture');
    await events.sweep();
    const refund = await refundOf(order.payment, 'REVOKE_TICKET');
    await simulator.recordRefund(refund.provider_reference, false);
    await events.sweep();
    await endEvent();
    expect(await previewSettlement(db, event.id)).toMatchObject({
        verifiedGrossReceipts: 12.34, outstandingRefundObligations: 12.34,
        blockers: expect.arrayContaining(['UNRESOLVED_REFUND', 'UNSUPPORTED_CAPTURE_CURRENCY', 'FINANCIAL_RECONCILIATION']),
    });
    await expect(createSettlement(db, event.id)).rejects.toMatchObject({ code: 'SETTLEMENT_BLOCKED' });
});

async function waitForFinancialLock(table = 'events') {
    for (let i = 0; i < 120; i++) {
        const [row] = await db.$queryRaw`SELECT count(*)::int AS count FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE ${`%FROM ${table}%`} AND query LIKE '%FOR %'`;
        if (row.count) return;
        await delay(20);
    }
    throw new Error(`Expected independent PostgreSQL lock wait on ${table}`);
}

it('serializes payout claim versus a new ticket refund at a demonstrated PostgreSQL lock wait', async () => {
    const order = await visitor();
    await events.sweep();
    await endEvent();
    const prepared = await createSettlement(db, event.id);
    const id = BigInt(prepared.id);
    const written = Promise.withResolvers();
    const release = Promise.withResolvers();
    const claimant = db.$extends({ query: { sandbox_payout_intents: { async create({ args, query }) {
        const intent = await query(args);
        written.resolve();
        await release.promise;
        return intent;
    } } } });
    const claim = claimPayout(claimant, id);
    let conflicting;
    try {
        await Promise.race([written.promise, claim]);
        conflicting = requestTicketRefund(db, order.id, 'concurrent fixture').catch(error => error);
        await waitForFinancialLock();
    } finally {
        release.resolve();
        await claim;
    }
    expect(await conflicting).toMatchObject({ code: 'SETTLEMENT_CONFLICT' });
    expect(await db.sandbox_payout_intents.count({ where: { payout_id: id } })).toBe(1);
    expect(await db.refunds.count({ where: { payment_id: order.payment.id } })).toBe(0);
    expect((await order.ticket()).admission_suspended_at).toBeNull();
});

it('cancellation wins an observed Event lock race with trusted capture and leaves only a compensation', async () => {
    const order = await visitor('99.88', false);
    const delivery = await simulator.recordPayment(order.payment.provider_reference, 'CAPTURED', { manual: true });
    await receive(delivery);
    const changed = Promise.withResolvers();
    const release = Promise.withResolvers();
    const cancelling = db.$extends({ query: { events: { async update({ args, query }) {
        const row = await query(args);
        changed.resolve();
        await release.promise;
        return row;
    } } } });
    const cancellation = cancelEvent(cancelling, event.id, 'concurrent fixture');
    let processing;
    try {
        await Promise.race([changed.promise, cancellation]);
        processing = events.process(delivery.id);
        await waitForFinancialLock();
    } finally {
        release.resolve();
        await cancellation;
        await processing;
    }
    await events.sweep();
    expect(await db.tickets.count({ where: { order_item_relation: { order_id: order.id } } })).toBe(0);
    expect(await refundOf(order.payment, 'NONE')).toMatchObject({ reason: 'EVENT_CANCELLED' });
    expect((await order.read()).status).toBe('CANCELLED');
});

it('records a durable zero-net outcome once for an eligible event with no captures', async () => {
    await endEvent();
    const [one, two] = await Promise.all([createSettlement(db, event.id), createSettlement(db, event.id)]);
    expect(one).toMatchObject({ outcome: 'NO_TRANSFER', netAmount: 0, paidAt: null });
    expect(one.id).toBe(two.id);
    expect(await db.payout_capture_allocations.count({ where: { payout_id: BigInt(one.id) } })).toBe(0);
    expect(await db.sandbox_payout_intents.count({ where: { payout_id: BigInt(one.id) } })).toBe(0);
});

it('coordinates completed-event cancellation with prepared and already claimed settlements', async () => {
    const paid = await visitor();
    await events.sweep();
    await endEvent();
    const prepared = await createSettlement(db, event.id);
    await cancelEvent(db, event.id, 'cancel before provider claim');
    expect(await claimPayout(db, BigInt(prepared.id))).toMatchObject({ outcome: 'INVALIDATED' });
    await expect(createSettlement(db, event.id)).rejects.toMatchObject({ code: 'SETTLEMENT_BLOCKED' });
    await sweepEventCancellations(db);
    expect(await refundOf(paid.payment, 'REVOKE_TICKET')).toMatchObject({ status: 'PENDING' });

    event = await fixtures.event(owner);
    await visitor();
    await events.sweep();
    await endEvent();
    const next = await createSettlement(db, event.id);
    await claimPayout(db, BigInt(next.id));
    await expect(cancelEvent(db, event.id, 'cancel after claim')).rejects.toMatchObject({ code: 'SETTLEMENT_CONFLICT' });
    expect(await db.event_cancellations.count({ where: { event_id: event.id } })).toBe(0);
});

it('serializes matching refund completion with booth rebooking on an independent booth row lock', async () => {
    const app = await vendor();
    await events.sweep();
    await review(app, 'reject');
    await events.sweep();
    const refund = await refundOf(app.payment, 'RELEASE_BOOTH');
    const delivery = await simulator.recordRefund(refund.provider_reference, true, { manual: true });
    await receive(delivery);
    const changed = Promise.withResolvers();
    const release = Promise.withResolvers();
    const finishing = db.$extends({ query: { booths: { async updateMany({ args, query }) {
        const result = await query(args);
        changed.resolve();
        await release.promise;
        return result;
    } } } });
    const completion = createPaymentEventsService({ prisma: finishing, config }).process(delivery.id);
    let replacement;
    try {
        await Promise.race([changed.promise, completion]);
        replacement = app.reserve();
        await waitForFinancialLock('booths');
    } finally {
        release.resolve();
        await completion;
    }
    const saved = BigInt((await replacement).body.data.id);
    expect(saved).not.toBe(app.id);
    expect(await app.inventory()).toMatchObject({ status: 'PAYMENT_HOLD', held_by_application_id: saved });
    expect(await refundOf(app.payment, 'RELEASE_BOOTH')).toMatchObject({ status: 'COMPLETED', effect_applied_at: expect.any(Date) });
});

it('serializes cancellation and Organizer review and creates only the cancellation obligation', async () => {
    const app = await vendor();
    await events.sweep();
    const changed = Promise.withResolvers();
    const release = Promise.withResolvers();
    const cancelling = db.$extends({ query: { events: { async update({ args, query }) {
        const row = await query(args);
        changed.resolve();
        await release.promise;
        return row;
    } } } });
    const cancellation = cancelEvent(cancelling, event.id, 'concurrent review fixture');
    let reviewing;
    try {
        await Promise.race([changed.promise, cancellation]);
        reviewing = review(app, 'reject').catch(error => error);
        await waitForFinancialLock();
    } finally {
        release.resolve();
        await cancellation;
    }
    expect(await reviewing).toMatchObject({ code: 'EVENT_NOT_REVIEWABLE' });
    await sweepEventCancellations(db);
    expect(await app.read()).toMatchObject({ status: 'CANCELLED', reviewed_by_user_id: null, rejection_reason: null });
    expect(await app.inventory()).toMatchObject({ status: 'REFUND_HOLD', held_by_application_id: app.id });
    expect(await refundOf(app.payment, 'RELEASE_BOOTH')).toMatchObject({ reason: 'EVENT_CANCELLED' });
    expect(await db.refunds.count({ where: { payment_id: app.payment.id } })).toBe(1);
});
