import { setTimeout as delay } from 'node:timers/promises';
import { Prisma } from '../generated/prisma/index.js';
import { lockBooth, lockEvent, lockTicketOrder, lockVendorParent } from './reservation-locks.js';
import { expirePaymentAttempt, finishTicketOrder, finishVendorHold } from './reservation-transitions.js';

const lanes = {
    TICKET_ORDER: Prisma.sql`
        SELECT o.id, o.payment_due_at AS due FROM ticket_orders o
        WHERE o.status = 'PENDING_PAYMENT'
          AND (o.payment_due_at IS NULL OR o.payment_due_at <= `,
    VENDOR_APPLICATION: Prisma.sql`
        SELECT a.id, COALESCE(a.reservation_expires_at, b.hold_expires_at) AS due
        FROM vendor_applications a LEFT JOIN booths b ON b.held_by_application_id = a.id
        WHERE a.status = 'PENDING_PAYMENT'
          AND (a.reservation_expires_at <= `,
    PAYMENT: Prisma.sql`
        SELECT p.id, p.qr_expires_at AS due FROM payments p
        WHERE p.status = 'PENDING' AND (p.qr_expires_at <= `,
    BOOTH: Prisma.sql`
        SELECT b.id, b.hold_expires_at AS due
        FROM booths b LEFT JOIN vendor_applications a ON a.id = b.held_by_application_id
        WHERE ((b.status = 'PAYMENT_HOLD' AND (a.id IS NULL OR a.event_id <> b.event_id
                    OR a.booth_id <> b.id OR b.hold_expires_at IS NULL OR a.status <> 'PENDING_PAYMENT'))
            OR (b.status = 'REFUND_HOLD' AND (a.id IS NULL OR a.status <> 'REJECTED'
                    OR a.event_id <> b.event_id OR a.booth_id <> b.id
                    OR EXISTS (SELECT 1 FROM payments p JOIN refunds r ON r.payment_id = p.id
                        WHERE p.vendor_application_id = a.id AND r.status = 'COMPLETED'))))`,
};

function laneSql(type, now) {
    switch (type) {
        case 'TICKET_ORDER': return Prisma.sql`${lanes.TICKET_ORDER}${now})`;
        case 'VENDOR_APPLICATION': return Prisma.sql`
            ${lanes.VENDOR_APPLICATION}${now}
                OR b.id IS NULL OR b.hold_expires_at IS NULL OR b.hold_expires_at <= ${now}
                OR b.event_id <> a.event_id OR b.id <> a.booth_id OR b.status <> 'PAYMENT_HOLD'
                OR (a.reservation_expires_at IS NOT NULL AND a.reservation_expires_at <> b.hold_expires_at)
                OR a.paid_at IS NOT NULL)`;
        case 'PAYMENT': return Prisma.sql`${lanes.PAYMENT}${now}
            OR (p.ticket_order_id IS NULL) = (p.vendor_application_id IS NULL))`;
        case 'BOOTH': return lanes.BOOTH;
    }
}

export async function recordReservationException(tx, type, id, reason) {
    const where = { resource_type: type, resource_id: id, reason };
    const now = new Date();
    await tx.reservation_exceptions.upsert({
        where: { resource_type_resource_id_reason: where },
        create: {
            ...where, detected_at: now, last_detected_at: now,
            details: { resourceId: String(id) },
        },
        update: { last_detected_at: now, resolved_at: null },
    });
}

async function inspectBooth(tx, id) {
    const scope = await tx.booths.findUnique({ where: { id }, select: { event_id: true } });
    if (!scope || !await lockEvent(tx, scope.event_id, { shared: true })) return { outcome: 'STALE_CANDIDATE' };
    const booth = await lockBooth(tx, scope.event_id, id);
    if (!booth || !['PAYMENT_HOLD', 'REFUND_HOLD'].includes(booth.status)) return { outcome: 'STALE_CANDIDATE' };
    const app = booth.held_by_application_id && await tx.vendor_applications.findUnique({
        where: { id: booth.held_by_application_id }, select: { booth_id: true, event_id: true, status: true },
    });
    const expectedStatus = booth.status === 'PAYMENT_HOLD' ? 'PENDING_PAYMENT' : 'REJECTED';
    if (!app || app.booth_id !== id || app.event_id !== booth.event_id || app.status !== expectedStatus
        || (booth.status === 'PAYMENT_HOLD' && !booth.hold_expires_at)) {
        return { outcome: 'EXCEPTION', reason: 'BOOTH_ASSIGNMENT_MISMATCH' };
    }
    if (booth.status === 'REFUND_HOLD' && await tx.refunds.findFirst({
        where: { status: 'COMPLETED', payment_relation: { vendor_application_id: booth.held_by_application_id } },
        select: { id: true },
    })) return { outcome: 'EXCEPTION', reason: 'REFUND_HOLD_NEEDS_REVIEW' };
    return { outcome: 'NOT_DUE' };
}

export function createReservationExpirationService({ prisma, batchSize = 25 }) {
    const deferred = new Map();

    async function processCandidate(type, id) {
        return prisma.$transaction(async tx => {
            await tx.$executeRaw`SET LOCAL lock_timeout = '2000ms'`;
            let result;
            if (type === 'TICKET_ORDER') {
                const order = await lockTicketOrder(tx, id);
                result = order ? await finishTicketOrder(tx, order) : { outcome: 'STALE_CANDIDATE' };
            } else if (type === 'VENDOR_APPLICATION') {
                const state = await lockVendorParent(tx, id);
                result = state ? await finishVendorHold(tx, state.app, state.booth) : { outcome: 'STALE_CANDIDATE' };
            } else if (type === 'PAYMENT') {
                result = await expirePaymentAttempt(tx, id);
            } else if (type === 'BOOTH') {
                result = await inspectBooth(tx, id);
            } else {
                throw new RangeError('Unknown reservation resource');
            }
            if (result.reason) await recordReservationException(tx, type, id, result.reason);
            return result;
        }, { isolationLevel: 'ReadCommitted', timeout: 10_000 });
    }

    function isRetryable(error) {
        return ['P2034', 'P2028', 'P2024'].includes(error?.code)
            || ['40001', '40P01', '55P03', '57014'].includes(error?.meta?.code);
    }

    async function processWithRetry(type, id) {
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                return await processCandidate(type, id);
            } catch (error) {
                if (!isRetryable(error) || attempt === 2) {
                    return { outcome: 'FAILED', retryable: isRetryable(error) };
                }
                await delay(50 * (attempt + 1));
            }
        }
    }

    async function discover(type, now) {
        const backoffIds = [...deferred.values()].filter(entry => entry.type === type).map(entry => entry.id);
        const excludeDeferred = backoffIds.length ? Prisma.sql`AND candidate.id NOT IN (${Prisma.join(backoffIds)})` : Prisma.empty;
        return prisma.$queryRaw`
            SELECT candidate.id FROM (${laneSql(type, now)}) candidate
            WHERE NOT EXISTS (
                SELECT 1 FROM reservation_exceptions x
                WHERE x.resource_type = ${type} AND x.resource_id = candidate.id AND x.resolved_at IS NULL
            )
            ${excludeDeferred}
            ORDER BY candidate.due NULLS FIRST, candidate.id LIMIT ${batchSize}
        `;
    }

    async function sweep() {
        const now = new Date();
        const stats = { examined: 0, expired: 0, exceptions: 0, noops: 0, failed: 0, retryable: 0, discoveryFailures: 0 };
        for (const [key, entry] of deferred) if (entry.after <= +now) deferred.delete(key);

        for (const type of Object.keys(lanes)) {
            let rows;
            try {
                rows = await discover(type, now);
            } catch {
                stats.discoveryFailures++;
                continue;
            }

            for (const { id } of rows) {
                const result = await processWithRetry(type, id);
                stats.examined++;
                if (result.outcome === 'EXPIRED') stats.expired++;
                else if (result.outcome === 'EXCEPTION') stats.exceptions++;
                else if (result.outcome === 'FAILED') {
                    stats.failed++;
                    if (result.retryable) stats.retryable++;
                    deferred.set(`${type}:${id}`, { type, id, after: Date.now() + (result.retryable ? 60_000 : 300_000) });
                } else {
                    stats.noops++;
                    if (result.outcome === 'WAITING_FOR_PAYMENT') deferred.set(`${type}:${id}`, { type, id, after: Date.now() + 1000 });
                }
            }
        }
        return stats;
    }

    return { processCandidate, sweep };
}
