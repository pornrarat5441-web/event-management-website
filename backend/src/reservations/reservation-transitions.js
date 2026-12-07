import { writeNotification } from '../notifications/notifications.service.js';
import { AppError } from '../utils/app-error.js';
import { lockReservationPayments, lockTicketOrder, lockVendorParent } from './reservation-locks.js';
import { matchingDeadline, paymentEvidence } from './reservation-state.js';

function paymentParentConflict(parent, payer, amount) {
    const otherParent = parent.ticket_order_id === undefined ? 'ticket_order_id' : 'vendor_application_id';
    return [
        ...paymentEvidence.OR,
        { [otherParent]: { not: null } },
        { payer_user_id: { not: payer } },
        ...(amount == null ? [] : [{ amount: { not: amount } }]),
    ];
}

async function hasUnsafePayment(tx, parent, payer, amount) {
    return tx.payments.findFirst({
        where: { ...parent, OR: paymentParentConflict(parent, payer, amount) },
        select: { id: true },
    });
}

function anomaly(reason) {
    return { outcome: 'EXCEPTION', reason };
}

async function blockedPayment(tx, where, reason, cancel = false) {
    if (!cancel && await tx.sandbox_payment_events.findFirst({ where: {
        payment: where, kind: 'CAPTURED', processed_at: null,
    }, select: { id: true } })) return { outcome: 'WAITING_FOR_PAYMENT' };
    return anomaly(reason);
}

function transitionRace() {
    return new AppError(409, 'INVALID_STATE', 'Reservation changed during the operation');
}

async function updatePendingPayments(tx, parent, status, now) {
    await tx.payments.updateMany({
        where: {
            ...parent, status: 'PENDING', paid_at: null,
            ...(parent.ticket_order_id === undefined ? { ticket_order_id: null } : { vendor_application_id: null }),
        },
        data: { status, updated_at: now },
    });
}

export async function finishTicketOrder(tx, order, { cancel = false, at } = {}) {
    if (order.status !== 'PENDING_PAYMENT') return { outcome: 'ALREADY_PROCESSED' };

    const parent = { ticket_order_id: order.id };
    await lockReservationPayments(tx, parent);
    const now = at ?? new Date();
    const due = !order.payment_due_at || order.payment_due_at <= now;
    if (cancel ? due : !due) return { outcome: cancel ? 'DEADLINE_PASSED' : 'NOT_DUE' };

    const issued = await tx.tickets.findFirst({
        where: { order_item_relation: { order_id: order.id } },
        select: { id: true },
    });
    if (issued) return anomaly('ISSUED_TICKET_ON_PENDING_ORDER');
    if (order.paid_at || order.confirmed_at || await hasUnsafePayment(tx, parent, order.user_id, order.total_amount)) {
        return blockedPayment(tx, parent, 'ORDER_PAYMENT_EVIDENCE', cancel);
    }

    const status = cancel ? 'CANCELLED' : 'EXPIRED';
    await updatePendingPayments(tx, parent, status, now);
    const saved = await tx.ticket_orders.updateMany({
        where: {
            id: order.id, user_id: order.user_id, status: 'PENDING_PAYMENT', paid_at: null, confirmed_at: null,
            ...(cancel && { payment_due_at: { gt: now } }),
        },
        data: { status, ...(cancel && { cancelled_at: now }) },
    });
    if (saved.count !== 1) throw transitionRace();
    if (status === 'EXPIRED') await writeNotification(tx, `order:${order.id}:expired`, {
        user_id: order.user_id, type: 'TICKET', related_event_id: order.event_id, related_ticket_order_id: order.id,
        title: 'หมดเวลาชำระค่าตั๋ว', message: 'คำสั่งซื้อหมดเวลาชำระเงินแล้ว',
    });
    return { outcome: status };
}

// Call only after locking Event, Booth, and the intended Application.
export async function finishVendorHold(tx, app, booth, { cancel = false, at } = {}) {
    if (app.status !== 'PENDING_PAYMENT') return { outcome: 'ALREADY_PROCESSED' };

    const parent = { vendor_application_id: app.id };
    await lockReservationPayments(tx, parent);
    const now = at ?? new Date();
    const deadline = matchingDeadline(app, booth);
    if (!deadline) return anomaly('VENDOR_HOLD_MISMATCH');
    if (cancel && deadline <= now) return { outcome: 'DEADLINE_PASSED' };
    if (app.paid_at || app.reviewed_at || app.approved_at || app.rejected_at
        || await hasUnsafePayment(tx, parent, app.vendor_profile_relation.user_id, app.amount_snapshot)) {
        return blockedPayment(tx, parent, 'VENDOR_PAYMENT_EVIDENCE', cancel);
    }
    if (!cancel && deadline > now) return { outcome: 'NOT_DUE' };

    if (app.amount_snapshot === null) {
        const amounts = await tx.payments.groupBy({ by: ['amount'], where: parent });
        if (amounts.length > 1) return anomaly('CONFLICTING_LEGACY_AMOUNT');
    }

    const otherActive = await tx.vendor_applications.findFirst({
        where: {
            booth_id: booth.id, id: { not: app.id },
            OR: [
                { status: { in: ['PAID_PENDING_REVIEW', 'CONFIRMED'] } },
                { status: 'PENDING_PAYMENT', OR: [
                    { reservation_expires_at: { gt: now } },
                    { paid_at: { not: null } },
                    { payments_vendor_application_id_back: { some: paymentEvidence } },
                ] },
                { status: 'REJECTED', payments_vendor_application_id_back: {
                    some: { AND: [paymentEvidence, { refunds_payment_id_back: { none: { status: 'COMPLETED' } } }] },
                } },
            ],
        },
        select: { id: true },
    });
    if (otherActive) return anomaly('CONFLICTING_BOOTH_RESERVATION');

    const released = await tx.booths.updateMany({
        where: {
            id: app.booth_id, event_id: app.event_id, status: 'PAYMENT_HOLD',
            held_by_application_id: app.id, hold_expires_at: deadline,
        },
        data: { status: 'AVAILABLE', held_by_application_id: null, hold_expires_at: null, updated_at: now },
    });
    if (released.count !== 1) throw transitionRace();

    const saved = await tx.vendor_applications.updateMany({
        where: { id: app.id, event_id: app.event_id, booth_id: app.booth_id, status: 'PENDING_PAYMENT', paid_at: null },
        data: {
            status: cancel ? 'CANCELLED' : 'PAYMENT_EXPIRED',
            updated_at: now, ...(cancel && { cancelled_at: now }),
        },
    });
    if (saved.count !== 1) throw transitionRace();
    const status = cancel ? 'CANCELLED' : 'EXPIRED';
    await updatePendingPayments(tx, parent, status, now);
    if (status === 'EXPIRED') await writeNotification(tx, `application:${app.id}:expired`, {
        user_id: app.vendor_profile_relation.user_id, type: 'VENDOR_APPLICATION',
        related_event_id: app.event_id, related_vendor_application_id: app.id,
        title: 'หมดเวลาชำระค่าบูธ', message: 'ระบบปล่อยบูธที่ถือไว้สำหรับใบสมัครนี้แล้ว',
    });
    return { outcome: status };
}

export async function expirePaymentAttempt(tx, paymentId) {
    const candidate = await tx.payments.findUnique({
        where: { id: paymentId }, select: { ticket_order_id: true, vendor_application_id: true },
    });
    if (!candidate) return { outcome: 'STALE_CANDIDATE' };
    const { ticket_order_id, vendor_application_id } = candidate;
    if (Boolean(ticket_order_id) === Boolean(vendor_application_id)) return anomaly('INVALID_PAYMENT_PARENT');

    const order = ticket_order_id ? await lockTicketOrder(tx, ticket_order_id) : null;
    const vendor = vendor_application_id ? await lockVendorParent(tx, vendor_application_id) : null;
    if (!order && (!vendor || !vendor.booth)) return anomaly('INVALID_PAYMENT_PARENT');

    const parent = ticket_order_id ? { ticket_order_id } : { vendor_application_id };
    await lockReservationPayments(tx, parent);
    const now = new Date();
    const payment = await tx.payments.findUnique({ where: { id: paymentId } });
    if (!payment || payment.ticket_order_id !== ticket_order_id || payment.vendor_application_id !== vendor_application_id) {
        return { outcome: 'STALE_CANDIDATE' };
    }
    if (payment.status !== 'PENDING') return { outcome: 'ALREADY_PROCESSED' };
    if (!payment.qr_expires_at || payment.qr_expires_at > now) return { outcome: 'NOT_DUE' };

    const payer = order?.user_id ?? vendor.app.vendor_profile_relation.user_id;
    const amount = order?.total_amount ?? vendor?.app.amount_snapshot;
    const suspicious = await tx.payments.findFirst({
        where: { id: paymentId, OR: paymentParentConflict(parent, payer, amount) },
        select: { id: true },
    });
    if (suspicious) return blockedPayment(tx, { id: paymentId }, 'PAYMENT_ATTEMPT_EVIDENCE');

    if (payment.sandbox) {
        await tx.sandbox_payment_intents.updateMany({
            where: { payment_id: payment.id, status: 'PENDING', expires_at: { lte: now } },
            data: { status: 'EXPIRED' },
        });
    }
    const updated = await tx.payments.updateMany({
        where: { id: paymentId, ...parent, status: 'PENDING', paid_at: null, qr_expires_at: { lte: now } },
        data: { status: 'EXPIRED', updated_at: now },
    });
    return { outcome: updated.count === 1 ? 'EXPIRED' : 'STALE_CANDIDATE' };
}
