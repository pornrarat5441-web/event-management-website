export const readSandboxEvidence = {
    sandbox: true,
    sandbox_intent: { select: { status: true } },
    sandbox_events: { where: { kind: 'CAPTURED', processed_at: null }, take: 1, select: { id: true } },
    captures: { select: { outcome: true } },
};

export function sandboxEvidence(payment) {
    if (!payment.sandbox) return false;
    return !payment.sandbox_intent || payment.sandbox_events.length > 0
        || payment.captures.some(capture => capture.outcome !== 'COMPENSATE')
        || (payment.sandbox_intent.status === 'CAPTURED' && !payment.captures.length);
}

export function summarizePayments(attempts, now, parentExpired = false) {
    const payment = attempts.find(row => row.captures.some(capture => capture.outcome === 'FULFILLED'))
        ?? attempts.find(row => !row.sandbox && row.status === 'PAID')
        ?? attempts.find(row => row.status === 'PENDING')
        ?? attempts[0];
    const expired = payment?.status === 'PENDING' && !payment.paid_at
        && (payment.sandbox ? !sandboxEvidence(payment) : !payment.provider_reference)
        && (parentExpired || (payment.qr_expires_at && payment.qr_expires_at <= now));
    return {
        payment,
        paymentId: payment ? String(payment.id) : null,
        paymentStatus: expired ? 'EXPIRED' : payment?.status ?? null,
        compensationPaymentIds: attempts.filter(row => row.id !== payment?.id
            && row.captures.some(capture => ['COMPENSATE', 'REVIEW'].includes(capture.outcome))).map(row => String(row.id)),
    };
}
