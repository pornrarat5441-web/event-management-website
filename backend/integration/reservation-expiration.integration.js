import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createOrganizerEventsService } from '../src/events/organizer-events.service.js';
import { createPublicEventsService } from '../src/events/public-events.service.js';
import { createReservationExpirationService } from '../src/reservations/reservation-expiration.service.js';
import { createReservationWorker } from '../src/reservations/reservation-worker.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createVendorApplicationsService } from '../src/vendorApplication/vendor-applications.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

let prisma, fixtures, owner, vendor, other, visitor, category, vendors, orders, expiration;
const silent = { info() {}, error() {} };
const errors = {
    unavailable: { code: 'BOOTH_UNAVAILABLE' },
    expired: { code: 'RESERVATION_EXPIRED' },
};

beforeAll(async () => { prisma = await connectLocalTestDatabase(); });
beforeEach(async () => {
    fixtures = createPublicVisitorFixtures(prisma, 'm4-fixture-password-hash-not-used');
    owner = await fixtures.organizer(await fixtures.user('ORGANIZER'));
    vendor = await fixtures.vendor(await fixtures.user('VENDOR'));
    other = await fixtures.vendor(await fixtures.user('VENDOR'));
    visitor = await fixtures.user();
    category = await fixtures.vendorCategory('M4');
    await prisma.vendor_profile_categories.createMany({
        data: [vendor, other].map(profile => ({ vendor_profile_id: profile.id, vendor_category_id: category.id })),
    });
    vendors = createVendorApplicationsService({ prisma });
    orders = createTicketOrdersService({ prisma });
    expiration = createReservationExpirationService({ prisma });
});
afterEach(async () => {
    vi.useRealTimers();
    await fixtures.cleanup();
});
afterAll(async () => { await prisma?.$disconnect(); });

async function vendingEvent(values = {}) {
    const event = await fixtures.event(owner, { status: 'VENDOR_OPEN', ...values });
    await prisma.event_allowed_vendor_categories.create({ data: { event_id: event.id, vendor_category_id: category.id } });
    return event;
}

function reserve(event, booth, profile = vendor, key = randomUUID(), message) {
    return vendors.createApplication({
        userId: profile.user_id, idempotencyKey: key,
        body: { eventId: String(event.id), boothId: String(booth.id), ...(message && { applicationMessage: message }) },
    });
}

const applicationId = result => BigInt(result.body.data.id);
const boothState = booth => prisma.booths.findUniqueOrThrow({ where: { id: booth.id } });
const applicationState = id => prisma.vendor_applications.findUniqueOrThrow({ where: { id } });
const orderState = id => prisma.ticket_orders.findUniqueOrThrow({ where: { id } });
const paymentState = id => prisma.payments.findUniqueOrThrow({ where: { id } });
const cancel = (id, profile = vendor, key = randomUUID()) => vendors.cancelApplication({
    userId: profile.user_id, applicationId: String(id), idempotencyKey: key,
});

function attempt(parent, payer, amount, overrides = {}) {
    return prisma.payments.create({
        data: { payment_no: randomUUID(), payer_user_id: payer, amount, ...parent, ...overrides },
    });
}

function order(event, type, account = visitor) {
    return orders.createTicketOrder({
        userId: account.id, idempotencyKey: randomUUID(),
        body: { eventId: String(event.id), ticketTypeId: String(type.id) },
    });
}

async function heldFixture(event, booth, options = {}) {
    const deadline = options.deadline ?? new Date(Date.now() - 5000);
    const app = await fixtures.vendorApplication(event, options.profile ?? vendor, booth, {
        created_at: new Date(+deadline - 600_000), reservation_expires_at: deadline,
        amount_snapshot: options.amount ?? '100.00',
    });
    await prisma.booths.update({
        where: { id: booth.id }, data: { status: 'PAYMENT_HOLD', held_by_application_id: app.id, hold_expires_at: deadline },
    });
    return app;
}

async function lockBarrier(lock, operation) {
    const ready = Promise.withResolvers();
    const release = Promise.withResolvers();
    const blocker = prisma.$transaction(async tx => {
        await lock(tx);
        ready.resolve();
        await release.promise;
    }, { timeout: 12_000 });
    try {
        await Promise.race([ready.promise, blocker]);
        await operation();
    } finally {
        release.resolve();
        await blocker;
    }
}

async function waitForLocks(fragment, number) {
    const cutoff = performance.now() + 4800;
    do {
        const [result] = await prisma.$queryRaw`
            SELECT count(*)::int AS count FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'
              AND query LIKE ${`%${fragment}%`} AND query LIKE '%FOR%'
        `;
        if (result.count >= number) return;
        await delay(25);
    } while (performance.now() < cutoff);
    throw new Error('Expected concurrent PostgreSQL lock waits');
}

it('stores an immutable Decimal snapshot and deadline across DTOs, replay, cancellation and rebooking', async () => {
    const event = await vendingEvent({ status: 'PUBLISHED', booth_booking_end_at: new Date(Date.now() + 120_000) });
    const booth = await fixtures.booth(event);
    await prisma.booth_types.update({ where: { id: booth.booth_type_id }, data: { price: '19.99' } });
    const key = randomUUID();
    const original = await reserve(event, booth, vendor, key);
    const id = applicationId(original);
    expect(original.body.data).toMatchObject({ amount: 19.99, paymentDueAt: event.booth_booking_end_at.toISOString() });
    expect((await applicationState(id)).amount_snapshot.toFixed(2)).toBe('19.99');
    expect(await boothState(booth)).toMatchObject({ status: 'PAYMENT_HOLD', held_by_application_id: id, hold_expires_at: event.booth_booking_end_at });
    await prisma.booth_types.update({ where: { id: booth.booth_type_id }, data: { price: '124.52' } });

    expect((await vendors.listMyApplications(vendor.user_id))[0].booth.price).toBe('19.99');
    expect((await vendors.listMyApplicationsContract({ userId: vendor.user_id, query: { page: 1, pageSize: 10 } })).data[0].amount).toBe(19.99);
    expect((await vendors.getApplicationById({ userId: owner.user_id, role: 'ORGANIZER', applicationId: id })).data.amount).toBe(19.99);
    expect(await reserve(event, booth, vendor, key)).toEqual({ ...original, replayed: true });
    await expect(reserve(event, booth, vendor, key, 'Changed payload')).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    await expect(reserve(event, booth)).rejects.toMatchObject(errors.unavailable);
    await expect(cancel(id, other)).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });

    const payment = await attempt({ vendor_application_id: id }, vendor.user_id, '19.99');
    const cancelKey = randomUUID();
    const cancelled = await cancel(id, vendor, cancelKey);
    expect(cancelled.body.data).toMatchObject({ status: 'CANCELLED', amount: 19.99, reservationExpiresAt: event.booth_booking_end_at.toISOString() });
    expect((await paymentState(payment.id)).status).toBe('CANCELLED');
    expect(await boothState(booth)).toMatchObject({ status: 'AVAILABLE', held_by_application_id: null, hold_expires_at: null });
    const rebooked = await reserve(event, booth);
    expect(rebooked.body.data.amount).toBe(124.52);
    expect(await cancel(id, vendor, cancelKey)).toEqual({ ...cancelled, replayed: true });
    expect((await cancel(id)).body.data.status).toBe('CANCELLED');
    expect((await boothState(booth)).held_by_application_id).toBe(applicationId(rebooked));
    expect((await applicationState(id)).amount_snapshot.toFixed(2)).toBe('19.99');
    expect(await prisma.vendor_applications.count({ where: { booth_id: booth.id } })).toBe(2);
});

it.each(['different Vendors', 'same Vendor'])('permits one concurrent booth holder for %s', async actors => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event, 'M4-1');
    const freeBooth = await fixtures.booth(event, 'M4-2');
    let requests;
    await lockBarrier(
        tx => tx.$queryRaw`SELECT id FROM booths WHERE id = ${booth.id} FOR UPDATE`,
        async () => {
            const key = randomUUID();
            requests = Promise.allSettled([reserve(event, booth, vendor, key), reserve(event, booth, actors === 'same Vendor' ? vendor : other)]);
            await waitForLocks('FROM booths', 2);
            await expect(reserve(event, booth, vendor, key)).rejects.toMatchObject({ code: 'REQUEST_IN_PROGRESS' });
        },
    );
    const results = await requests;
    expect(results.map(row => row.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find(row => row.status === 'rejected').reason).toMatchObject(errors.unavailable);
    const id = applicationId(results.find(row => row.status === 'fulfilled').value);
    const held = await boothState(booth);
    expect(held).toMatchObject({ status: 'PAYMENT_HOLD', held_by_application_id: id });
    const winner = (await applicationState(id)).vendor_profile_id === vendor.id ? vendor : other;
    const secondId = applicationId(await reserve(event, freeBooth, winner));
    expect(await prisma.vendor_applications.count({ where: { vendor_profile_id: winner.id, event_id: event.id } })).toBe(2);
    await cancel(id, winner);
    expect((await boothState(freeBooth)).held_by_application_id).toBe(secondId);
    expect((await applicationState(secondId)).status).toBe('PENDING_PAYMENT');
});

it('rolls back a failed reservation and a failed matching cancellation before replay is recorded', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    let exactlyOneFailure = true;
    const faulty = prisma.$extends({ query: { booths: {
        async updateMany({ args, query }) {
            const result = await query(args);
            if (exactlyOneFailure) {
                exactlyOneFailure = false;
                throw new Error('fixture rollback');
            }
            return result;
        },
    } } });
    const service = createVendorApplicationsService({ prisma: faulty });
    const key = randomUUID();
    await expect(service.createApplication({
        userId: vendor.user_id, idempotencyKey: key, body: { eventId: String(event.id), boothId: String(booth.id) },
    })).rejects.toThrow('fixture rollback');
    expect(await prisma.vendor_applications.count({ where: { booth_id: booth.id } })).toBe(0);
    expect((await boothState(booth)).status).toBe('AVAILABLE');
    expect(await prisma.idempotency_keys.count({ where: { idempotency_key: key } })).toBe(0);

    const id = applicationId(await reserve(event, booth, vendor, key));
    const payment = await attempt({ vendor_application_id: id }, vendor.user_id, '100.00');
    const cancelKey = randomUUID();
    exactlyOneFailure = true;
    await expect(service.cancelApplication({ userId: vendor.user_id, applicationId: id, idempotencyKey: cancelKey }))
        .rejects.toThrow('fixture rollback');
    expect((await paymentState(payment.id)).status).toBe('PENDING');
    expect((await applicationState(id)).status).toBe('PENDING_PAYMENT');
    expect((await boothState(booth)).held_by_application_id).toBe(id);
    expect(await prisma.idempotency_keys.count({ where: { idempotency_key: cancelKey } })).toBe(0);
    expect((await cancel(id, vendor, cancelKey)).body.data.status).toBe('CANCELLED');
});

it('orders cancellation before a competing reservation without clearing the new hold', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const old = applicationId(await reserve(event, booth));
    let stop;
    let newHold;
    await lockBarrier(
        tx => tx.$queryRaw`SELECT id FROM booths WHERE id = ${booth.id} FOR UPDATE`,
        async () => {
            stop = cancel(old);
            await waitForLocks('FROM booths', 1);
            newHold = reserve(event, booth, other);
            await waitForLocks('FROM booths', 2);
        },
    );
    const [cancelled, reserved] = await Promise.all([stop, newHold]);
    expect(cancelled.body.data.status).toBe('CANCELLED');
    expect((await boothState(booth)).held_by_application_id).toBe(applicationId(reserved));
    expect((await applicationState(old)).status).toBe('CANCELLED');
});

it('coordinates reclaim with the worker and ignores stale expiry and cancellation', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const old = await heldFixture(event, booth);
    const payment = await attempt({ vendor_application_id: old.id }, vendor.user_id, '100.00');
    let requests;
    await lockBarrier(
        tx => tx.$queryRaw`SELECT id FROM booths WHERE id = ${booth.id} FOR UPDATE`,
        async () => {
            requests = Promise.allSettled([
                reserve(event, booth, other),
                expiration.processCandidate('VENDOR_APPLICATION', old.id),
                reserve(event, booth, vendor),
            ]);
            await waitForLocks('FROM booths', 3);
        },
    );
    const [first, expired, second] = await requests;
    expect([first.status, second.status].sort()).toEqual(['fulfilled', 'rejected']);
    expect(expired.status).toBe('fulfilled');
    const winner = [first, second].find(row => row.status === 'fulfilled');
    const loser = [first, second].find(row => row.status === 'rejected');
    expect(loser.reason).toMatchObject(errors.unavailable);
    const id = applicationId(winner.value);
    expect((await applicationState(old.id)).status).toBe('PAYMENT_EXPIRED');
    expect((await paymentState(payment.id)).status).toBe('EXPIRED');
    expect((await expiration.processCandidate('VENDOR_APPLICATION', old.id)).outcome).toBe('ALREADY_PROCESSED');
    await expect(cancel(old.id)).rejects.toMatchObject(errors.expired);
    expect(await boothState(booth)).toMatchObject({ held_by_application_id: id, hold_expires_at: (await applicationState(id)).reservation_expires_at });
    expect(await prisma.vendor_applications.count({ where: { booth_id: booth.id } })).toBe(2);
});

it('samples authoritative time after waiting for locks instead of starting a late hold', async () => {
    const now = new Date();
    const cutoff = new Date(+now + 45_000);
    const event = await vendingEvent({ booth_booking_end_at: cutoff });
    const booth = await fixtures.booth(event);
    let pending;
    await lockBarrier(
        tx => tx.$queryRaw`SELECT id FROM booths WHERE id = ${booth.id} FOR UPDATE`,
        async () => {
            pending = Promise.allSettled([reserve(event, booth)]);
            await waitForLocks('FROM booths', 1);
            vi.setSystemTime(cutoff);
        },
    );
    expect((await pending)[0]).toMatchObject({ status: 'rejected', reason: { code: 'BOOKING_NOT_OPEN' } });
    expect((await boothState(booth)).status).toBe('AVAILABLE');
    expect(await prisma.vendor_applications.count({ where: { booth_id: booth.id } })).toBe(0);
});

it('serializes a category replacement against booking and checks the committed mapping', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    let pending;
    await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM vendor_profiles WHERE id = ${vendor.id} FOR UPDATE`;
        pending = Promise.allSettled([reserve(event, booth)]);
        await waitForLocks('FROM vendor_profiles vp', 1);
        await tx.vendor_profile_categories.deleteMany({ where: { vendor_profile_id: vendor.id } });
    });
    expect((await pending)[0]).toMatchObject({ status: 'rejected', reason: { code: 'VENDOR_CATEGORY_NOT_ALLOWED' } });
    expect((await boothState(booth)).status).toBe('AVAILABLE');
});

it('expires ticket orders and pending attempts atomically and preserves free issuance and capacity', async () => {
    const event = await fixtures.event(owner, { max_attendees: 2 });
    const paidType = await fixtures.ticketType(event, { price: '39.50', quantity_total: 1 });
    const freeType = await fixtures.ticketType(event, { quantity_total: 1 });
    const freeUser = await fixtures.user();
    const free = applicationId(await order(event, freeType, freeUser));
    const unpaid = applicationId(await order(event, paidType));
    const payment = await attempt({ ticket_order_id: unpaid }, visitor.id, '39.50');
    const oldDeadline = new Date(Date.now() - 10_000);
    await prisma.ticket_orders.update({ where: { id: unpaid }, data: { payment_due_at: oldDeadline } });
    expect((await orders.getMyTicketOrder({ userId: visitor.id, orderId: unpaid })).data.status).toBe('EXPIRED');
    expect((await orderState(unpaid)).status).toBe('PENDING_PAYMENT');
    expect((await expiration.processCandidate('TICKET_ORDER', unpaid)).outcome).toBe('EXPIRED');
    expect((await expiration.processCandidate('TICKET_ORDER', unpaid)).outcome).toBe('ALREADY_PROCESSED');
    expect(await orderState(unpaid)).toMatchObject({ status: 'EXPIRED', payment_due_at: oldDeadline });
    expect((await paymentState(payment.id)).status).toBe('EXPIRED');
    expect((await orderState(free)).status).toBe('CONFIRMED');
    expect(await prisma.tickets.count({ where: { event_id: event.id } })).toBe(1);
    expect((await prisma.ticket_types.findUniqueOrThrow({ where: { id: paidType.id } })).quantity_total).toBe(1);
    expect((await order(event, paidType)).body.data.status).toBe('PENDING_PAYMENT');
});

it('expires one overdue Payment attempt without changing its live reservation or newer attempt', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const id = applicationId(await reserve(event, booth));
    const old = await attempt({ vendor_application_id: id }, vendor.user_id, '100.00', { qr_expires_at: new Date(Date.now() - 2000) });
    const latest = await attempt({ vendor_application_id: id }, vendor.user_id, '100.00', { qr_expires_at: new Date(Date.now() + 60_000) });
    const before = await boothState(booth);
    expect((await expiration.processCandidate('PAYMENT', old.id)).outcome).toBe('EXPIRED');
    expect((await expiration.processCandidate('PAYMENT', latest.id)).outcome).toBe('NOT_DUE');
    expect((await paymentState(latest.id)).status).toBe('PENDING');
    expect((await applicationState(id)).status).toBe('PENDING_PAYMENT');
    expect(await boothState(booth)).toEqual(before);
});

it('holds paid evidence and conflicting inventory for reconciliation without starving valid rows', async () => {
    const event = await vendingEvent();
    const paidBooth = await fixtures.booth(event, 'P');
    const refundBooth = await fixtures.booth(event, 'R');
    const orphan = await fixtures.booth(event, 'O');
    const validBooth = await fixtures.booth(event, 'V');
    const paid = await heldFixture(event, paidBooth);
    const captured = await attempt({ vendor_application_id: paid.id }, vendor.user_id, '100.00', { status: 'PAID', paid_at: new Date() });
    const safelyUnpaid = await heldFixture(event, validBooth);
    await prisma.booths.update({ where: { id: refundBooth.id }, data: { status: 'REFUND_HOLD' } });
    await prisma.booths.update({ where: { id: orphan.id }, data: { status: 'PAYMENT_HOLD' } });
    const service = createReservationExpirationService({ prisma, batchSize: 1 });
    for (let sweep = 0; sweep < 5; sweep++) await service.sweep();
    expect((await paymentState(captured.id)).status).toBe('PAID');
    expect((await applicationState(paid.id)).status).toBe('PENDING_PAYMENT');
    expect((await boothState(paidBooth)).held_by_application_id).toBe(paid.id);
    expect((await boothState(refundBooth)).status).toBe('REFUND_HOLD');
    expect((await boothState(orphan)).status).toBe('PAYMENT_HOLD');
    expect((await applicationState(safelyUnpaid.id)).status).toBe('PAYMENT_EXPIRED');
    expect((await boothState(validBooth)).status).toBe('AVAILABLE');
    const where = { resource_type: 'VENDOR_APPLICATION', resource_id: paid.id, reason: 'VENDOR_PAYMENT_EVIDENCE' };
    expect(await prisma.reservation_exceptions.count({ where })).toBe(1);
    expect((await service.processCandidate('VENDOR_APPLICATION', paid.id)).outcome).toBe('EXCEPTION');
    expect(await prisma.reservation_exceptions.count({ where })).toBe(1);

    const query = { page: 1, pageSize: 10, bookableForMe: true, q: fixtures.namespace };
    expect((await createPublicEventsService({ prisma }).listEvents(query, { id: vendor.user_id, role: 'VENDOR' })).data[0].availableBoothCount).toBe(1);
});

it('quarantines cross-event and wrong-status holds without changing either application or booth', async () => {
    const event = await vendingEvent();
    const otherEvent = await vendingEvent();
    const booth = await fixtures.booth(event);
    const otherBooth = await fixtures.booth(otherEvent);
    const old = await heldFixture(event, booth);
    const different = await fixtures.vendorApplication(otherEvent, other, otherBooth);
    await prisma.booths.update({ where: { id: booth.id }, data: { held_by_application_id: different.id } });
    await expect(reserve(event, otherBooth)).rejects.toMatchObject({ code: 'BOOTH_NOT_FOUND' });
    await expect(reserve(event, booth)).rejects.toMatchObject(errors.unavailable);
    expect((await expiration.processCandidate('BOOTH', booth.id)).reason).toBe('BOOTH_ASSIGNMENT_MISMATCH');
    expect((await expiration.processCandidate('VENDOR_APPLICATION', old.id)).reason).toBe('VENDOR_HOLD_MISMATCH');
    expect((await boothState(booth)).held_by_application_id).toBe(different.id);
    expect(await boothState(otherBooth)).toEqual(otherBooth);

    await prisma.booths.update({ where: { id: booth.id }, data: { status: 'UNAVAILABLE', held_by_application_id: old.id } });
    expect((await expiration.processCandidate('VENDOR_APPLICATION', old.id)).reason).toBe('VENDOR_HOLD_MISMATCH');
    expect((await boothState(booth)).status).toBe('UNAVAILABLE');
    expect(await applicationState(old.id)).toEqual(old);
    expect(await applicationState(different.id)).toEqual(different);
});

it('keeps filtered application status consistent and hides a mismatched payer attempt', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const id = applicationId(await reserve(event, booth));
    const payment = await attempt({ vendor_application_id: id }, other.user_id, '100.00');
    const list = status => vendors.listMyApplicationsContract({
        userId: vendor.user_id, query: { page: 1, pageSize: 10, eventId: String(event.id), status },
    });
    const [row] = (await list('PENDING_PAYMENT')).data;
    expect(row).toMatchObject({ id: String(id), status: 'PENDING_PAYMENT', canCancel: false, paymentId: null });
    expect((await list('PAYMENT_EXPIRED')).meta.totalItems).toBe(0);
    expect((await vendors.getApplicationById({ userId: vendor.user_id, role: 'VENDOR', applicationId: id })).data).toEqual(row);
    expect((await vendors.listMyApplications(vendor.user_id))[0].payments).toEqual([]);
    await expect(cancel(id)).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect((await paymentState(payment.id)).status).toBe('PENDING');
    expect((await boothState(booth)).held_by_application_id).toBe(id);
});

it('restarts a stopped worker from persisted deadlines and serializes two instances', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const deadline = new Date(Date.now() + 5000);
    const app = await heldFixture(event, booth, { deadline });
    const first = createReservationWorker({ sweep: expiration.sweep, intervalMs: 100, logger: silent });
    const one = first.runOnce();
    expect(first.runOnce()).toBe(one);
    await first.stop();
    expect((await applicationState(app.id)).status).toBe('PENDING_PAYMENT');

    vi.setSystemTime(deadline);
    const makeWorker = () => createReservationWorker({
        sweep: createReservationExpirationService({ prisma }).sweep, intervalMs: 100, logger: silent,
    });
    const left = makeWorker();
    const right = makeWorker();
    left.start();
    right.start();
    await Promise.all([left.stop(), right.stop()]);
    expect((await applicationState(app.id)).status).toBe('PAYMENT_EXPIRED');
    expect(await boothState(booth)).toMatchObject({ status: 'AVAILABLE', held_by_application_id: null });
    expect(await prisma.vendor_applications.count({ where: { booth_id: booth.id } })).toBe(1);
});

it('keeps business conflicts effective after key retention and rechecks ownership before replay', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const key = randomUUID();
    const id = applicationId(await reserve(event, booth, vendor, key));
    await prisma.vendor_applications.update({ where: { id }, data: { vendor_profile_id: other.id } });
    await expect(reserve(event, booth, vendor, key)).rejects.toMatchObject({ code: 'APPLICATION_NOT_FOUND' });
    await prisma.vendor_applications.update({ where: { id }, data: { vendor_profile_id: vendor.id } });
    await prisma.idempotency_keys.updateMany({ where: { idempotency_key: key }, data: { expires_at: new Date(Date.now() - 60_000) } });
    await expect(reserve(event, booth, vendor, key)).rejects.toMatchObject(errors.unavailable);
    expect(await prisma.vendor_applications.count({ where: { booth_id: booth.id } })).toBe(1);
    expect((await boothState(booth)).held_by_application_id).toBe(id);
});

it('expires unsafe-to-use null deadlines only when unpaid and without an issued entitlement', async () => {
    const event = await fixtures.event(owner, { max_attendees: 2 });
    const paid = await fixtures.ticketType(event, { price: '85.00', quantity_total: 2 });
    const free = await fixtures.ticketType(event, { quantity_total: 1 });
    const issuedUser = await fixtures.user();
    const freeId = applicationId(await order(event, free, issuedUser));
    const safelyUnpaid = applicationId(await order(event, paid));
    const item = await prisma.ticket_order_items.findFirstOrThrow({ where: { order_id: freeId } });
    const originalTicket = await prisma.tickets.findFirstOrThrow({ where: { order_item_id: item.id } });
    await prisma.ticket_orders.updateMany({
        where: { id: { in: [freeId, safelyUnpaid] } },
        data: { status: 'PENDING_PAYMENT', payment_due_at: null, confirmed_at: null },
    });
    expect((await expiration.processCandidate('TICKET_ORDER', safelyUnpaid)).outcome).toBe('EXPIRED');
    expect((await expiration.processCandidate('TICKET_ORDER', freeId)).reason).toBe('ISSUED_TICKET_ON_PENDING_ORDER');
    expect((await orderState(freeId)).status).toBe('PENDING_PAYMENT');
    expect(await prisma.tickets.findUniqueOrThrow({ where: { id: originalTicket.id } })).toEqual(originalTicket);
    const next = await fixtures.user();
    expect((await order(event, paid, next)).body.data.status).toBe('PENDING_PAYMENT');
    await expect(order(event, paid, visitor)).rejects.toMatchObject({ code: 'TICKET_SOLD_OUT' });
});

it('defers a failing candidate and processes another record in the same lane on the next sweep', async () => {
    const event = await vendingEvent();
    const first = await fixtures.booth(event, 'FAILED');
    const next = await fixtures.booth(event, 'NEXT');
    const failed = await heldFixture(event, first, { deadline: new Date(Date.now() - 10_000) });
    const valid = await heldFixture(event, next, { deadline: new Date(Date.now() - 5000) });
    const injected = prisma.$extends({ query: { booths: {
        async updateMany({ args, query }) {
            const result = await query(args);
            if (args.where.id === first.id) throw new Error('fixture database failure after release write');
            return result;
        },
    } } });
    const service = createReservationExpirationService({ prisma: injected, batchSize: 1 });
    expect(await service.sweep()).toMatchObject({ failed: 1, expired: 0 });
    expect(await service.sweep()).toMatchObject({ failed: 0, expired: 1 });
    expect((await boothState(first)).held_by_application_id).toBe(failed.id);
    expect((await applicationState(failed.id)).status).toBe('PENDING_PAYMENT');
    expect((await applicationState(valid.id)).status).toBe('PAYMENT_EXPIRED');
    expect((await boothState(next)).status).toBe('AVAILABLE');
});

it('records an unresolved provider reference and leaves the attempt and parent untouched', async () => {
    const event = await fixtures.event(owner);
    const type = await fixtures.ticketType(event, { price: 80, quantity_total: 1 });
    const id = applicationId(await order(event, type));
    const attemptRow = await attempt({ ticket_order_id: id }, visitor.id, '80.00', {
        provider_reference: 'fixture-uncertain-capture', qr_expires_at: new Date(Date.now() - 5000),
    });
    await prisma.ticket_orders.update({ where: { id }, data: { payment_due_at: new Date(Date.now() - 1000) } });
    expect((await expiration.processCandidate('PAYMENT', attemptRow.id)).reason).toBe('PAYMENT_ATTEMPT_EVIDENCE');
    expect((await expiration.processCandidate('TICKET_ORDER', id)).reason).toBe('ORDER_PAYMENT_EVIDENCE');
    expect((await paymentState(attemptRow.id)).status).toBe('PENDING');
    expect((await orderState(id)).status).toBe('PENDING_PAYMENT');
    await expect(order(event, type, await fixtures.user())).rejects.toMatchObject({ code: 'TICKET_SOLD_OUT' });
});

it('coordinates Organizer publication and Vendor reservation on the same Event row', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const organizer = createOrganizerEventsService({ prisma });
    let race;
    await lockBarrier(tx => tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`, async () => {
        race = Promise.allSettled([
            organizer.publish({ userId: owner.user_id, eventId: String(event.id), idempotencyKey: randomUUID() }),
            reserve(event, booth),
        ]);
        await waitForLocks('FROM events', 2);
    });
    const [published, reservation] = await race;
    expect([published.status, reservation.status]).toEqual(['fulfilled', 'fulfilled']);
    expect((await prisma.events.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('PUBLISHED');
    const id = applicationId(reservation.value);
    expect((await boothState(booth)).held_by_application_id).toBe(id);
    expect((await applicationState(id)).status).toBe('PENDING_PAYMENT');
});

it('retries an injected transient database error by rolling back and rerunning the entire transition', async () => {
    const event = await vendingEvent();
    const booth = await fixtures.booth(event);
    const app = await heldFixture(event, booth);
    let releaseWrites = 0;
    const injected = prisma.$extends({ query: { booths: {
        async updateMany({ args, query }) {
            const result = await query(args);
            if (args.where.id === booth.id && ++releaseWrites === 1) {
                throw Object.assign(new Error('fixture retryable transaction failure'), { code: 'P2034' });
            }
            return result;
        },
    } } });
    expect(await createReservationExpirationService({ prisma: injected }).sweep()).toMatchObject({ expired: 1, failed: 0 });
    expect(releaseWrites).toBe(2);
    expect((await applicationState(app.id)).status).toBe('PAYMENT_EXPIRED');
    expect((await boothState(booth)).held_by_application_id).toBeNull();
});
