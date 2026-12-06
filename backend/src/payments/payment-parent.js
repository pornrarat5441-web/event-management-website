import { lockReservationPayments, lockTicketOrder, lockVendorParent } from '../reservations/reservation-locks.js';
import { matchingDeadline, pendingTicketCapacity } from '../reservations/reservation-state.js';

export function satang(amount) {
    if (!amount?.isFinite() || !amount.gt(0) || amount.decimalPlaces() > 2 || amount.gt('9999999999.99')) return null;
    return BigInt(amount.times(100).toFixed(0));
}

export function decimalFromSatang(value) {
    const formatted = value.toString().padStart(3, '0');
    return `${formatted.slice(0, -2)}.${formatted.slice(-2)}`;
}

export function matchesCaptureEvidence(capture, facts, payment) {
    return facts?.type === 'CAPTURED' && facts.captureReference === capture.reference
        && facts.paymentReference === payment.provider_reference && facts.amountSatang === String(capture.amount_satang)
        && facts.currency === capture.currency && facts.occurredAt === capture.occurred_at.toISOString();
}

export async function lockPaymentParent(tx, parent, owner) {
    const ticket = parent.ticket_order_id != null;
    if (ticket === (parent.vendor_application_id != null)) return null;
    const id = ticket ? parent.ticket_order_id : parent.vendor_application_id;
    const where = ticket ? { ticket_order_id: id } : { vendor_application_id: id };
    const state = ticket ? await lockTicketOrder(tx, id, owner) : await lockVendorParent(tx, id, owner);
    if (!state) return null;
    await lockReservationPayments(tx, where);
    const row = ticket ? state : state.app;
    return {
        ticket, row, where, booth: ticket ? null : state.booth,
        payer: ticket ? row.user_id : row.vendor_profile_relation.user_id,
        amount: satang(ticket ? row.total_amount : row.amount_snapshot),
        deadline: ticket ? row.payment_due_at : row.reservation_expires_at,
        holdDeadline: ticket ? row.payment_due_at : matchingDeadline(row, state.booth),
    };
}

export async function checkParentEntitlement(tx, parent, now) {
    const { ticket, row, deadline, holdDeadline, amount } = parent;
    if (!deadline || deadline <= now) return 'RESERVATION_EXPIRED';
    if (row.status !== 'PENDING_PAYMENT') return 'INVALID_STATE';
    if (row.paid_at || row.confirmed_at || row.reviewed_at || row.approved_at || row.rejected_at) return 'PARENT_EVIDENCE_CONFLICT';
    if (!amount) return 'INVALID_AMOUNT';
    const event = await tx.events.findUnique({ where: { id: row.event_id }, select: { status: true, start_at: true, max_attendees: true } });
    if (!event || event.start_at <= now || (event.status !== 'PUBLISHED' && (ticket || event.status !== 'VENDOR_OPEN'))) {
        return 'EVENT_UNAVAILABLE';
    }
    if (!ticket) return holdDeadline && +holdDeadline === +deadline ? null : 'INVALID_HOLD';

    const [item, ...extra] = await tx.ticket_order_items.findMany({
        where: { order_id: row.id }, take: 2, include: { ticket_type_relation: true },
    });
    if (!item || extra.length || item.quantity !== 1 || satang(item.unit_price) !== amount
        || satang(item.subtotal) !== amount || satang(row.subtotal) !== amount
        || item.ticket_type_relation.event_id !== row.event_id) return 'INVALID_TICKET_SNAPSHOT';

    const issued = await tx.tickets.findFirst({ where: { owner_user_id: row.user_id, event_id: row.event_id } });
    if (issued) return 'TICKET_ALREADY_ISSUED';
    const counted = { event_id: row.event_id, OR: [{ status: 'CONFIRMED' }, pendingTicketCapacity(now)] };
    const typeCount = await tx.ticket_order_items.aggregate({
        where: { ticket_type_id: item.ticket_type_id, order_relation: counted }, _sum: { quantity: true },
    });
    if (typeCount._sum.quantity > item.ticket_type_relation.quantity_total) return 'TICKET_SOLD_OUT';
    if (event.max_attendees != null) {
        const eventCount = await tx.ticket_order_items.aggregate({ where: { order_relation: counted }, _sum: { quantity: true } });
        if (eventCount._sum.quantity > event.max_attendees) return 'TICKET_SOLD_OUT';
    }
    return null;
}
