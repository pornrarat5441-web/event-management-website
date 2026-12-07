import { AppError } from '../utils/app-error.js';
import { lockEvent } from '../reservations/reservation-locks.js';
import { decimalFromSatang, matchesCaptureEvidence, satang } from '../payments/payment-parent.js';
import { sandboxReference } from '../payments/sandbox-provider.js';

export function eventPayments(eventId) {
    return { OR: [{ ticket_order_relation: { event_id: eventId } }, { vendor_application_relation: { event_id: eventId } }] };
}

const maxPayoutSatang = 99_999_999_999_999n;
const unsettled = { in: ['PENDING', 'READY', 'PROCESSING', 'FAILED'] };
export const thb = amount => Number(decimalFromSatang(amount));

function isRightfulCapture(capture, payment) {
    const order = payment.ticket_order_relation;
    const app = payment.vendor_application_relation;
    const refunded = capture.refund?.status === 'COMPLETED';
    return capture.currency === 'THB' && capture.amount_satang === satang(payment.amount)
        && capture.amount_satang === payment.sandbox_intent?.amount_satang && payment.sandbox_intent?.status === 'CAPTURED'
        && Boolean(order ? capture.fulfilled_order_id === order.id && payment.payer_user_id === order.user_id
            && capture.amount_satang === satang(order.total_amount) && (refunded ? order.status === 'REFUNDED' : order.status === 'CONFIRMED')
            : app && capture.fulfilled_vendor_id === app.id && payment.payer_user_id === app.vendor_profile_relation.user_id
            && capture.amount_satang === satang(app.amount_snapshot) && (refunded ? ['REJECTED', 'CANCELLED'].includes(app.status)
                : app.status === 'CONFIRMED' && app.booths_held_by_application_id_back?.id === app.booth_id
                    && app.booths_held_by_application_id_back.event_id === app.event_id
                    && app.booths_held_by_application_id_back.status === 'RESERVED'));
}

export async function inspectSettlement(tx, event, { revalidating, includeTimeline = false } = {}) {
    const id = event.id;
    const blockers = new Set();
    if (event.status !== 'COMPLETED') blockers.add('EVENT_NOT_COMPLETED');
    if (event.end_at > new Date()) blockers.add('EVENT_NOT_ENDED');
    const organizer = await tx.organizer_profiles.findFirst({
        where: { id: event.organizer_profile_id, user_relation: { role: 'ORGANIZER' } },
        select: { id: true, user_id: true },
    });
    if (!organizer) blockers.add('ORGANIZER_UNVERIFIED');

    if (await tx.vendor_applications.findFirst({ where: { event_id: id, status: 'PAID_PENDING_REVIEW' }, select: { id: true } })) {
        blockers.add('UNRESOLVED_VENDOR_REVIEW');
    }
    const pending = await tx.ticket_orders.findFirst({ where: { event_id: id, status: 'PENDING_PAYMENT' }, select: { id: true } });
    const hold = await tx.booths.findFirst({ where: { event_id: id,
        status: { in: ['PAYMENT_HOLD', 'RESERVED_PENDING_REVIEW', 'REFUND_HOLD'] } }, select: { id: true } });
    const pendingApp = await tx.vendor_applications.findFirst({
        where: { event_id: id, status: 'PENDING_PAYMENT' }, select: { id: true },
    });
    if (pending || hold || pendingApp) blockers.add('UNRESOLVED_RESERVATION');

    const lastPayouts = await tx.payouts.findMany({ where: { event_id: id }, orderBy: { id: 'desc' } });
    if (lastPayouts.some(row => !row.sandbox)) blockers.add('HISTORICAL_PAYOUT_PROVENANCE');
    if (lastPayouts.some(row => row.sandbox && row.id !== revalidating && !row.invalidated_at && !row.no_transfer_at && row.status !== 'PAID')) {
        blockers.add('SETTLEMENT_IN_PROGRESS');
    }

    if (await tx.sandbox_payment_events.findFirst({ where: {
        payout: { event_id: id }, processed_at: null,
    }, select: { id: true } })) blockers.add('UNPROCESSED_PROVIDER_EVENT');
    const adjustments = await tx.financial_adjustments.count({ where: { payout: { event_id: id }, resolved_at: null } });
    const [exceptions] = await tx.$queryRaw`
        WITH eligible_payments AS (
            SELECT p.id FROM payments p LEFT JOIN ticket_orders o ON o.id = p.ticket_order_id
            LEFT JOIN vendor_applications a ON a.id = p.vendor_application_id
            WHERE COALESCE(o.event_id, a.event_id) = ${id}
        )
        SELECT count(*)::int AS count FROM reservation_exceptions x WHERE x.resolved_at IS NULL AND (
            (x.resource_type = 'TICKET_ORDER' AND EXISTS (SELECT 1 FROM ticket_orders o WHERE o.id = x.resource_id AND o.event_id = ${id}))
            OR (x.resource_type = 'VENDOR_APPLICATION' AND EXISTS (SELECT 1 FROM vendor_applications a WHERE a.id = x.resource_id AND a.event_id = ${id}))
            OR (x.resource_type = 'BOOTH' AND EXISTS (SELECT 1 FROM booths b WHERE b.id = x.resource_id AND b.event_id = ${id}))
            OR (x.resource_type = 'PAYMENT' AND EXISTS (SELECT 1 FROM eligible_payments p WHERE p.id = x.resource_id))
            OR (x.resource_type = 'PAYMENT_EVENT' AND EXISTS (
                SELECT 1 FROM sandbox_payment_events e WHERE e.id = x.resource_id AND (
                    e.payment_id IN (SELECT id FROM eligible_payments) OR e.payout_id IN (SELECT id FROM payouts WHERE event_id = ${id}))))
            OR (x.resource_type = 'PAYMENT_CAPTURE' AND EXISTS (
                SELECT 1 FROM payment_captures c WHERE c.id = x.resource_id AND c.payment_id IN (SELECT id FROM eligible_payments)))
            OR (x.resource_type = 'SANDBOX_REFUND' AND EXISTS (
                SELECT 1 FROM refunds r WHERE r.id = x.resource_id AND r.payment_id IN (SELECT id FROM eligible_payments)))
        )
    `;
    if (exceptions.count || adjustments) blockers.add('FINANCIAL_RECONCILIATION');

    const attempts = await tx.payments.findMany({
        where: eventPayments(id), include: {
            ticket_order_relation: true,
            vendor_application_relation: { include: {
                vendor_profile_relation: { select: { user_id: true } }, booths_held_by_application_id_back: true,
            } },
            sandbox_intent: true,
            sandbox_events: { where: { processed_at: null }, take: 1, select: { id: true } },
            refunds_payment_id_back: true,
            captures: { include: { refund: true, allocations: { where: { released_at: null } } } },
            payout_items_payment_id_back: true,
        }, orderBy: { id: 'asc' },
    });

    const capturedEvents = await tx.sandbox_payment_events.findMany({
        where: { payment: eventPayments(id), kind: 'CAPTURED', accepted_at: { not: null }, processed_at: { not: null } },
        select: { payment_id: true, facts: true }, orderBy: { id: 'desc' },
    });
    const receiptsByReference = new Map(capturedEvents.map(row => [row.facts.captureReference, row]));
    let receipts = 0n;
    let refunds = 0n;
    let outstanding = 0n;
    let gross = 0n;
    let batchRefunds = 0n;
    const allocations = [];
    const timeline = [];
    for (const attempt of attempts) {
        if (attempt.sandbox_events.length || (attempt.sandbox_intent?.status === 'CAPTURED' && !attempt.captures.length)) {
            blockers.add('UNPROCESSED_PROVIDER_EVENT');
        }
        if (attempt.status === 'PENDING') blockers.add('UNRESOLVED_PAYMENT');
        if ((!attempt.sandbox && (attempt.status === 'PAID' || attempt.paid_at || attempt.provider_reference))
            || (attempt.sandbox && attempt.status === 'PAID' && !attempt.captures.length)
            || attempt.refunds_payment_id_back.some(row => row.capture_id === null) || attempt.payout_items_payment_id_back) {
            blockers.add('HISTORICAL_PAYMENT_PROVENANCE');
        }
        for (const capture of attempt.captures) {
            if (capture.currency !== 'THB') {
                blockers.add('UNSUPPORTED_CAPTURE_CURRENCY');
                continue;
            }
            const amount = capture.amount_satang;
            const refund = capture.refund;
            const refunded = refund?.status === 'COMPLETED' ? satang(refund.amount) : 0n;
            const evidence = receiptsByReference.get(capture.reference);
            if (evidence?.payment_id !== attempt.id || !matchesCaptureEvidence(capture, evidence.facts, attempt)) {
                blockers.add('CAPTURE_PROVENANCE_UNVERIFIED');
                continue;
            }
            if (includeTimeline) timeline.push({
                receivedAt: capture.occurred_at, receipt: amount, refundedAt: refund?.completed_at, refund: refunded ?? 0n,
            });
            receipts += amount;
            refunds += refunded ?? 0n;
            if (refund && refund.status !== 'COMPLETED') {
                outstanding += amount;
                blockers.add('UNRESOLVED_REFUND');
            }
            if (capture.outcome === 'PENDING' || capture.outcome === 'REVIEW' || refunded === null
                || (refund?.status === 'COMPLETED' && refund.effect !== 'NONE' && !refund.effect_applied_at)) {
                blockers.add('UNRESOLVED_CAPTURE');
                continue;
            }
            if ((capture.outcome === 'FULFILLED' && !isRightfulCapture(capture, attempt))
                || (capture.outcome !== 'FULFILLED' && refunded !== amount)) {
                blockers.add('UNVERIFIED_ENTITLEMENT_OR_COMPENSATION');
                continue;
            }
            if (capture.allocations.some(row => row.payout_id !== revalidating)) continue;
            allocations.push({ capture_id: capture.id, gross_satang: amount, refund_satang: refunded });
            gross += amount;
            batchRefunds += refunded;
        }
    }
    const unverifiedOrder = await tx.ticket_orders.findFirst({ where: { event_id: id, total_amount: { gt: 0 },
        status: { in: ['CONFIRMED', 'REFUNDED'] }, sandbox_fulfillment: { is: null } }, select: { id: true } });
    const unverifiedApp = await tx.vendor_applications.findFirst({ where: { event_id: id,
        OR: [{ status: { in: ['CONFIRMED', 'REJECTED'] } }, { paid_at: { not: null } }], sandbox_fulfillment: { is: null } },
    select: { id: true } });
    if (unverifiedOrder || unverifiedApp) blockers.add('HISTORICAL_ENTITLEMENT_PROVENANCE');
    if (gross > maxPayoutSatang) blockers.add('SETTLEMENT_AMOUNT_LIMIT');

    return {
        organizer, allocations, gross, batchRefunds, net: gross - batchRefunds, lastPayouts,
        receipts, refunds, outstanding, timeline, exceptions: exceptions.count + adjustments, blockers: [...blockers],
    };
}

export function formatPayout(row) {
    return {
        id: String(row.id), payoutNo: row.payout_no, eventId: String(row.event_id), organizerProfileId: String(row.organizer_profile_id),
        mode: row.sandbox ? 'sandbox' : 'historical',
        status: row.status, outcome: row.no_transfer_at ? 'NO_TRANSFER' : row.invalidated_at ? 'INVALIDATED' : row.status,
        grossAmount: Number(row.gross_amount), refundAmount: Number(row.refund_amount), platformFeeAmount: Number(row.platform_fee_amount),
        netAmount: Number(row.net_amount), currency: 'THB',
        createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(),
        scheduledAt: row.scheduled_at?.toISOString() ?? null, processingAt: row.processing_at?.toISOString() ?? null,
        paidAt: row.paid_at?.toISOString() ?? null, noTransferAt: row.no_transfer_at?.toISOString() ?? null,
        invalidatedAt: row.invalidated_at?.toISOString() ?? null,
    };
}

export function settlementSummary(state) {
    const payout = state.lastPayouts[0];
    const settled = state.lastPayouts.reduce((sum, row) => row.sandbox && row.status === 'PAID'
        ? sum + BigInt(row.net_amount.times(100).toFixed(0)) : sum, 0n);
    return {
        verifiedGrossReceipts: thb(state.receipts), completedRefunds: thb(state.refunds),
        outstandingRefundObligations: thb(state.outstanding), netVerifiedReceipts: thb(state.receipts - state.refunds),
        settlementEligibleAmount: state.blockers.length ? 0 : thb(state.net),
        previouslySettledAmount: thb(settled),
        currentPayoutStatus: payout ? formatPayout(payout).outcome : null,
        proposedGross: thb(state.gross), proposedRefunds: thb(state.batchRefunds), platformFee: 0, proposedNet: thb(state.net),
        blockers: state.blockers, unresolvedExceptions: state.exceptions,
    };
}

const settlementBlocked = blockers => new AppError(409, 'SETTLEMENT_BLOCKED', 'Event is not eligible for settlement', blockers);

export function previewSettlement(prisma, eventId) {
    return prisma.$transaction(async tx => {
        const event = await tx.events.findUnique({ where: { id: eventId } });
        if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
        const state = await inspectSettlement(tx, event);
        return { eventId: String(event.id), organizerProfileId: state.organizer ? String(state.organizer.id) : null,
            ...settlementSummary(state) };
    }, { isolationLevel: 'RepeatableRead' });
}

export function createSettlement(prisma, eventId) {
    return prisma.$transaction(async tx => {
        if (!await lockEvent(tx, eventId)) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
        const event = await tx.events.findUniqueOrThrow({ where: { id: eventId } });
        const state = await inspectSettlement(tx, event);
        const active = state.lastPayouts.find(row => row.sandbox && !row.invalidated_at && !row.no_transfer_at && row.status !== 'PAID');
        if (active && state.blockers.every(code => code === 'SETTLEMENT_IN_PROGRESS')) return formatPayout(active);
        if (state.blockers.length) throw settlementBlocked(state.blockers);
        if (!state.allocations.length) {
            const finished = state.lastPayouts.find(row => row.no_transfer_at || row.status === 'PAID');
            if (finished) return formatPayout(finished);
        }
        const payout = await tx.payouts.create({ data: {
            event_id: eventId, organizer_profile_id: state.organizer.id, payout_no: sandboxReference('st'),
            sandbox: true, status: 'READY', gross_amount: decimalFromSatang(state.gross), refund_amount: decimalFromSatang(state.batchRefunds),
            net_amount: decimalFromSatang(state.net), provider_reference: state.net ? sandboxReference('po') : null,
            no_transfer_at: state.net ? null : new Date(),
        } });
        if (state.allocations.length) {
            await tx.payout_capture_allocations.createMany({ data: state.allocations.map(row => ({ ...row, payout_id: payout.id })) });
        }
        return formatPayout(payout);
    }, { timeout: 10_000 });
}

export async function invalidatePreparedPayout(tx, payout) {
    const now = new Date();
    await tx.payouts.update({ where: { id: payout.id }, data: { status: 'FAILED', invalidated_at: now, updated_at: now } });
    await tx.payout_capture_allocations.updateMany({ where: { payout_id: payout.id, released_at: null }, data: { released_at: now } });
}

export async function protectRefundFromPayout(tx, eventId, captureId) {
    const active = await tx.payouts.findFirst({ where: {
        event_id: eventId, sandbox: true, invalidated_at: null, no_transfer_at: null, status: unsettled,
    } });
    if (active) {
        if (!['PENDING', 'READY'].includes(active.status))
            throw new AppError(409, 'SETTLEMENT_CONFLICT', 'Claimed payout requires reconciliation before refund');
        await invalidatePreparedPayout(tx, active);
    }
    if (await tx.payouts.findFirst({ where: { event_id: eventId, sandbox: false }, select: { id: true } })) {
        throw new AppError(409, 'SETTLEMENT_CONFLICT', 'Historical payout requires reconciliation before refund');
    }
    return tx.payout_capture_allocations.findFirst({
        where: { capture_id: captureId, released_at: null, payout: { status: 'PAID', sandbox: true } },
    });
}
