import { AppError } from '../utils/app-error.js';
import { recordReservationException } from '../reservations/reservation-expiration.service.js';
import { lockPaymentParent } from '../payments/payment-parent.js';
import { createEntitlementRefund, findFulfillmentCapture, hasEntitlementConflict } from '../payments/entitlement-refunds.service.js';
import { formatRefundDto } from '../payments/payments.service.js';

export async function refundTicketEntitlement(tx, parent, reason, { cancellation = false } = {}) {
    const order = parent.row;
    if (!['CONFIRMED', 'REFUNDED'].includes(order.status) || !order.confirmed_at) return { outcome: 'INVALID_ORDER_STATE' };
    const tickets = await tx.$queryRaw`
        SELECT t.id, t.status, t.checked_in_at, t.admission_suspended_at, t.owner_user_id, t.event_id
        FROM tickets t JOIN ticket_order_items i ON i.id = t.order_item_id
        WHERE i.order_id = ${order.id} ORDER BY t.id FOR UPDATE OF t
    `;
    const [ticket] = tickets;
    if (tickets.length !== 1 || ticket.owner_user_id !== order.user_id || ticket.event_id !== order.event_id) {
        return { outcome: 'TICKET_ENTITLEMENT_MISMATCH' };
    }
    if (ticket.status === 'USED' || ticket.checked_in_at) return { outcome: 'USED_TICKET_RECONCILIATION' };
    const now = new Date();
    if (order.total_amount.isZero()) {
        if (!cancellation) return { outcome: 'FREE_TICKET_NO_REFUND' };
        if (ticket.status !== 'ACTIVE' || order.paid_at || await tx.payments.findFirst({ where: parent.where, select: { id: true } })) {
            return { outcome: 'TICKET_ENTITLEMENT_MISMATCH' };
        }
        await tx.tickets.update({ where: { id: ticket.id }, data: { status: 'CANCELLED', admission_suspended_at: now } });
        await tx.ticket_orders.update({ where: { id: order.id }, data: { status: 'CANCELLED', cancelled_at: now } });
        return { outcome: 'CANCELLED' };
    }
    const capture = await findFulfillmentCapture(tx, parent);
    if (!capture || await hasEntitlementConflict(tx, parent)) return { outcome: 'TICKET_FINANCIAL_RECONCILIATION' };
    if (capture.refund?.effect === 'REVOKE_TICKET' && capture.refund.status !== 'CANCELLED' && ticket.admission_suspended_at) {
        return { outcome: 'REFUND', refund: formatRefundDto(capture.refund) };
    }
    if (ticket.status !== 'ACTIVE' || order.status !== 'CONFIRMED' || capture.refund || ticket.admission_suspended_at) {
        return { outcome: 'TICKET_FINANCIAL_RECONCILIATION' };
    }
    const refund = await createEntitlementRefund(tx, parent, capture, reason);
    await tx.tickets.update({ where: { id: ticket.id }, data: { admission_suspended_at: now } });
    return { outcome: 'REFUND', refund: formatRefundDto(refund) };
}

export function requestTicketRefund(prisma, orderId, reason) {
    const auditReason = reason?.trim();
    if (!auditReason || auditReason.length > 1000) throw new AppError(422, 'VALIDATION_ERROR', 'A refund reason is required');
    return prisma.$transaction(async tx => {
        const parent = await lockPaymentParent(tx, { ticket_order_id: orderId });
        if (!parent) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
        const result = await refundTicketEntitlement(tx, parent, auditReason);
        if (['USED_TICKET_RECONCILIATION', 'TICKET_FINANCIAL_RECONCILIATION', 'TICKET_ENTITLEMENT_MISMATCH'].includes(result.outcome)) {
            await recordReservationException(tx, 'TICKET_ORDER', orderId, result.outcome);
        }
        return result;
    });
}
