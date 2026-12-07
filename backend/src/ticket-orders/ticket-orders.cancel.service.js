import { AppError } from '../utils/app-error.js';
import { runIdempotent } from '../services/idempotency.service.js';
import { lockTicketOrder } from '../reservations/reservation-locks.js';
import { finishTicketOrder } from '../reservations/reservation-transitions.js';
import { createTicketOrdersReadService } from './ticket-orders.read.service.js';

async function cancelOrder(tx, userId, orderId) {
    const order = await lockTicketOrder(tx, orderId, userId);
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Ticket order was not found');

    const readService = createTicketOrdersReadService({ prisma: tx });
    if (order.status === 'EXPIRED') {
        throw new AppError(409, 'RESERVATION_EXPIRED', 'The ticket reservation has expired');
    }
    if (order.status === 'CANCELLED') return readService.getMyTicketOrder({ userId, orderId });
    if (order.status !== 'PENDING_PAYMENT' || order.paid_at || order.confirmed_at) {
        throw new AppError(409, 'INVALID_STATE', 'This ticket order cannot be cancelled');
    }

    const result = await finishTicketOrder(tx, order, { cancel: true });
    if (result.outcome === 'DEADLINE_PASSED') {
        throw new AppError(409, 'RESERVATION_EXPIRED', 'The ticket reservation has expired');
    }
    if (result.outcome !== 'CANCELLED') {
        throw new AppError(409, 'INVALID_STATE', 'This ticket order cannot be cancelled');
    }
    return readService.getMyTicketOrder({ userId, orderId });
}

export function createTicketOrdersCancelService({
    prisma,
}) {

    async function cancelTicketOrder({
        userId,
        orderId,
        idempotencyKey,
    }) {

        const normalizedOrderId = String(
            BigInt(orderId),
        );

        return runIdempotent({

            prisma,

            userId,

            method: 'POST',

            path:
                `/api/ticket-orders/${normalizedOrderId}/cancel`,

            key: idempotencyKey,

            body: {},
            authorizeReplay: tx => createTicketOrdersReadService({ prisma: tx }).getMyTicketOrder({ userId, orderId }),

            execute: async (tx) => {

                const result = await cancelOrder(
                    tx,
                    BigInt(userId),
                    BigInt(orderId),
                );

                return {
                    status: 200,
                    body: result,
                };
            },
        });
    }

    return {
        cancelTicketOrder,
    };
}
