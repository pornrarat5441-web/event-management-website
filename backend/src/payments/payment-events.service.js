import { writeNotification } from '../notifications/notifications.service.js';
import { processPayoutEvent, sweepPayouts } from '../finance/payout-recovery.service.js';
import { sweepEventCancellations } from '../finance/event-cancellation.service.js';
import { isDeepStrictEqual } from 'node:util';
import { lockEvent } from '../reservations/reservation-locks.js';
import { AppError } from '../utils/app-error.js';
import { issueTicket } from '../ticket-orders/ticket-issuance.service.js';
import { recordReservationException } from '../reservations/reservation-expiration.service.js';
import { paymentEvidence } from '../reservations/reservation-state.js';
import { checkParentEntitlement, decimalFromSatang, lockPaymentParent, satang } from './payment-parent.js';
import { createRefundIntent, sandboxReference } from './sandbox-provider.js';
import { applyRefundEffect } from './entitlement-refunds.service.js';
import { parseSandboxEvent, verifySandboxEvent } from './sandbox-protocol.js';

async function lockEventWork(tx, id) {
    const key = `eventhub-sandbox-event:${id}`;
    const [result] = await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(hashtextextended(${key}, 0)) AS acquired`;
    return result.acquired;
}

function sameCapture(capture, event, payment) {
    return capture && capture.payment_id === payment.id && capture.amount_satang === BigInt(event.amountSatang)
        && capture.currency === event.currency && capture.occurred_at.toISOString() === event.occurredAt;
}

async function lockedPayment(tx, eventRow) {
    const initial = await tx.payments.findUnique({ where: { id: eventRow.payment_id } });
    const parent = initial && await lockPaymentParent(tx, initial);
    if (!parent) return null;
    const payment = await tx.payments.findUnique({ where: { id: initial.id }, include: { sandbox_intent: true } });
    if (!payment?.sandbox || payment.provider_reference !== eventRow.facts.paymentReference
        || payment.sandbox_intent?.reference !== payment.provider_reference
        || payment.ticket_order_id !== initial.ticket_order_id || payment.vendor_application_id !== initial.vendor_application_id) return null;
    return { payment, parent };
}

async function notify(tx, parent, payment, detail) {
    await tx.notifications.create({ data: {
        user_id: payment.payer_user_id, related_event_id: parent.row.event_id, related_payment_id: payment.id,
        ...(parent.ticket ? { related_ticket_order_id: parent.row.id } : { related_vendor_application_id: parent.row.id }),
        ...detail,
    } });
}

async function finishFulfillment(tx, state, now) {
    const { parent, payment } = state;
    if (parent.ticket) {
        await tx.ticket_orders.update({ where: { id: parent.row.id }, data: { status: 'CONFIRMED', paid_at: now, confirmed_at: now } });
        await issueTicket(tx, parent.row.id);
    } else {
        const updated = await tx.booths.updateMany({
            where: { id: parent.booth.id, event_id: parent.row.event_id, status: 'PAYMENT_HOLD',
                held_by_application_id: parent.row.id, hold_expires_at: parent.deadline },
            data: { status: 'RESERVED_PENDING_REVIEW', hold_expires_at: null, updated_at: now },
        });
        if (updated.count !== 1) throw new Error('Reservation changed while confirming payment');
        await tx.vendor_applications.update({ where: { id: parent.row.id }, data: { status: 'PAID_PENDING_REVIEW', paid_at: now, updated_at: now } });
    }
    await notify(tx, parent, payment, {
        type: 'PAYMENT', title: 'ยืนยันการชำระเงิน Sandbox',
        message: parent.ticket ? 'คำสั่งซื้อได้รับการยืนยันและออกตั๋วแล้ว' : 'ชำระค่าบูธแล้ว ใบสมัครกำลังรอการตรวจสอบ',
    });
}

async function captureDisposition(tx, state, capture) {
    const { payment, parent } = state;
    if (payment.payer_user_id !== parent.payer) return { outcome: 'REVIEW', reason: 'PAYMENT_PAYER_CONFLICT' };
    if (capture.currency !== 'THB') return { outcome: 'REVIEW', reason: 'PAYMENT_CURRENCY_MISMATCH' };
    if (!parent.amount || capture.amount_satang !== parent.amount || capture.amount_satang !== satang(payment.amount)
        || capture.amount_satang !== payment.sandbox_intent.amount_satang) return { outcome: 'REVIEW', reason: 'PAYMENT_AMOUNT_MISMATCH' };

    const entitlement = parent.ticket ? { fulfilled_order_id: parent.row.id } : { fulfilled_vendor_id: parent.row.id };
    if (await tx.payment_captures.findFirst({ where: entitlement, select: { id: true } })) {
        return { outcome: 'COMPENSATE', reason: 'DUPLICATE_CAPTURE' };
    }
    const event = await tx.events.findUnique({ where: { id: parent.row.event_id }, select: { status: true } });
    if (event?.status === 'CANCELLED') return { outcome: 'COMPENSATE', reason: 'EVENT_CANCELLED' };
    if (parent.row.status === 'CANCELLED') return { outcome: 'COMPENSATE', reason: 'CANCELLED_RESERVATION' };
    if (['EXPIRED', 'PAYMENT_EXPIRED'].includes(parent.row.status)) return { outcome: 'COMPENSATE', reason: 'EXPIRED_RESERVATION' };
    if (parent.deadline && (capture.occurred_at >= parent.deadline || capture.occurred_at >= payment.sandbox_intent.expires_at)) {
        return { outcome: 'COMPENSATE', reason: 'LATE_CAPTURE' };
    }
    if (parent.deadline && parent.deadline <= new Date()) return { outcome: 'COMPENSATE', reason: 'LATE_CONFIRMATION' };

    const exception = await tx.reservation_exceptions.findFirst({ where: {
        resource_type: parent.ticket ? 'TICKET_ORDER' : 'VENDOR_APPLICATION', resource_id: parent.row.id, resolved_at: null,
    } });
    const otherEvidence = await tx.payments.findFirst({ where: {
        ...parent.where, id: { not: payment.id }, OR: [
            { sandbox: false, OR: paymentEvidence.OR },
            { captures: { some: { outcome: 'REVIEW' } } },
            { payer_user_id: { not: parent.payer } },
        ],
    } });
    const disputed = await tx.payment_captures.findFirst({ where: { payment_id: payment.id, outcome: 'REVIEW' } });
    if (exception || otherEvidence || disputed) return { outcome: 'REVIEW', reason: 'PAYMENT_EVIDENCE_CONFLICT' };
    const now = new Date();
    const reason = await checkParentEntitlement(tx, parent, now);
    const checkedAt = new Date();
    if (parent.deadline && parent.deadline <= checkedAt) return { outcome: 'COMPENSATE', reason: 'LATE_CONFIRMATION' };
    if (reason) return { outcome: 'REVIEW', reason };

    await finishFulfillment(tx, state, checkedAt);
    return { outcome: 'FULFILLED', ...entitlement };
}

async function processCapture(tx, eventRow, state) {
    const event = eventRow.facts;
    const { payment } = state;
    const capture = await tx.payment_captures.findUnique({ where: { reference: event.captureReference } });
    if (!sameCapture(capture, event, payment)) {
        await recordReservationException(tx, 'PAYMENT_EVENT', eventRow.id, 'CAPTURE_REFERENCE_CONFLICT');
        return;
    }
    if (capture.outcome !== 'PENDING') return;

    const outcome = await captureDisposition(tx, state, capture);
    const saved = await tx.payment_captures.update({ where: { id: capture.id }, data: outcome });
    if (saved.outcome === 'REVIEW') {
        await recordReservationException(tx, 'PAYMENT_CAPTURE', capture.id, saved.reason);
        return;
    }
    const now = new Date();
    await tx.payments.update({ where: { id: payment.id }, data: { status: 'PAID', paid_at: payment.paid_at ?? capture.occurred_at, updated_at: now } });
    if (saved.outcome === 'COMPENSATE') {
        await tx.refunds.create({ data: {
            capture_id: capture.id, payment_id: payment.id, amount: decimalFromSatang(capture.amount_satang),
            reason: saved.reason, refund_no: sandboxReference('rf'),
        } });
    }
}

async function processRefund(tx, eventRow, state) {
    const event = eventRow.facts;
    const intent = await tx.sandbox_refund_intents.findUnique({ where: { reference: event.refundReference }, include: {
        refund: { include: { capture: true } },
    } });
    const row = intent?.refund;
    if (!row?.capture || row.payment_id !== state.payment.id || row.capture.reference !== event.captureReference
        || intent.amount_satang !== BigInt(event.amountSatang) || event.currency !== 'THB') {
        await recordReservationException(tx, 'PAYMENT_EVENT', eventRow.id, 'REFUND_EVIDENCE_CONFLICT');
        return;
    }
    if (row.status === 'COMPLETED') return;
    const completed = event.type === 'REFUND_COMPLETED';
    if (!completed && intent.status === 'COMPLETED') return;
    if (intent.status !== (completed ? 'COMPLETED' : 'FAILED')) {
        await recordReservationException(tx, 'PAYMENT_EVENT', eventRow.id, 'REFUND_STATE_CONFLICT');
        return;
    }
    const now = new Date();
    const updated = await tx.refunds.updateMany({ where: { id: row.id, status: { in: ['PROCESSING', 'FAILED'] } }, data: {
        updated_at: now, ...(completed ? { status: 'COMPLETED', completed_at: new Date(event.occurredAt) }
            : { status: 'FAILED', failed_at: new Date(event.occurredAt) }),
    } });
    if (updated.count) {
        if (completed) await applyRefundEffect(tx, state.parent, row, now);
        const parent = state.parent;
        await writeNotification(tx, `refund:${row.id}:${completed ? 'completed' : 'failed'}`, {
            user_id: state.payment.payer_user_id, related_event_id: parent.row.event_id,
            related_payment_id: state.payment.id, related_refund_id: row.id, type: 'REFUND',
            ...(parent.ticket ? { related_ticket_order_id: parent.row.id } : { related_vendor_application_id: parent.row.id }),
            title: completed ? 'คืนเงิน Sandbox สำเร็จ' : 'การคืนเงิน Sandbox ต้องตรวจสอบ',
            message: completed ? 'ระบบได้รับการยืนยันการคืนเงินจำลองแล้ว' : 'ทีม EventHub สามารถตรวจสอบและดำเนินการต่อได้',
        });
        if (!completed) await recordReservationException(tx, 'SANDBOX_REFUND', row.id, 'REFUND_PROVIDER_FAILED');
    }
    if (updated.count && completed) await tx.reservation_exceptions.updateMany({ where: {
        resource_type: 'SANDBOX_REFUND', resource_id: row.id, reason: 'REFUND_PROVIDER_FAILED', resolved_at: null,
    }, data: { resolved_at: now } });
}

export function createPaymentEventsService({ prisma, config }) {
    function recoverable(now) {
        return config.requireSignedEvents ? { accepted_at: { not: null } }
            : { OR: [{ accepted_at: { not: null } }, { deliver_at: { lte: now } }] };
    }
    async function accept(facts) {
        const event = await prisma.sandbox_payment_events.findUnique({ where: { event_key: facts.eventId } });
        if (!event) throw new AppError(422, 'UNKNOWN_PROVIDER_EVENT', 'Unknown sandbox event');
        if (!isDeepStrictEqual(event.facts, facts)) {
            await prisma.$transaction(async tx => {
                if (event.payout_id !== null) {
                    const payout = await tx.payouts.findUnique({ where: { id: event.payout_id }, select: { event_id: true } });
                    if (payout) await lockEvent(tx, payout.event_id);
                } else {
                    const payment = await tx.payments.findUnique({ where: { id: event.payment_id } });
                    if (payment) await lockPaymentParent(tx, payment);
                }
                await recordReservationException(tx, 'PAYMENT_EVENT', event.id, 'EVENT_CONTENT_CONFLICT');
            });
            throw new AppError(409, 'PROVIDER_EVENT_CONFLICT', 'Sandbox event contents conflict');
        }
        await prisma.sandbox_payment_events.updateMany({
            where: { id: event.id, accepted_at: null }, data: { accepted_at: new Date() },
        });
        return { data: { eventId: facts.eventId, accepted: true } };
    }

    function receive(body, timestamp, signature) {
        return accept(verifySandboxEvent(config.secret, body, timestamp, signature));
    }

    async function persistCapture(id) {
        return prisma.$transaction(async tx => {
            if (!await lockEventWork(tx, id)) return;
            const row = await tx.sandbox_payment_events.findUnique({ where: { id } });
            if (!row?.accepted_at || row.processed_at || row.kind !== 'CAPTURED') return;
            const state = await lockedPayment(tx, row);
            if (!state) return;
            const event = row.facts;
            await tx.payment_captures.createMany({ skipDuplicates: true, data: [{
                payment_id: state.payment.id, reference: event.captureReference,
                amount_satang: BigInt(event.amountSatang), currency: event.currency, occurred_at: new Date(event.occurredAt),
            }] });
        });
    }

    async function process(id) {
        // Capture facts survive a failure or rollback in fulfillment.
        await persistCapture(id);
        return prisma.$transaction(async tx => {
            if (!await lockEventWork(tx, id)) return;
            const row = await tx.sandbox_payment_events.findUnique({ where: { id } });
            if (!row?.accepted_at || row.processed_at) return;
            if (row.payout_id !== null) {
                await processPayoutEvent(tx, row);
            } else {
                const state = await lockedPayment(tx, row);
                if (!state) {
                    await recordReservationException(tx, 'PAYMENT_EVENT', id, 'INVALID_PAYMENT_PARENT');
                } else if (row.kind === 'CAPTURED') {
                    const capture = await tx.payment_captures.findUnique({ where: { reference: row.facts.captureReference } });
                    if (!capture) return; // A separate worker may still be committing the receipt.
                    await processCapture(tx, row, state);
                } else if (row.kind.startsWith('REFUND_')) {
                    await processRefund(tx, row, state);
                } else if (state.payment.sandbox_intent.status !== 'CAPTURED') {
                    const failed = row.kind === 'PAYMENT_FAILED';
                    await tx.payments.updateMany({ where: { id: state.payment.id, status: 'PENDING' }, data: {
                        status: failed ? 'FAILED' : 'EXPIRED', updated_at: new Date(),
                        ...(failed && { failed_at: new Date(row.facts.occurredAt) }),
                    } });
                }
            }
            await tx.sandbox_payment_events.update({ where: { id }, data: { processed_at: new Date(), retry_at: null } });
        }, { timeout: 10_000 });
    }

    async function submitRefund(id) {
        await prisma.$transaction(async tx => {
            const initial = await tx.refunds.findFirst({ where: { id, capture_id: { not: null }, status: 'PENDING' }, include: { payment_relation: true } });
            if (!initial || !await lockPaymentParent(tx, initial.payment_relation)) return;
            const row = await tx.refunds.findUniqueOrThrow({ where: { id } });
            if (row.status !== 'PENDING') return;
            const intent = await createRefundIntent(tx, row, row.refund_no);
            const now = new Date();
            await tx.refunds.update({ where: { id }, data: {
                status: 'PROCESSING', provider_reference: intent.reference, processing_at: now, updated_at: now,
            } });
            await tx.reservation_exceptions.updateMany({ where: {
                resource_type: 'SANDBOX_REFUND', resource_id: id, reason: 'REFUND_SUBMISSION_RETRY', resolved_at: null,
            }, data: { resolved_at: now } });
        });
    }

    async function recoverRefund(id) {
        await submitRefund(id);
        const intent = await prisma.sandbox_refund_intents.findUnique({ where: { refund_id: id }, include: { refund: true } });
        if (!intent) return;
        const pending = await prisma.sandbox_payment_events.findMany({ where: {
            payment_id: intent.refund.payment_id, processed_at: null, kind: { in: ['REFUND_COMPLETED', 'REFUND_FAILED'] },
            facts: { path: ['refundReference'], equals: intent.reference },
            ...recoverable(new Date()),
        }, orderBy: { id: 'asc' }, take: 25 });
        for (const row of pending) {
            if (!row.accepted_at) await accept(parseSandboxEvent(row.facts));
            await process(row.id);
        }
    }

    async function sweep() {
        const now = new Date();
        const work = await prisma.sandbox_payment_events.findMany({ where: {
            processed_at: null, AND: [
                recoverable(now),
                { OR: [{ retry_at: null }, { retry_at: { lte: now } }] },
            ],
        }, take: 25, orderBy: { id: 'asc' } });
        let failed = 0;
        for (const row of work) {
            try {
                if (!row.accepted_at) await accept(parseSandboxEvent(row.facts));
                await process(row.id);
            } catch {
                failed++;
                await prisma.sandbox_payment_events.updateMany({ where: { id: row.id, processed_at: null }, data: {
                    attempts: { increment: 1 }, retry_at: new Date(Date.now() + Math.min(60_000, 500 * (2 ** Math.min(row.attempts, 7)))),
                } });
            }
        }
        const retryCutoff = new Date(Date.now() - 5000);
        const refunds = await prisma.$queryRaw`
            SELECT r.id FROM refunds r WHERE r.capture_id IS NOT NULL AND r.status = 'PENDING'
              AND NOT EXISTS (SELECT 1 FROM reservation_exceptions e WHERE e.resource_type = 'SANDBOX_REFUND'
                  AND e.resource_id = r.id AND e.reason = 'REFUND_SUBMISSION_RETRY' AND e.resolved_at IS NULL
                  AND e.last_detected_at > ${retryCutoff})
            ORDER BY r.id LIMIT 25
        `;
        for (const row of refunds) {
            try {
                await submitRefund(row.id);
            } catch {
                failed++;
                await recordReservationException(prisma, 'SANDBOX_REFUND', row.id, 'REFUND_SUBMISSION_RETRY');
            }
        }
        const cancellations = await sweepEventCancellations(prisma).catch(() => ({ cancellations: 0, failed: 1 }));
        const payouts = await sweepPayouts(prisma).catch(() => ({ payouts: 0, failed: 1 }));
        return { events: work.length, refunds: refunds.length, cancellations: cancellations.cancellations,
            payouts: payouts.payouts, failed: failed + cancellations.failed + payouts.failed };
    }

    return { receive, process, sweep, recoverRefund };
}
