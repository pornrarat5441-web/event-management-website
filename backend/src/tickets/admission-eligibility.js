// Check-in must evaluate this predicate again under Event → Order → Ticket locks.
export function canUseAdmission(ticket, order, event, now = new Date()) {
    return ticket.status === 'ACTIVE' && ticket.checked_in_at === null && !ticket.admission_suspended_at
        && order.status === 'CONFIRMED' && !order.sandbox_fulfillment?.refund
        && ['PUBLISHED', 'ONGOING'].includes(event.status) && event.end_at > now;
}
