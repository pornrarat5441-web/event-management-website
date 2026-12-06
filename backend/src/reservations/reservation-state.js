export const RESERVATION_WINDOW_MS = 15 * 60 * 1000;

export function reservationDeadline(now, ...cutoffs) {
    return new Date(Math.min(now.getTime() + RESERVATION_WINDOW_MS, ...cutoffs.filter(Boolean).map(date => date.getTime())));
}

export const paymentEvidence = {
    OR: [
        { sandbox: false, OR: [{ status: 'PAID' }, { paid_at: { not: null } }, { provider_reference: { not: null } }] },
        { sandbox: true, sandbox_intent: { is: null } },
        { sandbox_events: { some: { kind: 'CAPTURED', processed_at: null } } },
        { captures: { some: { outcome: { not: 'COMPENSATE' } } } },
        { sandbox_intent: { is: { status: 'CAPTURED' } }, captures: { none: {} } },
        { refunds_payment_id_back: { some: { capture_id: null } } },
        { payout_items_payment_id_back: { isNot: null } },
    ],
};

export const orderEntitlement = {
    ticket_order_items_order_id_back: { some: { tickets_order_item_id_back: { some: {} } } },
};

export const orderEvidence = {
    OR: [
        { paid_at: { not: null } },
        { confirmed_at: { not: null } },
        orderEntitlement,
        { payments_ticket_order_id_back: { some: paymentEvidence } },
    ],
};

export function pendingTicketCapacity(now) {
    return { status: 'PENDING_PAYMENT', OR: [{ payment_due_at: { gt: now } }, orderEvidence] };
}

export function matchingHold(app, booth) {
    return booth?.id === app.booth_id && booth.event_id === app.event_id
        && booth.status === 'PAYMENT_HOLD' && booth.held_by_application_id === app.id;
}

export function matchingDeadline(app, booth) {
    if (!matchingHold(app, booth) || !booth.hold_expires_at) return null;
    const due = booth.hold_expires_at;
    if (due <= app.created_at || due.getTime() > app.created_at.getTime() + RESERVATION_WINDOW_MS) return null;
    if (app.reservation_expires_at && +app.reservation_expires_at !== +due) return null;
    return due;
}
