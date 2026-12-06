import { writeNotification } from '../notifications/notifications.service.js';
import { invalidatePreparedPayout } from './settlement.service.js';
import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { lockEvent } from '../reservations/reservation-locks.js';
import { recordReservationException } from '../reservations/reservation-expiration.service.js';
import { finishTicketOrder, finishVendorHold } from '../reservations/reservation-transitions.js';
import { lockPaymentParent } from '../payments/payment-parent.js';
import { createEntitlementRefund, findFulfillmentCapture, hasEntitlementConflict } from '../payments/entitlement-refunds.service.js';
import { refundTicketEntitlement } from '../ticket-orders/ticket-refunds.service.js';

export function cancelEvent(prisma, eventId, reason) {
    const auditReason = reason?.trim();
    if (!auditReason || auditReason.length > 1000) throw new AppError(422, 'VALIDATION_ERROR', 'A cancellation reason is required');
    return prisma.$transaction(async tx => {
        if (!await lockEvent(tx, eventId)) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
        const existing = await tx.event_cancellations.findUnique({ where: { event_id: eventId } });
        if (existing) {
            if (existing.reason !== auditReason) throw new AppError(409, 'CANCELLATION_EXISTS', 'Cancellation already has an audit reason');
            return existing;
        }
        const event = await tx.events.findUniqueOrThrow({ where: { id: eventId } });
        if (!['DRAFT', 'VENDOR_OPEN', 'PUBLISHED', 'ONGOING', 'COMPLETED'].includes(event.status)) {
            throw new AppError(409, 'INVALID_STATE', 'Event lifecycle requires cancellation reconciliation');
        }
        const payouts = await tx.payouts.findMany({ where: { event_id: eventId, invalidated_at: null },
            include: { sandbox_intent: { select: { payout_id: true } } }, orderBy: { id: 'asc' } });
        if (payouts.some(row => !row.sandbox || row.no_transfer_at || row.sandbox_intent || row.status !== 'READY')) {
            throw new AppError(409, 'SETTLEMENT_CONFLICT', 'Existing settlement requires reconciliation');
        }
        for (const payout of payouts) await invalidatePreparedPayout(tx, payout);
        await tx.events.update({ where: { id: eventId }, data: { status: 'CANCELLED', updated_at: new Date() } });
        return tx.event_cancellations.create({ data: { event_id: eventId, operation_key: randomUUID(), reason: auditReason } });
    });
}

async function cancelPaidVendor(tx, parent, now) {
    const app = parent.row;
    const requiredBoothStatus = app.status === 'CONFIRMED' ? 'RESERVED' : 'RESERVED_PENDING_REVIEW';
    if (parent.booth?.status !== requiredBoothStatus || parent.booth.held_by_application_id !== app.id
        || parent.booth.hold_expires_at !== null || !app.paid_at) return 'VENDOR_ENTITLEMENT_MISMATCH';
    const capture = await findFulfillmentCapture(tx, parent);
    if (!capture || capture.refund || await hasEntitlementConflict(tx, parent)) return 'VENDOR_FINANCIAL_RECONCILIATION';

    const held = await tx.booths.updateMany({
        where: { id: app.booth_id, event_id: app.event_id, held_by_application_id: app.id, status: requiredBoothStatus, hold_expires_at: null },
        data: { status: 'REFUND_HOLD', updated_at: now },
    });
    if (held.count !== 1) throw new Error('Cancellation booth changed under lock');
    await tx.vendor_applications.update({
        where: { id: app.id }, data: { status: 'CANCELLED', cancelled_at: now, updated_at: now },
    });
    await createEntitlementRefund(tx, parent, capture, 'EVENT_CANCELLED');
    return 'REFUND';
}

async function processResource(prisma, { event_id: eventId, kind, id }) {
    return prisma.$transaction(async tx => {
        if (!await lockEvent(tx, eventId)) return;
        const operation = await tx.event_cancellations.findUnique({ where: { event_id: eventId }, include: { event: { select: { status: true } } } });
        if (!operation || operation.event.status !== 'CANCELLED') return;
        const ticket = kind === 'CANCEL_ORDER';
        const parent = await lockPaymentParent(tx, ticket ? { ticket_order_id: id } : { vendor_application_id: id });
        if (!parent || parent.row.event_id !== eventId) return;
        const { row } = parent;

        const active = ticket ? ['PENDING_PAYMENT', 'CONFIRMED'] : ['PENDING_PAYMENT', 'PAID_PENDING_REVIEW', 'CONFIRMED'];
        if (!active.includes(row.status)) return;
        if (await tx.reservation_exceptions.findFirst({ where: { resource_type: kind, resource_id: id, resolved_at: null,
            reason: { not: 'CANCELLATION_RETRY' } }, select: { resource_id: true } })) return;

        const now = new Date();
        let outcome;
        if (row.status === 'PENDING_PAYMENT') {
            const pending = await tx.sandbox_payment_events.findFirst({ where: {
                payment: parent.where, kind: 'CAPTURED', processed_at: null,
            }, select: { id: true } });
            if (pending) return;
            const deadline = ticket ? parent.deadline : parent.holdDeadline;
            const options = { cancel: Boolean(deadline && deadline > now), at: now };
            const transition = ticket ? await finishTicketOrder(tx, row, options) : await finishVendorHold(tx, row, parent.booth, options);
            outcome = transition.outcome === 'EXCEPTION' ? transition.reason : transition.outcome;
        } else if (ticket) {
            outcome = (await refundTicketEntitlement(tx, parent, 'EVENT_CANCELLED', { cancellation: true })).outcome;
        } else {
            outcome = await cancelPaidVendor(tx, parent, now);
        }
        if (!['CANCELLED', 'EXPIRED', 'PAYMENT_EXPIRED', 'REFUND'].includes(outcome)) {
            await recordReservationException(tx, kind, id, outcome);
        }
        await writeNotification(tx, `event:${eventId}:cancelled:${parent.payer}`, {
            user_id: parent.payer, type: 'EVENT', related_event_id: eventId,
            title: 'อีเวนต์ถูกยกเลิก', message: operation.reason,
        });
        await tx.reservation_exceptions.updateMany({ where: {
            resource_type: kind, resource_id: id, reason: 'CANCELLATION_RETRY', resolved_at: null,
        }, data: { resolved_at: now } });
    }, { timeout: 10_000 });
}

export async function sweepEventCancellations(prisma) {
    const rows = await prisma.$queryRaw`
        WITH candidates AS (
            SELECT o.id, o.event_id, 'CANCEL_ORDER' AS kind
            FROM ticket_orders o JOIN event_cancellations ec ON ec.event_id = o.event_id
            WHERE o.status IN ('PENDING_PAYMENT', 'CONFIRMED')
              AND NOT EXISTS (SELECT 1 FROM payment_captures c JOIN refunds r ON r.capture_id = c.id
                WHERE c.fulfilled_order_id = o.id AND r.effect = 'REVOKE_TICKET' AND r.status <> 'CANCELLED')
              AND NOT EXISTS (SELECT 1 FROM payments p JOIN sandbox_payment_events e ON e.payment_id = p.id
                WHERE p.ticket_order_id = o.id AND o.status = 'PENDING_PAYMENT' AND e.kind = 'CAPTURED' AND e.processed_at IS NULL)
            UNION ALL
            SELECT a.id, a.event_id, 'CANCEL_APPLICATION' AS kind
            FROM vendor_applications a JOIN event_cancellations ec ON ec.event_id = a.event_id
            WHERE a.status IN ('PENDING_PAYMENT', 'PAID_PENDING_REVIEW', 'CONFIRMED')
              AND NOT EXISTS (SELECT 1 FROM payments p JOIN sandbox_payment_events e ON e.payment_id = p.id
                WHERE p.vendor_application_id = a.id AND a.status = 'PENDING_PAYMENT' AND e.kind = 'CAPTURED' AND e.processed_at IS NULL)
        )
        SELECT id, event_id, kind FROM candidates c
        WHERE NOT EXISTS (SELECT 1 FROM reservation_exceptions x WHERE x.resource_id = c.id
          AND x.resource_type = c.kind AND x.resolved_at IS NULL
          AND (x.reason <> 'CANCELLATION_RETRY' OR x.last_detected_at > ${new Date(Date.now() - 5000)}))
        ORDER BY event_id, id, kind LIMIT 25
    `;
    let failed = 0;
    for (const row of rows) {
        try {
            await processResource(prisma, row);
        } catch {
            failed++;
            await recordReservationException(prisma, row.kind, row.id, 'CANCELLATION_RETRY');
        }
    }
    return { cancellations: rows.length, failed };
}

export async function inspectCancellation(prisma, eventId) {
    const operation = await prisma.event_cancellations.findUnique({ where: { event_id: eventId } });
    if (!operation) throw new AppError(404, 'CANCELLATION_NOT_FOUND', 'Cancellation not found');
    const [work] = await prisma.$queryRaw`
        WITH parents AS (
            SELECT id, 'CANCEL_ORDER' AS kind, status::text AS status FROM ticket_orders WHERE event_id = ${eventId}
            UNION ALL
            SELECT id, 'CANCEL_APPLICATION', status::text FROM vendor_applications WHERE event_id = ${eventId}
        ), attempts AS (
            SELECT p.id, p.ticket_order_id, p.vendor_application_id
            FROM payments p LEFT JOIN ticket_orders o ON o.id = p.ticket_order_id
            LEFT JOIN vendor_applications a ON a.id = p.vendor_application_id
            WHERE COALESCE(o.event_id, a.event_id) = ${eventId}
        )
        SELECT
            (SELECT count(*)::int FROM parents p WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED', 'PAID_PENDING_REVIEW')
             AND NOT EXISTS (SELECT 1 FROM payment_captures c JOIN refunds r ON r.capture_id = c.id
                WHERE p.kind = 'CANCEL_ORDER' AND c.fulfilled_order_id = p.id AND r.effect = 'REVOKE_TICKET'
                    AND r.status <> 'CANCELLED')) AS "resourceCandidates",
            (SELECT count(*)::int FROM refunds r JOIN attempts a ON a.id = r.payment_id
                WHERE r.status <> 'COMPLETED') AS "outstandingRefunds",
            (SELECT count(*)::int FROM sandbox_payment_events e JOIN attempts a ON a.id = e.payment_id
                WHERE e.processed_at IS NULL) AS "unprocessedProviderEvents",
            (SELECT count(*)::int FROM reservation_exceptions x WHERE x.resolved_at IS NULL AND (
                EXISTS (SELECT 1 FROM parents p WHERE p.kind = x.resource_type AND p.id = x.resource_id)
                OR EXISTS (SELECT 1 FROM attempts a JOIN payment_captures c ON c.payment_id = a.id
                    WHERE x.resource_type = 'PAYMENT_CAPTURE' AND c.id = x.resource_id)
                OR EXISTS (SELECT 1 FROM attempts a JOIN refunds r ON r.payment_id = a.id
                    WHERE x.resource_type = 'SANDBOX_REFUND' AND r.id = x.resource_id)
                OR EXISTS (SELECT 1 FROM attempts a JOIN sandbox_payment_events e ON e.payment_id = a.id
                    WHERE x.resource_type = 'PAYMENT_EVENT' AND e.id = x.resource_id)
             )) AS "exceptions"
    `;
    return { ...operation, ...work, complete: Object.values(work).every(value => value === 0) };
}
