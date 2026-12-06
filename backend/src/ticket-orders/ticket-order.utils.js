import { randomUUID } from 'node:crypto';

import { AppError } from '../utils/app-error.js';


import { reservationDeadline } from '../reservations/reservation-state.js';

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

    const dueAt = reservationDeadline(now, event.start_at, event.ticket_sale_end_at, ticketType.sale_end_at);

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