import { AppError } from '../utils/app-error.js';

import {
    runIdempotent,
} from '../services/idempotency.service.js';

import {
    createTicketOrdersReadService,
} from './ticket-orders.read.service.js';


// ตรวจสอบและยกเลิกคำสั่งซื้อภายใน Transaction
async function cancelOrder(
    tx,
    userId,
    orderId,
) {

    // ล็อกคำสั่งซื้อก่อนตรวจสถานะ
    // ฝั่ง Payment ต้องล็อก Order เดียวกันก่อนยืนยันการชำระเงิน
    const rows = await tx.$queryRaw`
        SELECT id
        FROM ticket_orders
        WHERE id = ${orderId}
          AND user_id = ${userId}
        FOR UPDATE
    `;

    if (rows.length === 0) {

        throw new AppError(
            404,
            'ORDER_NOT_FOUND',
            'Ticket order was not found',
        );
    }


    // อ่านข้อมูลหลังจากได้ Lock แล้ว
    const order = await tx.ticket_orders.findFirst({

        where: {
            id: orderId,
            user_id: userId,
        },

        select: {
            id: true,
            status: true,
            paid_at: true,
            confirmed_at: true,
            payment_due_at: true,
        },
    });


    if (!order) {

        throw new AppError(
            404,
            'ORDER_NOT_FOUND',
            'Ticket order was not found',
        );
    }


    // ใช้ Service สำหรับอ่านข้อมูลเดิม
    // โดยส่ง Transaction Client เข้าไปแทน Prisma Client หลัก
    const readService =
        createTicketOrdersReadService({
            prisma: tx,
        });


    // หากยกเลิกไปแล้ว คืนข้อมูลเดิมได้เลย
    if (order.status === 'CANCELLED') {

        return readService.getMyTicketOrder({
            userId,
            orderId,
        });
    }


    // ตรวจสอบว่าหมดเวลาชำระเงินแล้วหรือไม่
    if (order.status === 'EXPIRED') {

        throw new AppError(
            409,
            'RESERVATION_EXPIRED',
            'The ticket reservation has expired',
        );
    }


    // ยกเลิกได้เฉพาะคำสั่งซื้อที่ยังรอชำระเงิน
    if (
        order.status !== 'PENDING_PAYMENT' ||
        order.paid_at ||
        order.confirmed_at
    ) {

        throw new AppError(
            409,
            'INVALID_STATE',
            'This ticket order cannot be cancelled',
        );
    }


    // ล็อกรายการ Payment ที่เกี่ยวข้อง
    await tx.$queryRaw`
        SELECT id
        FROM payments
        WHERE ticket_order_id = ${orderId}
        ORDER BY id
        FOR UPDATE
    `;


    // ตรวจสอบซ้ำว่าไม่มี Payment ที่ชำระสำเร็จแล้ว
    const paidPayment = await tx.payments.findFirst({

        where: {
            ticket_order_id: orderId,

            OR: [
                {
                    status: 'PAID',
                },
                {
                    paid_at: {
                        not: null,
                    },
                },
            ],
        },

        select: {
            id: true,
        },
    });


    if (paidPayment) {

        throw new AppError(
            409,
            'INVALID_STATE',
            'This ticket order has already been paid',
        );
    }


    // ตรวจเวลาหลังจากได้ Lock ที่จำเป็นทั้งหมดแล้ว
    const now = new Date();

    if (
        !order.payment_due_at ||
        order.payment_due_at <= now
    ) {

        throw new AppError(
            409,
            'RESERVATION_EXPIRED',
            'The ticket reservation has expired',
        );
    }


    // ยกเลิก Payment ที่ยังรอชำระในฐานข้อมูล
    // หากใช้ผู้ให้บริการชำระเงินจริง ต้องเชื่อมขั้นตอน
    // ยกเลิกหรือจัดการยอดที่เข้ามาภายหลังกับ Payment Service ด้วย
    await tx.payments.updateMany({

        where: {
            ticket_order_id: orderId,
            status: 'PENDING',

            vendor_application_id: null,
        },

        data: {
            status: 'CANCELLED',
            updated_at: now,
        },
    });


    // เปลี่ยนสถานะคำสั่งซื้อ
    const result = await tx.ticket_orders.updateMany({

        where: {
            id: orderId,
            user_id: userId,

            status: 'PENDING_PAYMENT',

            paid_at: null,
            confirmed_at: null,

            payment_due_at: {
                gt: now,
            },
        },

        data: {
            status: 'CANCELLED',

            cancelled_at: now,
        },
    });


    // หากสถานะเปลี่ยนไปก่อนดำเนินการสำเร็จ
    // ให้ Rollback ทั้ง Transaction
    if (result.count !== 1) {

        throw new AppError(
            409,
            'INVALID_STATE',
            'The ticket order could not be cancelled',
        );
    }


    // คืนข้อมูลคำสั่งซื้อในรูปแบบเดียวกับ GET Detail
    return readService.getMyTicketOrder({
        userId,
        orderId,
    });
}


// Service ที่ Router จะเรียกใช้งาน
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