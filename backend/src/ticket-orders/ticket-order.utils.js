import { randomUUID } from 'node:crypto';

import { AppError } from '../utils/app-error.js';


// ระยะเวลาสูงสุดสำหรับชำระเงิน 15 นาที
const PAYMENT_WINDOW_MS = 15 * 60 * 1000;


// สร้างเลขอ้างอิงคำสั่งซื้อ
export function generateOrderNo() {

    return `TO-${randomUUID()}`;
}


// คำนวณเวลาสิ้นสุดการชำระเงิน
export function calculatePaymentDueAt(
    now,
    event,
    ticketType,
) {

    const deadlines = [

        new Date(
            now.getTime() + PAYMENT_WINDOW_MS,
        ),

        event.start_at,

        event.ticket_sale_end_at,

        ticketType.sale_end_at,

    ].filter(Boolean);


    // ใช้เวลาที่มาถึงก่อนที่สุด
    const dueAt = new Date(
        Math.min(
            ...deadlines.map(
                (date) => date.getTime(),
            ),
        ),
    );


    if (
        !Number.isFinite(dueAt.getTime()) ||
        dueAt <= now
    ) {

        throw new AppError(
            409,
            'TICKET_SALES_NOT_OPEN',
            'Ticket sales are not open',
        );
    }


    return dueAt;
}