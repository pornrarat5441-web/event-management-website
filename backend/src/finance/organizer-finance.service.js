import { AppError } from '../utils/app-error.js';
import { formatPaymentDto, formatRefundDto, paymentIncludes } from '../payments/payments.service.js';
import { eventPayments, formatPayout, inspectSettlement, settlementSummary, thb } from './settlement.service.js';

export function createOrganizerFinanceService(prisma) {
    async function scoped(userId, eventId, read) {
        return prisma.$transaction(async tx => {
            const event = await tx.events.findFirst({ where: {
                id: BigInt(eventId), organizer_profile_relation: { user_id: BigInt(userId),
                    user_relation: { role: 'ORGANIZER', account_status: 'ACTIVE' } },
            } });
            if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
            return read(tx, event);
        }, { isolationLevel: 'RepeatableRead', timeout: 10_000 });
    }

    function list(userId, eventId, kind, { page, pageSize, status }) {
        return scoped(userId, eventId, async (tx, event) => {
            const payments = eventPayments(event.id);
            const filter = status ? { status } : {};
            const options = { skip: (page - 1) * pageSize, take: pageSize, orderBy: [{ created_at: 'desc' }, { id: 'desc' }] };
            let data;
            let totalItems;
            if (kind === 'payments') {
                const where = { ...payments, ...filter };
                totalItems = await tx.payments.count({ where });
                const rows = await tx.payments.findMany({ where, ...options, include: paymentIncludes });
                const now = new Date();
                data = rows.map(row => {
                    const payment = formatPaymentDto(row, 'organizer', null, now);
                    return { ...payment, effectiveStatus: payment.status, status: row.status };
                });
            } else if (kind === 'refunds') {
                const where = { payment_relation: payments, ...filter };
                totalItems = await tx.refunds.count({ where });
                const rows = await tx.refunds.findMany({ where, ...options });
                data = rows.map(formatRefundDto);
            } else {
                const where = { event_id: event.id, organizer_profile_id: event.organizer_profile_id, ...filter };
                totalItems = await tx.payouts.count({ where });
                const rows = await tx.payouts.findMany({ where, ...options });
                data = rows.map(formatPayout);
            }
            const state = await inspectSettlement(tx, event);
            state.lastPayouts = state.lastPayouts.filter(payout => payout.organizer_profile_id === event.organizer_profile_id);
            return {
                data, meta: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) },
                summary: settlementSummary(state),
            };
        });
    }

    function detail(userId, eventId, payoutId, { page = 1, pageSize = 20 } = {}) {
        return scoped(userId, eventId, async (tx, event) => {
            const row = await tx.payouts.findFirst({ where: {
                id: BigInt(payoutId), event_id: event.id, organizer_profile_id: event.organizer_profile_id,
            } });
            if (!row) throw new AppError(404, 'PAYOUT_NOT_FOUND', 'Payout not found');
            const rows = await tx.payout_capture_allocations.findMany({
                where: { payout_id: row.id }, orderBy: { id: 'asc' }, skip: (page - 1) * pageSize, take: pageSize,
                include: { capture: { select: { payment_id: true, outcome: true } } },
            });
            const allocationCount = await tx.payout_capture_allocations.count({ where: { payout_id: row.id } });
            return { data: { ...formatPayout(row), allocationCount,
                allocationMeta: { page, pageSize, totalItems: allocationCount, totalPages: Math.ceil(allocationCount / pageSize) },
                allocations: rows.map(item => ({
                captureId: String(item.capture_id), paymentId: String(item.capture.payment_id), outcome: item.capture.outcome,
                grossAmount: thb(item.gross_satang), refundAmount: thb(item.refund_satang),
                releasedAt: item.released_at?.toISOString() ?? null,
            })) } };
        });
    }
    return { list, detail };
}
