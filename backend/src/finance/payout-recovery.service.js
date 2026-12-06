import { AppError } from '../utils/app-error.js';
import { lockEvent } from '../reservations/reservation-locks.js';
import { recordReservationException } from '../reservations/reservation-expiration.service.js';
import { financialNotification } from '../payments/entitlement-refunds.service.js';
import { formatPayout, inspectSettlement, invalidatePreparedPayout } from './settlement.service.js';

async function lockPayoutEvent(tx, id) {
    const initial = await tx.payouts.findUnique({ where: { id }, select: { event_id: true, sandbox: true } });
    if (!initial?.sandbox || !await lockEvent(tx, initial.event_id)) return null;
    return tx.payouts.findUnique({ where: { id }, include: {
        sandbox_intent: true, event_relation: true, organizer_profile_relation: { select: { user_id: true } },
    } });
}

function equalAllocation(set, actual) {
    return set.length === actual.length && set.every((row, index) => {
        const item = actual[index];
        return item.capture_id === row.capture_id && item.gross_satang === row.gross_satang && item.refund_satang === row.refund_satang;
    });
}

async function revalidatePayout(tx, payout) {
    const state = await inspectSettlement(tx, payout.event_relation, { revalidating: payout.id });
    const actual = await tx.payout_capture_allocations.findMany({
        where: { payout_id: payout.id, released_at: null }, orderBy: { capture_id: 'asc' },
    });
    const expected = state.allocations.toSorted((a, b) => a.capture_id < b.capture_id ? -1 : 1);
    const valid = !state.blockers.length && payout.organizer_profile_id === state.organizer?.id
        && equalAllocation(expected, actual) && payout.net_amount.times(100).toFixed(0) === String(state.net);
    return { valid, amount: state.net };
}

export function claimPayout(prisma, id, { retry = false } = {}) {
    return prisma.$transaction(async tx => {
        const payout = await lockPayoutEvent(tx, id);
        if (!payout) throw new AppError(404, 'PAYOUT_NOT_FOUND', 'Sandbox payout not found');
        if (payout.no_transfer_at || payout.invalidated_at || ['PROCESSING', 'PAID'].includes(payout.status)) return formatPayout(payout);
        const intent = payout.sandbox_intent;
        if (payout.status === 'READY' && !intent) {
            const { valid, amount } = await revalidatePayout(tx, payout);
            if (!valid) {
                await invalidatePreparedPayout(tx, payout);
                return formatPayout(await tx.payouts.findUniqueOrThrow({ where: { id } }));
            }
            await tx.sandbox_payout_intents.create({ data: { payout_id: id, amount_satang: amount } });
        } else if (retry && payout.status === 'FAILED' && intent?.status === 'FAILED') {
            const failure = await tx.sandbox_payment_events.findFirst({
                where: { payout_id: id, kind: 'PAYOUT_FAILED', accepted_at: { not: null }, processed_at: { not: null },
                    facts: { path: ['attempt'], equals: intent.attempt } },
            });
            if (!failure || !(await revalidatePayout(tx, payout)).valid) {
                throw new AppError(409, 'PAYOUT_RECONCILIATION_REQUIRED', 'Original payout outcome needs reconciliation');
            }
            await tx.sandbox_payout_intents.update({ where: { payout_id: id }, data: {
                attempt: { increment: 1 }, status: 'PROCESSING',
            } });
        } else {
            return formatPayout(payout);
        }
        const now = new Date();
        const updated = await tx.payouts.update({ where: { id }, data: {
            status: 'PROCESSING', processing_at: payout.processing_at ?? now, updated_at: now,
        } });
        await tx.reservation_exceptions.updateMany({ where: {
            resource_type: 'SANDBOX_PAYOUT', resource_id: id, reason: 'PAYOUT_CLAIM_RETRY', resolved_at: null,
        }, data: { resolved_at: now } });
        return formatPayout(updated);
    }, { timeout: 10_000 });
}

export async function processPayoutEvent(tx, eventRow) {
    const payout = await lockPayoutEvent(tx, eventRow.payout_id);
    const facts = eventRow.facts;
    const intent = payout?.sandbox_intent;
    const success = facts.type === 'PAYOUT_COMPLETED';
    if (!intent || payout.provider_reference !== facts.payoutReference || intent.amount_satang !== BigInt(facts.amountSatang)
        || payout.net_amount.times(100).toFixed(0) !== facts.amountSatang || facts.currency !== 'THB'
        || String(payout.id) !== facts.payoutId || String(payout.event_id) !== facts.eventResourceId
        || String(payout.organizer_profile_id) !== facts.organizerProfileId
        || payout.event_relation.organizer_profile_id !== payout.organizer_profile_id
        || payout.event_relation.status !== 'COMPLETED') {
        await recordReservationException(tx, 'PAYMENT_EVENT', eventRow.id, 'PAYOUT_EVIDENCE_CONFLICT');
        return;
    }
    if (facts.attempt < intent.attempt && !success) return;
    if (payout.status === 'PAID' && success && facts.attempt === intent.attempt) return;
    if (payout.status !== 'PROCESSING' || facts.attempt !== intent.attempt || intent.status !== (success ? 'PAID' : 'FAILED')) {
        await recordReservationException(tx, 'PAYMENT_EVENT', eventRow.id, 'PAYOUT_STATE_CONFLICT');
        return;
    }
    await tx.payouts.update({ where: { id: payout.id }, data: {
        status: success ? 'PAID' : 'FAILED', updated_at: new Date(), ...(success && { paid_at: new Date(facts.occurredAt) }),
    } });
    if (success) {
        await financialNotification(tx, `payout:${payout.id}:paid`, {
            user_id: payout.organizer_profile_relation.user_id, related_event_id: payout.event_id, related_payout_id: payout.id,
            type: 'PAYOUT', title: 'ยืนยันยอดจ่าย Sandbox', message: 'ระบบยืนยันการจ่ายเงินจำลองสำหรับอีเวนต์แล้ว',
        });
    }
}

export async function sweepPayouts(prisma) {
    const rows = await prisma.$queryRaw`
        SELECT p.id FROM payouts p WHERE p.sandbox AND p.status = 'READY' AND p.no_transfer_at IS NULL AND p.invalidated_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM reservation_exceptions x WHERE x.resource_type = 'SANDBOX_PAYOUT'
            AND x.resource_id = p.id AND x.reason = 'PAYOUT_CLAIM_RETRY' AND x.resolved_at IS NULL
            AND x.last_detected_at > ${new Date(Date.now() - 5000)})
        ORDER BY p.id LIMIT 25
    `;
    let failed = 0;
    for (const row of rows) {
        try {
            await claimPayout(prisma, row.id);
        } catch {
            failed++;
            await recordReservationException(prisma, 'SANDBOX_PAYOUT', row.id, 'PAYOUT_CLAIM_RETRY');
        }
    }
    return { payouts: rows.length, failed };
}
