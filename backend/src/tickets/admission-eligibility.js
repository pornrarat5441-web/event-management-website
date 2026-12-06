export function hasUnusedAdmission(ticket, order) {
    return ticket.status === 'ACTIVE' && ticket.checked_in_at === null && !ticket.admission_suspended_at
        && order.status === 'CONFIRMED' && !order.sandbox_fulfillment?.refund;
}

function hasAdmissionEventStatus(event) {
    return ['PUBLISHED', 'ONGOING'].includes(event.status);
}

// QR display can begin before the door opens.
export function canUseAdmission(ticket, order, event, now = new Date()) {
    return hasUnusedAdmission(ticket, order) && hasAdmissionEventStatus(event) && now < event.end_at;
}

export function isCheckInOpen(event, now) {
    return hasAdmissionEventStatus(event) && event.start_at <= now && now < event.end_at;
}
