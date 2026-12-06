// ตัวกลางสำหรับเรียก API จัดการคำสั่งซื้อตั๋วของ Visitor

export async function createTicketOrder(
    authenticatedFetch,
    {
        eventId,
        ticketTypeId,
        idempotencyKey,
        signal,
    },
) {
    const response = await authenticatedFetch(
        '/api/ticket-orders',
        {
            method: 'POST',
            signal,

            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': idempotencyKey,
            },

            body: JSON.stringify({
                eventId: String(eventId),
                ticketTypeId: String(ticketTypeId),
            }),
        },
    );

    const result = await response.json().catch(() => null);

    if (!response.ok) {
        const messages = {
            401: 'กรุณาเข้าสู่ระบบอีกครั้ง',
            403: 'บัญชีนี้ไม่มีสิทธิ์จองตั๋ว',
            404: 'ไม่พบอีเวนต์หรือประเภทตั๋ว',
            409: 'ไม่สามารถจองตั๋วนี้ได้ กรุณาตรวจสอบคำสั่งซื้อเดิม',
            422: 'ข้อมูลการจองไม่ถูกต้อง',
            429: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่',
        };

        const code = result?.error;
        const reasons = {
            REQUEST_IN_PROGRESS: 'ระบบกำลังตรวจสอบคำขอนี้ กรุณารอสักครู่แล้วตรวจสอบอีกครั้ง',
            TICKET_SALES_NOT_OPEN: 'อีเวนต์หรือประเภทตั๋วนี้ปิดรับจองแล้ว',
            TICKET_SOLD_OUT: 'ตั๋วประเภทนี้เต็มแล้ว',
            TICKET_ALREADY_BOOKED: 'บัญชีนี้มีประวัติตั๋วสำหรับอีเวนต์นี้แล้ว',
            PENDING_ORDER_EXISTS: 'มีคำสั่งซื้อที่รอชำระอยู่',
        };
        const error = new Error(
            reasons[code] || messages[response.status] ||
            'ยังไม่สามารถยืนยันผลการจองได้ กรุณาลองอีกครั้ง',
        );

        error.status = response.status;
        error.code = result?.error;
        error.details = result?.details;
        error.retryAfter = response.headers.get('Retry-After');

        throw error;
    }

    const order = result?.data;

    if (
        !order?.id || !order?.orderNo ||
        !order?.status ||
        typeof order.totalAmount !== 'number'
    ) {
        throw new Error('ไม่สามารถอ่านผลการสร้างคำสั่งซื้อได้');
    }

    return order;
}

export async function recoverTicketBooking(authenticatedFetch, { eventId, ticketTypeId, idempotencyKey }, signal) {
    const query = new URLSearchParams({ eventId, ticketTypeId });
    const response = await authenticatedFetch(`/api/ticket-orders/recovery?${query}`, {
        headers: { 'Idempotency-Key': idempotencyKey },
        cache: 'no-store',
        signal,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.outcome) {
        const error = new Error(result?.error === 'REQUEST_IN_PROGRESS'
            ? 'ระบบกำลังประมวลผลคำขอเดิม กรุณารอสักครู่แล้วลองอีกครั้ง'
            : 'ยังไม่สามารถยืนยันคำขอจองเดิมได้ กรุณาลองอีกครั้งหรือดูประวัติคำสั่งซื้อ');
        error.retryAfter = response.headers.get('Retry-After');
        throw error;
    }
    return result.data;
}
