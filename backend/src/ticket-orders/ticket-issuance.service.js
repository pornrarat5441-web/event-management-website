import {
    randomBytes,
    randomUUID,
} from 'node:crypto';

import { AppError } from '../utils/app-error.js';


// สร้างเลขอ้างอิงตั๋ว
function generateTicketCode() {

    return `TK-${randomUUID()}`;
}


// สร้างค่าสำหรับนำไปสร้าง QR Code เข้างาน
function generateQrToken() {

    return randomBytes(32).toString('hex');
}


// ออกตั๋วหลังจากคำสั่งซื้อได้รับการยืนยันแล้ว
// ใช้ร่วมกันทั้งตั๋วฟรีและตั๋วเสียเงิน
// ต้องเรียกภายใน Database Transaction
export async function issueTicket(tx, orderId) {

    const id = BigInt(orderId);

    // ล็อก Order เพื่อป้องกันการออกตั๋วพร้อมกัน
    const lockedOrders = await tx.$queryRaw`
        SELECT id
        FROM ticket_orders
        WHERE id = ${id}
        FOR UPDATE
    `;

    if (lockedOrders.length === 0) {

        throw new AppError(
            404,
            'ORDER_NOT_FOUND',
            'Ticket order not found',
        );
    }


    // ดึงข้อมูลคำสั่งซื้อ เจ้าของ และรายการตั๋ว
    const order = await tx.ticket_orders.findUnique({
        where: {
            id,
        },

        select: {
            id: true,
            user_id: true,
            event_id: true,
            status: true,

            user_relation: {
                select: {
                    first_name: true,
                    last_name: true,
                    email: true,
                },
            },

            event_relation: {
                select: {
                    title: true,
                },
            },

            ticket_order_items_order_id_back: {
                select: {
                    id: true,
                    quantity: true,
                },
            },
        },
    });


    if (!order) {

        throw new AppError(
            404,
            'ORDER_NOT_FOUND',
            'Ticket order not found',
        );
    }


    // ออกตั๋วได้เฉพาะ Order ที่ยืนยันแล้ว
    if (order.status !== 'CONFIRMED') {

        throw new AppError(
            409,
            'INVALID_STATE',
            'Ticket order is not confirmed',
        );
    }


    const items =
        order.ticket_order_items_order_id_back;


    // EventHub v1 รองรับหนึ่งรายการและหนึ่งใบต่อ Order
    if (
        items.length !== 1 ||
        items[0].quantity !== 1
    ) {

        throw new AppError(
            409,
            'INVALID_STATE',
            'Invalid ticket order items',
        );
    }


    const item = items[0];


    // ตรวจว่าคำสั่งซื้อนี้เคยออกตั๋วแล้วหรือยัง
    const existingTicket = await tx.tickets.findFirst({
        where: {
            order_item_id: item.id,
        },

        select: {
            id: true,
            ticket_code: true,
            status: true,
        },
    });


    // หากเคยออกแล้ว ให้คืนตั๋วเดิม
    if (existingTicket) {

        return {
            id: String(existingTicket.id),
            ticketCode: existingTicket.ticket_code,
            status: existingTicket.status,
        };
    }


    const user = order.user_relation;


    // บันทึกข้อมูลตั๋ว
    const ticket = await tx.tickets.create({
        data: {

            ticket_code: generateTicketCode(),

            order_item_id: item.id,

            event_id: order.event_id,

            owner_user_id: order.user_id,

            attendee_name:
                `${user.first_name} ${user.last_name}`,

            attendee_email: user.email,

            qr_token: generateQrToken(),

            status: 'ACTIVE',
        },

        select: {
            id: true,
            ticket_code: true,
            status: true,
        },
    });


    // แจ้งเตือนผู้ใช้เมื่อได้รับตั๋ว
    await tx.notifications.create({
        data: {

            user_id: order.user_id,

            type: 'TICKET',

            title: 'ได้รับตั๋วเข้าร่วมงานแล้ว',

            message:
                `คุณได้รับตั๋วสำหรับงาน ${order.event_relation.title}`,

            related_event_id: order.event_id,

            related_ticket_order_id: order.id,
        },
    });


    return {
        id: String(ticket.id),
        ticketCode: ticket.ticket_code,
        status: ticket.status,
    };
}