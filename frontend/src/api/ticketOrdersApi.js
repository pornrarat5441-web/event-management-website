// ตัวกลางสำหรับเรียก API จัดการคำสั่งซื้อตั๋วของ Visitor

export async function createTicketOrder(
    authenticatedFetch,
    {
        eventId,
        ticketTypeId,
        idempotencyKey,
    },
) {
    const response = await authenticatedFetch(
        '/api/ticket-orders',
        {
            method: 'POST',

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

        const error = new Error(
            messages[response.status] ||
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
        !order?.orderNo ||
        !order?.status ||
        typeof order.totalAmount !== 'number'
    ) {
        throw new Error('ไม่สามารถอ่านผลการสร้างคำสั่งซื้อได้');
    }

    return order;
}