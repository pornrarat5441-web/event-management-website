async function request(
    authenticatedFetch,
    path,
    options = {},
) {

    const response = await authenticatedFetch(
    path,
        {
            ...options,
            cache: 'no-store',
        },
    );

    const body = await response.json().catch(
        () => null,
    );

    if (!response.ok || !body) {

        const error = new Error(
            body?.message ||
            'ไม่สามารถดำเนินการได้',
        );

        error.code = body?.error;
        error.status = response.status;

        throw error;
    }

    return body;
}


// ดึงประวัติคำสั่งซื้อทั้งหมดของผู้ใช้
export async function getMyOrders(
    authenticatedFetch,
    {
        page = 1,
        pageSize = 10,
        status = '',
        eventId,
        signal,
    } = {},
) {

    const params = new URLSearchParams({

        page: String(page),

        pageSize: String(pageSize),
    });

    if (status) {
        params.set('status', status);
    }
    if (eventId) params.set('eventId', eventId);

    return request(
        authenticatedFetch,
        `/api/me/ticket-orders?${params}`,
        { signal },
    );
}


// ดึงรายละเอียดคำสั่งซื้อ
export async function getOrderDetail(
    authenticatedFetch,
    orderId,
    signal,
) {

    return request(
        authenticatedFetch,
        `/api/ticket-orders/${encodeURIComponent(orderId)}`,
        { signal },
    );
}


// ยกเลิกคำสั่งซื้อที่ยังไม่ได้ชำระเงิน
export async function cancelOrder(
    authenticatedFetch,
    orderId,
    idempotencyKey,
) {

    return request(
        authenticatedFetch,

        `/api/ticket-orders/${encodeURIComponent(orderId)}/cancel`,

        {
            method: 'POST',

            headers: {

                'Content-Type': 'application/json',

                'Idempotency-Key': idempotencyKey,
            },

            body: JSON.stringify({}),
        },
    );
}
