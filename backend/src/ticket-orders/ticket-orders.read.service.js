import { readBookingReceipt } from '../services/idempotency.service.js';
import { lockEvent } from '../reservations/reservation-locks.js';
import { orderEvidence, pendingTicketCapacity } from '../reservations/reservation-state.js';
import { AppError } from '../utils/app-error.js';
import { readSandboxEvidence, sandboxEvidence, summarizePayments } from '../payments/payment-summary.js';


// เลือกข้อมูลที่ใช้แสดงประวัติและรายละเอียดคำสั่งซื้อ
const orderSelect = {

    id: true,
    order_no: true,
    user_id: true,
    event_id: true,
    status: true,

    subtotal: true,
    total_amount: true,

    payment_due_at: true,
    created_at: true,
    confirmed_at: true,
    paid_at: true,
    cancelled_at: true,
    sandbox_fulfillment: { select: { refund: { select: { id: true, status: true, effect: true } } } },

    event_relation: {
        select: {
            title: true,
            status: true,
            slug: true,
            cover_image_url: true,
            venue_name: true,
            start_at: true,
            end_at: true,
        },
    },

    ticket_order_items_order_id_back: {

        orderBy: {
            id: 'asc',
        },

        select: {
            id: true,
            ticket_type_id: true,
            quantity: true,
            unit_price: true,
            subtotal: true,

            ticket_type_relation: {
                select: {
                    name: true,
                },
            },

            tickets_order_item_id_back: {
                orderBy: {
                    id: 'asc',
                },

                select: {
                    id: true,
                    owner_user_id: true,
                    admission_suspended_at: true,
                },
            },
        },
    },

    payments_ticket_order_id_back: {

        orderBy: [
            { created_at: 'desc' },
            { id: 'desc' },
        ],

        select: {
            id: true,
            status: true,
            payer_user_id: true,
            vendor_application_id: true,
            paid_at: true,
            provider_reference: true,
            qr_expires_at: true,
            ...readSandboxEvidence,
        },
    },
};


// แปลงวันที่เป็น ISO String
function toDate(value) {

    return value?.toISOString() ?? null;
}


// ตรวจสอบว่าคำสั่งซื้อหมดเวลาชำระเงินแล้วหรือไม่
function getOrderStatus(order, now) {

    if (
        order.status === 'PENDING_PAYMENT' &&
        (!order.payment_due_at || order.payment_due_at <= now)
    ) {
        return 'EXPIRED';
    }

    return order.status;
}


// จัดรูปแบบข้อมูลให้ Frontend ใช้งาน
function toOrderResponse(order, now) {

    const items =
        order.ticket_order_items_order_id_back;

    const ticket = items
        .flatMap(
            (item) => item.tickets_order_item_id_back,
        )
        .find(
            (item) => item.owner_user_id === order.user_id,
        );
    const status = getOrderStatus(order, now);
    const attempts = order.payments_ticket_order_id_back;
    const owned = attempts.filter(row => row.payer_user_id === order.user_id && row.vendor_application_id === null);
    const { paymentId, paymentStatus, compensationPaymentIds } = summarizePayments(owned, now, status === 'EXPIRED');

    return {

        id: String(order.id),

        orderNo: order.order_no,

        userId: String(order.user_id),

        eventId: String(order.event_id),

        eventTitle: order.event_relation.title,

        eventSlug: order.event_relation.slug,

        coverImageUrl:
            order.event_relation.cover_image_url,

        venueName:
            order.event_relation.venue_name,

        startAt:
            toDate(order.event_relation.start_at),

        endAt:
            toDate(order.event_relation.end_at),

        status,

        subtotal: Number(order.subtotal),

        totalAmount: Number(order.total_amount),

        paymentDueAt: toDate(order.payment_due_at),

        paymentId, paymentStatus, compensationPaymentIds,
        eventStatus: order.event_relation.status,
        admissionSuspended: Boolean(ticket?.admission_suspended_at || order.event_relation.status === 'CANCELLED'),
        refundId: order.sandbox_fulfillment?.refund ? String(order.sandbox_fulfillment.refund.id) : null,
        refundStatus: order.sandbox_fulfillment?.refund?.status ?? null,
        canCancel: order.event_relation.status !== 'CANCELLED' && status === 'PENDING_PAYMENT' && !order.paid_at && !ticket && owned.length === attempts.length
            && !owned.some(row => sandboxEvidence(row) || (!row.sandbox && (row.status === 'PAID' || row.paid_at || row.provider_reference))),

        ticketId: ticket
            ? String(ticket.id)
            : null,

        items: items.map((item) => ({

            id: String(item.id),

            ticketTypeId:
                String(item.ticket_type_id),

            ticketTypeName:
                item.ticket_type_relation.name,

            quantity: item.quantity,

            unitPrice: Number(item.unit_price),

            subtotal: Number(item.subtotal),

        })),

        createdAt: toDate(order.created_at),

        confirmedAt: toDate(order.confirmed_at),

        paidAt: toDate(order.paid_at),

        cancelledAt: toDate(order.cancelled_at),
    };
}


// สร้างเงื่อนไขค้นหาคำสั่งซื้อ
function buildOrderWhere(userId, query, now) {

    const where = {

        // ใช้ ID จากบัญชีที่ผ่านการตรวจสอบแล้ว
        user_id: BigInt(userId),
    };

    if (query.eventId) {

        where.event_id = BigInt(query.eventId);
    }


    // รวมรายการรอชำระเงินที่หมดเวลาแล้ว
    if (query.status === 'EXPIRED') {

        where.OR = [
            {
                status: 'EXPIRED',
            },
            {
                status: 'PENDING_PAYMENT',

                OR: [
                    { payment_due_at: null },
                    { payment_due_at: { lte: now } },
                ],
            },
        ];

    } else if (query.status === 'PENDING_PAYMENT') {

        where.status = 'PENDING_PAYMENT';

        where.payment_due_at = { gt: now };

    } else if (query.status) {

        where.status = query.status;
    }

    return where;
}


export function createTicketOrdersReadService({ prisma }) {

    // ดูประวัติคำสั่งซื้อทั้งหมดของตัวเอง
    async function listMyTicketOrders({
        userId,
        query,
    }) {

        const {
            page = 1,
            pageSize = 20,
        } = query;

        const now = new Date();

        const where = buildOrderWhere(
            userId,
            query,
            now,
        );

        const skip = (page - 1) * pageSize;

        return prisma.$transaction(async (tx) => {

            const totalItems =
                await tx.ticket_orders.count({
                    where,
                });

            const orders = skip >= totalItems
                ? []
                : await tx.ticket_orders.findMany({

                    where,

                    select: orderSelect,

                    orderBy: [
                        { created_at: 'desc' },
                        { id: 'desc' },
                    ],

                    skip,

                    take: pageSize,
                });

            return {

                data: orders.map(
                    (order) => toOrderResponse(order, now),
                ),

                meta: {
                    page,
                    pageSize,
                    totalItems,

                    totalPages: Math.ceil(
                        totalItems / pageSize,
                    ),
                },
            };

        }, {
            isolationLevel: 'RepeatableRead',
        });
    }


    function recoverBooking({ userId, idempotencyKey, body }) {
        return prisma.$transaction(async tx => {
            const orderId = await readBookingReceipt(tx, userId, idempotencyKey, body);
            const scope = { user_id: BigInt(userId), event_id: BigInt(body.eventId) };
            if (orderId) {
                const exact = await tx.ticket_orders.findFirst({ where: {
                    ...scope, id: BigInt(orderId),
                    ticket_order_items_order_id_back: { some: { ticket_type_id: BigInt(body.ticketTypeId) } },
                }, select: { id: true } });
                return { data: exact ? { outcome: 'EXACT', orderId: String(exact.id) } : { outcome: 'UNRESOLVED' } };
            }

            // The receipt may be past its retention window. Reconcile every type in the event,
            // under the same Event lock as checkout before reporting that a fresh intent is safe.
            if (!await lockEvent(tx, scope.event_id)) return { data: { outcome: 'UNRESOLVED' } };
            const sort = [{ created_at: 'desc' }, { id: 'desc' }];
            const current = await tx.ticket_orders.findFirst({ where: {
                ...scope, OR: [{ status: { in: ['CONFIRMED', 'REFUNDED'] } },
                    ...orderEvidence.OR, pendingTicketCapacity(new Date())],
            }, orderBy: sort, select: { id: true } });
            if (current) return { data: { outcome: 'HISTORY', orderId: String(current.id) } };
            const previous = await tx.ticket_orders.findFirst({ where: scope, orderBy: sort, select: { id: true } });
            if (previous) return { data: { outcome: 'HISTORY', orderId: String(previous.id) } };
            const ticket = await tx.tickets.findFirst({
                where: { owner_user_id: scope.user_id, event_id: scope.event_id }, select: { id: true },
            });
            return { data: { outcome: ticket ? 'UNRESOLVED' : 'NO_ORDER' } };
        });
    }


    // ดูรายละเอียดคำสั่งซื้อเฉพาะของเจ้าของบัญชี
    async function getMyTicketOrder({
        userId,
        orderId,
    }) {

        const order =
            await prisma.ticket_orders.findFirst({

                where: {
                    id: BigInt(orderId),
                    user_id: BigInt(userId),
                },

                select: orderSelect,
            });

        if (!order) {

            throw new AppError(
                404,
                'ORDER_NOT_FOUND',
                'Ticket order was not found',
            );
        }

        return {
            data: toOrderResponse(order, new Date()),
        };
    }


    return {
        listMyTicketOrders,
        recoverBooking,
        getMyTicketOrder,
    };
}
