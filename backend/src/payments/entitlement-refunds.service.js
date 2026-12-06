import { protectRefundFromPayout } from '../finance/settlement.service.js';
import { AppError } from '../utils/app-error.js';
import { recordReservationException } from '../reservations/reservation-expiration.service.js';
import { decimalFromSatang, matchesCaptureEvidence, satang } from './payment-parent.js';
import { sandboxReference } from './sandbox-provider.js';

export async function findFulfillmentCapture(db, parent) {
    const link = parent.ticket ? { fulfilled_order_id: parent.row.id } : { fulfilled_vendor_id: parent.row.id };
    const capture = await db.payment_captures.findUnique({
        where: link, include: { refund: true, payment: { include: { sandbox_intent: true } } },
    });
    if (!capture) return null;
    const payment = capture.payment;
    const parentId = parent.ticket ? payment.ticket_order_id : payment.vendor_application_id;
    if (capture.outcome !== 'FULFILLED' || capture.currency !== 'THB' || !parent.amount
        || parent.amount !== capture.amount_satang || capture.amount_satang !== satang(payment.amount)
        || !payment.sandbox || payment.status !== 'PAID' || !payment.paid_at
        || parentId !== parent.row.id || payment.payer_user_id !== parent.payer
        || payment.sandbox_intent?.reference !== payment.provider_reference
        || payment.sandbox_intent?.status !== 'CAPTURED'
        || payment.sandbox_intent.amount_satang !== capture.amount_satang) return null;
    const evidence = await db.sandbox_payment_events.findFirst({ where: {
        payment_id: payment.id, accepted_at: { not: null }, processed_at: { not: null }, kind: 'CAPTURED',
        facts: { path: ['captureReference'], equals: capture.reference },
    }, orderBy: { id: 'asc' }, select: { facts: true } });
    return matchesCaptureEvidence(capture, evidence?.facts, payment) ? capture : null;
}

export async function hasEntitlementConflict(db, parent) {
    const exception = await db.reservation_exceptions.findFirst({ where: {
        resource_type: parent.ticket ? 'TICKET_ORDER' : 'VENDOR_APPLICATION',
        resource_id: parent.row.id, resolved_at: null,
    }, select: { resource_id: true } });
    if (exception) return true;
    const payment = await db.payments.findFirst({ where: {
        ...parent.where, OR: [
            { payer_user_id: { not: parent.payer } },
            { captures: { some: { outcome: { in: ['REVIEW', 'PENDING'] } } } },
            { sandbox_events: { some: { kind: 'CAPTURED', processed_at: null } } },
            { sandbox: false, OR: [
                { status: 'PAID' }, { paid_at: { not: null } }, { provider_reference: { not: null } },
                { refunds_payment_id_back: { some: {} } }, { payout_items_payment_id_back: { isNot: null } },
            ] },
        ],
    }, select: { id: true } });
    if (payment) return true;
    const eventConflict = await db.$queryRaw`
        SELECT 1 FROM sandbox_payment_events e JOIN payments p ON p.id = e.payment_id
        JOIN reservation_exceptions x ON x.resource_type = 'PAYMENT_EVENT' AND x.resource_id = e.id
        WHERE x.resolved_at IS NULL
          AND (p.ticket_order_id = ${parent.ticket ? parent.row.id : null}::bigint
            OR p.vendor_application_id = ${parent.ticket ? null : parent.row.id}::bigint)
        LIMIT 1
    `;
    return eventConflict.length > 0;
}

export function financialNotification(tx, key, data) {
    return tx.notifications.upsert({
        where: { deduplication_key: key }, update: {}, create: { ...data, deduplication_key: key },
    });
}

export async function createEntitlementRefund(tx, parent, capture, reason) {
    const effect = parent.ticket ? 'REVOKE_TICKET' : 'RELEASE_BOOTH';
    if (capture.refund) {
        if (capture.refund.effect !== effect || capture.refund.status === 'CANCELLED') {
            throw new AppError(409, 'INVALID_STATE', 'Existing refund requires reconciliation');
        }
        return capture.refund;
    }
    const paidAllocation = await protectRefundFromPayout(tx, parent.row.event_id, capture.id);
    const refund = await tx.refunds.create({ data: {
        capture_id: capture.id, payment_id: capture.payment_id, amount: decimalFromSatang(capture.amount_satang),
        effect, reason, refund_no: sandboxReference('rf'),
    } });
    if (paidAllocation) {
        await tx.financial_adjustments.create({ data: {
            payout_id: paidAllocation.payout_id, capture_id: capture.id, refund_id: refund.id,
            amount_satang: capture.amount_satang, reason,
        } });
    }
    await financialNotification(tx, `refund:${refund.id}:requested`, {
        user_id: parent.payer, related_event_id: parent.row.event_id, related_payment_id: capture.payment_id,
        related_refund_id: refund.id, type: 'REFUND', title: 'รับคำขอคืนเงิน Sandbox',
        message: 'ระบบกำลังดำเนินการคืนเงินจำลอง',
        ...(parent.ticket ? { related_ticket_order_id: parent.row.id } : { related_vendor_application_id: parent.row.id }),
    });
    return refund;
}

export async function applyRefundEffect(tx, parent, refund, now) {
    if (refund.effect === 'NONE' || refund.effect_applied_at) return;
    const pendingCapture = await tx.sandbox_payment_events.findFirst({ where: {
        payment: parent.where, kind: 'CAPTURED', processed_at: null,
    }, select: { id: true } });
    if (pendingCapture) throw new Error('Retry refund effect after capture classification');
    const capture = await findFulfillmentCapture(tx, parent);
    if (capture?.id !== refund.capture_id || await hasEntitlementConflict(tx, parent)) {
        await recordReservationException(tx, 'SANDBOX_REFUND', refund.id, 'REFUND_EFFECT_EVIDENCE_CONFLICT');
        return;
    }
    let applied = false;
    if (refund.effect === 'RELEASE_BOOTH' && !parent.ticket && refund.capture.fulfilled_vendor_id === parent.row.id
        && ['REJECTED', 'CANCELLED'].includes(parent.row.status)) {
        const release = await tx.booths.updateMany({
            where: { id: parent.row.booth_id, event_id: parent.row.event_id, status: 'REFUND_HOLD',
                held_by_application_id: parent.row.id, hold_expires_at: null },
            data: { status: 'AVAILABLE', held_by_application_id: null, hold_expires_at: null, updated_at: now },
        });
        applied = release.count === 1;
    } else if (refund.effect === 'REVOKE_TICKET' && parent.ticket && refund.capture.fulfilled_order_id === parent.row.id
        && parent.row.status === 'CONFIRMED') {
        const tickets = await tx.tickets.updateMany({
            where: { order_item_relation: { order_id: parent.row.id }, owner_user_id: parent.payer,
                event_id: parent.row.event_id, status: 'ACTIVE', checked_in_at: null, admission_suspended_at: { not: null } },
            data: { status: 'REFUNDED' },
        });
        if (tickets.count > 1) throw new Error('Multiple admission records match the refund');
        if (tickets.count === 1) {
            await tx.ticket_orders.update({ where: { id: parent.row.id }, data: { status: 'REFUNDED' } });
            applied = true;
        }
    }
    if (applied) {
        await tx.refunds.update({ where: { id: refund.id }, data: { effect_applied_at: now } });
    } else {
        const stale = refund.effect === 'RELEASE_BOOTH' && parent.booth?.held_by_application_id != null
            && parent.booth.held_by_application_id !== parent.row.id;
        await recordReservationException(tx, 'SANDBOX_REFUND', refund.id, stale ? 'REFUND_EFFECT_STALE' : 'REFUND_EFFECT_MISMATCH');
    }
}
