import { AppError } from '../utils/app-error.js';
import { lockOwnedEvent } from '../events/organizer-ownership.js';
import { lockPaymentParent } from '../payments/payment-parent.js';
import { findFulfillmentCapture, hasEntitlementConflict } from '../payments/entitlement-refunds.service.js';
import { canUseAdmission, isCheckInOpen } from './admission-eligibility.js';

const ticketNotFound = () => new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found in this event');
const inactive = () => new AppError(409, 'TICKET_NOT_ACTIVE', 'Ticket is not eligible for admission');
const alreadyUsed = ticket => new AppError(409, 'TICKET_ALREADY_USED', 'Ticket has already been used', [{
    ticketId: String(ticket.id), ticketCode: ticket.ticket_code, checkedInAt: ticket.checked_in_at?.toISOString() ?? null,
}]);

export function checkInTicket(prisma, userId, eventId, token) {
    return prisma.$transaction(async tx => {
        const event = await lockOwnedEvent(tx, BigInt(eventId), userId);
        const candidate = await tx.tickets.findFirst({
            where: { event_id: event.id, qr_token: token },
            select: { id: true, order_item_relation: { select: { order_id: true } } },
        });
        if (!candidate) throw ticketNotFound();
        const parent = await lockPaymentParent(tx, { ticket_order_id: candidate.order_item_relation.order_id });
        if (!parent || parent.row.event_id !== event.id) throw inactive();
        const [locked] = await tx.$queryRaw`
            SELECT id FROM tickets WHERE id = ${candidate.id} AND event_id = ${event.id} FOR UPDATE
        `;
        if (!locked) throw ticketNotFound();
        const ticket = await tx.tickets.findFirst({
            where: { id: candidate.id, event_id: event.id, qr_token: token },
            select: {
                id: true, ticket_code: true, event_id: true, attendee_name: true, owner_user_id: true,
                status: true, checked_in_at: true, admission_suspended_at: true,
                order_item_relation: { select: { order_id: true, quantity: true,
                    ticket_type_relation: { select: { event_id: true } } } },
            },
        });
        if (!ticket) throw ticketNotFound();
        const item = ticket.order_item_relation;
        if (item.order_id !== parent.row.id || ticket.owner_user_id !== parent.payer
            || item.ticket_type_relation.event_id !== event.id || item.quantity !== 1) throw inactive();

        // A same-event token is resolved before returning window/entitlement errors.
        if (!isCheckInOpen(event, new Date())) {
            throw new AppError(409, 'CHECK_IN_NOT_OPEN', 'Check-in is closed for this event');
        }
        if (ticket.status === 'USED' || ticket.checked_in_at) throw alreadyUsed(ticket);
        if (!parent.row.confirmed_at || await hasEntitlementConflict(tx, parent)) throw inactive();
        let capture = null;
        if (parent.row.total_amount.isZero()) {
            if (parent.row.paid_at || await tx.payments.findFirst({ where: parent.where, select: { id: true } })) throw inactive();
        } else {
            capture = await findFulfillmentCapture(tx, parent);
            if (!capture) throw inactive();
        }
        const now = new Date();
        if (!isCheckInOpen(event, now)) throw new AppError(409, 'CHECK_IN_NOT_OPEN', 'Check-in is closed for this event');
        if (!canUseAdmission(ticket, { ...parent.row, sandbox_fulfillment: capture }, event, now)) throw inactive();

        const result = await tx.tickets.updateMany({
            where: { id: ticket.id, event_id: event.id, owner_user_id: parent.payer,
                status: 'ACTIVE', checked_in_at: null, admission_suspended_at: null },
            data: { status: 'USED', checked_in_at: now },
        });
        if (result.count !== 1) throw inactive();
        return { data: {
            ticketId: String(ticket.id), ticketCode: ticket.ticket_code, eventId: String(event.id),
            attendeeName: ticket.attendee_name, status: 'USED', checkedInAt: now.toISOString(),
        } };
    });
}
