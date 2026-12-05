import { AppError } from '../utils/app-error.js';

import {
    publicVisibility,
} from '../events/public-events.service.js';

import {
    runIdempotent,
} from '../services/idempotency.service.js';

import {
    issueTicket,
} from './ticket-issuance.service.js';

import {
    generateOrderNo,
    calculatePaymentDueAt,
} from './ticket-order.utils.js';

import {
    createTicketOrdersReadService,
} from './ticket-orders.read.service.js';

import {
    createTicketOrdersCancelService,
} from './ticket-orders.cancel.service.js';


// ตรวจสอบสถานะและช่วงเวลาเปิดขายตั๋ว
function checkSale(event, type, now) {

    if (type.status === 'SOLD_OUT') {

        throw new AppError(
            409,
            'TICKET_SOLD_OUT',
            'No tickets available',
        );
    }

    // เวลาเริ่มขายของงานและประเภทตั๋ว
    const starts = [
        event.ticket_sale_start_at,
        type.sale_start_at,
    ];

    // เวลาสิ้นสุดการขาย
    // ต้องไม่เกินเวลาเริ่มจัดงาน
    const ends = [
        event.ticket_sale_end_at,
        type.sale_end_at,
        event.start_at,
    ];

    if (
        event.status !== 'PUBLISHED' ||

        type.status !== 'ON_SALE' ||

        type.max_per_order < 1 ||

        starts.some(
            (date) => date && now < date,
        ) ||

        ends.some(
            (date) => date && now >= date,
        )
    ) {

        throw new AppError(
            409,
            'TICKET_SALES_NOT_OPEN',
            'Ticket sales are not open',
        );
    }
}


// ตรวจสอบสิทธิ์การจองและจำนวนตั๋วคงเหลือ
async function checkBooking(
    tx,
    userId,
    event,
    type,
    now,
) {

    const owner = {
        user_id: userId,
        event_id: event.id,
    };


    // รายการรอชำระเงินที่ยังไม่หมดเวลา
    const pending = {
        status: 'PENDING_PAYMENT',

        payment_due_at: {
            gt: now,
        },
    };


    // ตรวจสอบว่าเคยยืนยันการจองงานนี้แล้วหรือไม่
    const previous = await tx.ticket_orders.findFirst({

        where: {
            ...owner,

            OR: [
                { status: { in: ['CONFIRMED', 'REFUNDED'] } },
                { paid_at: { not: null } },
                {
                    payments_ticket_order_id_back: {
                        some: {
                            OR: [{ status: 'PAID' }, { paid_at: { not: null } }],
                        },
                    },
                },
            ],
        },

        select: {
            id: true,
        },
    });


    // ตรวจสอบว่าบัญชีนี้เคยได้รับตั๋วของงานนี้หรือไม่
    const ticket = await tx.tickets.findFirst({

        where: {
            owner_user_id: userId,
            event_id: event.id,
        },

        select: {
            id: true,
        },
    });


    // หนึ่งบัญชีมีตั๋วได้หนึ่งใบต่ออีเวนต์
    if (previous || ticket) {

        throw new AppError(
            409,
            'TICKET_ALREADY_BOOKED',
            'Ticket already booked',
        );
    }


    // ตรวจสอบรายการที่กำลังรอชำระเงิน
    const unpaid = await tx.ticket_orders.findFirst({

        where: {
            ...owner,
            ...pending,
        },

        select: {
            id: true,
        },
    });


    if (unpaid) {

        throw new AppError(
            409,
            'PENDING_ORDER_EXISTS',
            'A pending order already exists',
        );
    }


    // นับรายการที่ได้รับการยืนยันแล้ว
    // รวมกับรายการรอชำระเงินที่ยังไม่หมดเวลา
    const reserved = {

        order_relation: {

            is: {

                event_id: event.id,

                OR: [
                    {
                        status: 'CONFIRMED',
                    },

                    pending,
                ],
            },
        },
    };


    // รวมจำนวนตั๋วตามเงื่อนไข
    async function countSeats(where) {

        const result =
            await tx.ticket_order_items.aggregate({

                where,

                _sum: {
                    quantity: true,
                },
            });

        return result._sum.quantity ?? 0;
    }


    // จำนวนตั๋วที่ถูกจองแล้วของประเภทที่เลือก
    const used = await countSeats({

        ...reserved,

        ticket_type_id: type.id,
    });


    // ตรวจจำนวนผู้เข้าร่วมรวมทุกประเภทตั๋ว
    const full =
        event.max_attendees != null &&

        (await countSeats(reserved)) >=
            event.max_attendees;


    // ตรวจว่าตั๋วหมดหรืองานเต็มแล้วหรือไม่
    if (
        used >= type.quantity_total ||
        full
    ) {

        throw new AppError(
            409,
            'TICKET_SOLD_OUT',
            'No tickets available',
        );
    }
}


// สร้างคำสั่งซื้อภายใน Database Transaction
async function createOrder(
    tx,
    userId,
    body,
) {

    const eventId = BigInt(body.eventId);

    const typeId = BigInt(body.ticketTypeId);


    // ล็อกอีเวนต์ก่อนตรวจจำนวนตั๋ว
    // เพราะทุกประเภทตั๋วใช้เพดานผู้เข้าร่วมร่วมกัน
    await tx.$queryRaw`
        SELECT id
        FROM events
        WHERE id = ${eventId}
        FOR UPDATE
    `;


    // ตรวจสอบว่าอีเวนต์มีอยู่และมองเห็นแบบ Public
    const event = await tx.events.findFirst({

        where: {

            AND: [

                publicVisibility,

                {
                    id: eventId,
                },
            ],
        },

        select: {

            id: true,

            status: true,

            max_attendees: true,

            start_at: true,

            ticket_sale_start_at: true,

            ticket_sale_end_at: true,
        },
    });


    if (!event) {

        throw new AppError(
            404,
            'EVENT_NOT_FOUND',
            'Event not found',
        );
    }


    // ล็อกประเภทตั๋วที่เลือก
    await tx.$queryRaw`
        SELECT id
        FROM ticket_types
        WHERE id = ${typeId}
        AND event_id = ${eventId}
        FOR UPDATE
    `;


    // ตรวจสอบว่าประเภทตั๋วอยู่ในงานนี้จริง
    const type = await tx.ticket_types.findFirst({

        where: {

            id: typeId,

            event_id: eventId,

            status: {
                not: 'DRAFT',
            },
        },
    });


    if (!type) {

        throw new AppError(
            404,
            'TICKET_TYPE_NOT_FOUND',
            'Ticket type not found',
        );
    }


    const now = new Date();


    // ตรวจสอบสถานะและเวลาเปิดขาย
    checkSale(
        event,
        type,
        now,
    );


    // ตรวจสอบการจองซ้ำและจำนวนคงเหลือ
    await checkBooking(
        tx,
        userId,
        event,
        type,
        now,
    );


    // ใช้ราคาจากฐานข้อมูลโดยตรง
    // Prisma จะเก็บราคาในรูปแบบ Decimal
    const price = type.price;


    if (price.lt(0)) {

        throw new AppError(
            409,
            'TICKET_SALES_NOT_OPEN',
            'Invalid ticket price',
        );
    }


    // ตรวจสอบว่าเป็นตั๋วฟรีหรือไม่
    const free = price.isZero();

    const createdAt = new Date();


    // ตรวจเวลาอีกครั้งก่อนบันทึก
    checkSale(
        event,
        type,
        createdAt,
    );


    // สร้างคำสั่งซื้อ
    const order = await tx.ticket_orders.create({

        data: {

            order_no: generateOrderNo(),

            user_id: userId,

            event_id: eventId,

            status: free
                ? 'CONFIRMED'
                : 'PENDING_PAYMENT',

            subtotal: price,

            total_amount: price,

            created_at: createdAt,

            confirmed_at: free
                ? createdAt
                : null,

            paid_at: null,

            payment_due_at: free
                ? null
                : calculatePaymentDueAt(
                    createdAt,
                    event,
                    type,
                ),
        },
    });


    // สร้างรายการภายในคำสั่งซื้อ
    const item =
        await tx.ticket_order_items.create({

            data: {

                order_id: order.id,

                ticket_type_id: type.id,

                // EventHub v1 กำหนดหนึ่งใบ
                quantity: 1,

                unit_price: price,

                subtotal: price,
            },
        });


    // ตั๋วฟรีออกได้ทันที
    // ตั๋วเสียเงินรอระบบ Payment ยืนยันก่อน
    const ticket = free

        ? await issueTicket(
            tx,
            order.id,
        )

        : null;


    // จัดรูปแบบข้อมูลให้ตรงกับ API Contract
    return {

        id: String(order.id),

        orderNo: order.order_no,

        eventId: String(eventId),

        userId: String(userId),

        status: order.status,

        subtotal: Number(price),

        totalAmount: Number(price),

        paymentDueAt:
            order.payment_due_at?.toISOString() ?? null,

        items: [

            {
                id: String(item.id),

                ticketTypeId: String(type.id),

                ticketTypeName: type.name,

                quantity: 1,

                unitPrice: Number(price),

                subtotal: Number(price),
            },
        ],

        paymentId: null,
        paymentStatus: null,

        ticketId: ticket?.id ?? null,

        createdAt: order.created_at.toISOString(),

        confirmedAt:
            order.confirmed_at?.toISOString() ?? null,

        paidAt: null,

        cancelledAt: null,
    };
}


// Service หลักที่ Router จะเรียกใช้งาน
export function createTicketOrdersService({ prisma }) {

    async function createTicketOrder({
        userId,
        body,
        idempotencyKey,
    }) {

        // ใช้ระบบ Idempotency ส่วนกลาง
        // เพื่อป้องกันการสร้าง Order ซ้ำจากคำขอเดิม
        return runIdempotent({

            prisma,

            userId,

            method: 'POST',

            path: '/api/ticket-orders',

            key: idempotencyKey,

            body,

            execute: async (tx) => {

                const order = await createOrder(
                    tx,
                    BigInt(userId),
                    body,
                );

                return {

                    status: 201,

                    location:
                        `/api/ticket-orders/${order.id}`,

                    body: {
                        data: order,
                    },
                };
            },
        });
    }


        return {
        createTicketOrder,

        ...createTicketOrdersReadService({
            prisma,
        }),

        ...createTicketOrdersCancelService({
            prisma,
        }),
    };
}
