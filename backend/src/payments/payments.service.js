import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { runIdempotent } from '../services/idempotency.service.js';
import { matchingDeadline, paymentEvidence } from '../reservations/reservation-state.js';
import { checkParentEntitlement, lockPaymentParent, satang } from './payment-parent.js';
import { createPaymentIntent, sandboxReference } from './sandbox-provider.js';
import { sandboxProvider } from './sandbox-config.js';

const orderedRefunds = { orderBy: [{ created_at: 'desc' }, { id: 'desc' }] };
const organizer = { select: { organizer_profile_relation: { select: { user_id: true } }, status: true, start_at: true } };
export const paymentIncludes = {
    sandbox_intent: true,
    captures: { orderBy: { id: 'asc' } },
    refunds_payment_id_back: orderedRefunds,
    sandbox_events: { where: { kind: 'CAPTURED', processed_at: null }, take: 1, select: { id: true } },
    vendor_application_relation: { include: {
        event_relation: organizer, vendor_profile_relation: { select: { user_id: true } },
        booths_held_by_application_id_back: true,
    } },
    ticket_order_relation: { include: { event_relation: organizer } },
};

const unavailable = () => new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Payment sandbox is unavailable');
const notFound = () => new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');

function readScope(payment, userId, role) {
    const order = payment.ticket_order_relation;
    const app = payment.vendor_application_relation;
    if (Boolean(order) === Boolean(app)) return null;
    const event = (order ?? app).event_relation;
    const actor = BigInt(userId);
    const parentPayer = order?.user_id ?? app.vendor_profile_relation.user_id;
    if (actor === payment.payer_user_id && actor === parentPayer
        && role === (order ? 'VISITOR' : 'VENDOR')) return 'payer';
    return role === 'ORGANIZER' && actor === event.organizer_profile_relation?.user_id ? 'organizer' : null;
}

export function formatRefundDto(row) {
    return {
        id: String(row.id), paymentId: String(row.payment_id), refundNo: row.refund_no,
        captureId: row.capture_id == null ? null : String(row.capture_id),
        mode: row.capture_id == null ? 'historical' : 'sandbox',
        amount: Number(row.amount), currency: 'THB', reason: row.reason, status: row.status,
        effect: row.effect ?? 'NONE', effectAppliedAt: row.effect_applied_at?.toISOString() ?? null,
        requestedAt: row.requested_at.toISOString(), processingAt: row.processing_at?.toISOString() ?? null,
        completedAt: row.completed_at?.toISOString() ?? null, failedAt: row.failed_at?.toISOString() ?? null,
    };
}

export function formatPaymentDto(payment, scope, config, now) {
    const order = payment.ticket_order_relation;
    const app = payment.vendor_application_relation;
    const parent = order ?? app;
    const deadline = order ? order.payment_due_at : matchingDeadline(app, app.booths_held_by_application_id_back);
    const event = parent.event_relation;
    const intent = payment.sandbox_intent;
    const authoritativeAmount = satang(order?.total_amount ?? app?.amount_snapshot);
    const claimed = intent?.status === 'CAPTURED' && (!payment.captures.length || payment.sandbox_events.length > 0);
    const unresolved = Boolean(claimed || payment.captures.some(row => ['PENDING', 'REVIEW'].includes(row.outcome)));
    const locallyExpired = payment.status === 'PENDING' && !payment.paid_at && payment.qr_expires_at <= now
        && payment.qr_expires_at !== null && (payment.sandbox ? intent && !unresolved : !payment.provider_reference);
    const status = payment.status === 'PENDING' && intent?.status === 'FAILED' ? 'FAILED'
        : locallyExpired ? 'EXPIRED' : payment.status;
    const liveParent = parent.status === 'PENDING_PAYMENT' && deadline > now && event.start_at > now
        && (event.status === 'PUBLISHED' || (app && event.status === 'VENDOR_OPEN'));
    const eligible = config && scope === 'payer' && status === 'PENDING' && payment.sandbox && intent?.status === 'PENDING'
        && liveParent && !unresolved && intent.expires_at > now && authoritativeAmount === intent.amount_satang
        && satang(payment.amount) === intent.amount_satang;
    return {
        id: String(payment.id), paymentNo: payment.payment_no, provider: payment.sandbox ? sandboxProvider : null,
        mode: payment.sandbox ? 'sandbox' : 'historical',
        vendorApplicationId: payment.vendor_application_id == null ? null : String(payment.vendor_application_id),
        ticketOrderId: payment.ticket_order_id == null ? null : String(payment.ticket_order_id),
        amount: Number(payment.amount), currency: 'THB', method: payment.method, status,
        qrPayload: eligible ? payment.qr_payload : null, qrExpiresAt: payment.qr_expires_at?.toISOString() ?? null,
        paidAt: payment.paid_at?.toISOString() ?? null, failedAt: payment.failed_at?.toISOString() ?? null,
        createdAt: payment.created_at.toISOString(), updatedAt: payment.updated_at.toISOString(),
        fulfillment: payment.captures.some(row => row.outcome === 'FULFILLED') ? 'FULFILLED'
            : payment.captures.some(row => row.outcome === 'REVIEW') ? 'REVIEW'
            : payment.captures.some(row => row.outcome === 'COMPENSATE') ? 'COMPENSATION'
            : unresolved ? 'PROCESSING' : null,
        canRetry: Boolean(config && scope === 'payer' && liveParent && payment.sandbox && !unresolved
            && (['EXPIRED', 'FAILED'].includes(status) || (payment.captures.length && payment.captures.every(row => row.outcome === 'COMPENSATE')))),
        captures: payment.captures.map(row => ({
            id: String(row.id), amount: Number(row.amount_satang) / 100, currency: row.currency,
            outcome: row.outcome, reason: row.reason, occurredAt: row.occurred_at.toISOString(),
        })),
        refunds: payment.refunds_payment_id_back.map(formatRefundDto),
    };
}

export function createPaymentsService({ prisma, config = null, hostedFinanceGuard }) {
    async function getPaymentById({ userId, role, paymentId, allowQr = true }) {
        const payment = await prisma.payments.findUnique({ where: { id: BigInt(paymentId) }, include: paymentIncludes });
        const scope = payment && readScope(payment, userId, role);
        if (!scope) throw notFound();
        return { data: formatPaymentDto(payment, scope, allowQr ? config : null, new Date()) };
    }

    async function getRefundById({ userId, role, refundId }) {
        const refund = await prisma.refunds.findUnique({
            where: { id: BigInt(refundId) }, include: { payment_relation: { include: paymentIncludes } },
        });
        if (!refund || !readScope(refund.payment_relation, userId, role)) {
            throw new AppError(404, 'REFUND_NOT_FOUND', 'Refund not found');
        }
        return { data: formatRefundDto(refund) };
    }

    async function createPayment({ userId, role, body, idempotencyKey }) {
        if (!config) throw unavailable();
        const actor = BigInt(userId);
        const ticket = body.ticketOrderId != null;
        if (ticket === (body.vendorApplicationId != null) || role !== (ticket ? 'VISITOR' : 'VENDOR')) {
            throw new AppError(403, 'FORBIDDEN', 'This role cannot pay for the specified reservation');
        }
        const ids = ticket ? { ticket_order_id: BigInt(body.ticketOrderId) } : { vendor_application_id: BigInt(body.vendorApplicationId) };

        const result = await runIdempotent({
            prisma, userId: actor, method: 'POST', path: '/api/payments', key: idempotencyKey, body,
            authorizeReplay: async (tx, previous) => {
                const payment = await tx.payments.findUnique({ where: { id: BigInt(previous.data.id) }, include: paymentIncludes });
                if (!payment || readScope(payment, actor, role) !== 'payer') throw notFound();
            },
            execute: async tx => {
                await hostedFinanceGuard?.(tx);
                const parent = await lockPaymentParent(tx, ids, actor);
                if (!parent) throw new AppError(404, ticket ? 'ORDER_NOT_FOUND' : 'APPLICATION_NOT_FOUND', 'Reservation not found');
                const account = await tx.users.findFirst({ where: { id: actor, role, account_status: 'ACTIVE' }, select: { id: true } });
                if (!account) throw new AppError(403, 'FORBIDDEN', 'Account is not eligible');
                if (ticket && parent.row.total_amount.isZero()) {
                    throw new AppError(409, 'PAYMENT_NOT_REQUIRED', 'This order does not require payment');
                }
                const reason = await checkParentEntitlement(tx, parent, new Date());
                if (reason) throw new AppError(409, reason, 'Reservation cannot be paid');
                const pending = await tx.payments.findFirst({
                    where: { ...ids, sandbox: true, status: 'PENDING' }, include: { sandbox_intent: true },
                });
                const blocking = await tx.payments.findFirst({
                    where: { ...ids, OR: [
                        ...paymentEvidence.OR, { payer_user_id: { not: actor } },
                        { amount: { not: ticket ? parent.row.total_amount : parent.row.amount_snapshot } },
                        { sandbox: false, status: 'PENDING', OR: [{ qr_expires_at: null }, { qr_expires_at: { gt: new Date() } }] },
                    ] }, select: { id: true },
                });
                const now = new Date();
                if (parent.deadline <= now) throw new AppError(409, 'RESERVATION_EXPIRED', 'Reservation has expired');
                if (pending && blocking?.id === pending.id && pending.sandbox_intent?.status === 'CAPTURED') {
                    return { status: 202, body: { data: { id: String(pending.id) } } };
                }
                if (blocking) throw new AppError(409, 'PAYMENT_REVIEW_REQUIRED', 'Existing payment needs reconciliation');
                if (pending?.sandbox_intent?.status === 'PENDING' && pending.qr_expires_at > now) {
                    return { status: 200, body: { data: { id: String(pending.id) } } };
                }
                if (pending) {
                    const status = pending.sandbox_intent.status === 'FAILED' ? 'FAILED' : 'EXPIRED';
                    await tx.sandbox_payment_intents.updateMany({
                        where: { payment_id: pending.id, status: 'PENDING' }, data: { status: 'EXPIRED' },
                    });
                    await tx.payments.update({ where: { id: pending.id }, data: {
                        status, updated_at: now, ...(status === 'FAILED' && { failed_at: now }),
                    } });
                }
                const reference = sandboxReference('pi');
                const payment = await tx.payments.create({ data: {
                    ...ids, payer_user_id: actor, sandbox: true, payment_no: `PAY-SBX-${randomUUID()}`,
                    amount: ticket ? parent.row.total_amount : parent.row.amount_snapshot, provider_reference: reference,
                    qr_payload: `EVENTHUB-SANDBOX:${reference}`,
                    qr_expires_at: new Date(Math.min(+parent.deadline, +now + config.qrLifetimeMs)),
                } });
                await createPaymentIntent(tx, payment);
                return { status: 201, location: `/api/payments/${payment.id}`, body: { data: { id: String(payment.id) } } };
            },
        });

        // Idempotency stores only the identity. A replay cannot return an old QR or account data.
        return { ...result, body: await getPaymentById({ userId, role, paymentId: result.body.data.id }) };
    }

    return { sandboxEnabled: Boolean(config), createPayment, getPaymentById, getRefundById };
}
