const base = (
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000'
).replace(/\/+$/, '');

function buildApiError(response, result, fallbackMessage) {
    const error = new Error(fallbackMessage);
    error.status = response.status;
    error.code = result?.error;
    error.details = result?.details;
    error.retryAfter = response.headers.get('Retry-After');
    return error;
}

export async function getEventBooths(
    eventId,
    { page = 1, pageSize = 100, status, zoneId, boothTypeId, bookableForMe, signal, authenticatedFetch } = {},
) {
    const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
    });

    if (status) params.set('status', status);
    if (zoneId) params.set('zoneId', String(zoneId));
    if (boothTypeId) params.set('boothTypeId', String(boothTypeId));
    if (bookableForMe) params.set('bookableForMe', 'true');

    const path = `/api/events/${encodeURIComponent(eventId)}/booths?${params}`;
    const response = authenticatedFetch
        ? await authenticatedFetch(path, { signal })
        : await fetch(base + path, { signal });

    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.data)) {
        throw buildApiError(response, result, 'โหลดรายการบูธไม่สำเร็จ');
    }
    return result;
}

export async function getMyVendorApplications(
    authenticatedFetch,
    { eventId, status, page = 1, pageSize = 50, signal } = {},
) {
    const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
    });

    if (eventId) params.set('eventId', String(eventId));
    if (status) params.set('status', status);

    const response = await authenticatedFetch(
        `/api/me/vendor-applications?${params}`,
        { signal },
    );

    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.data)) {
        throw buildApiError(response, result, 'โหลดรายการจองบูธไม่สำเร็จ');
    }
    return result;
}

export async function createVendorApplication(
    authenticatedFetch,
    { eventId, boothId, applicationMessage, idempotencyKey },
) {
    const response = await authenticatedFetch('/api/vendor-applications', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
            eventId: String(eventId),
            boothId: String(boothId),
            ...(applicationMessage?.trim()
                ? { applicationMessage: applicationMessage.trim() }
                : {}),
        }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.id) {
        const messages = {
            401: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
            403: result?.error === 'VENDOR_CATEGORY_NOT_ALLOWED'
                ? 'หมวดหมู่ร้านค้าของคุณไม่ตรงกับหมวดหมู่ที่อีเวนต์เปิดรับ'
                : 'บัญชีนี้ไม่มีสิทธิ์จองบูธ',
            404: 'ไม่พบอีเวนต์หรือบูธที่เลือก',
            409: result?.error === 'BOOTH_UNAVAILABLE'
                ? 'บูธนี้ถูกจองไปแล้วหรือไม่พร้อมให้จอง กรุณาเลือกบูธอื่น'
                : result?.error === 'BOOKING_NOT_OPEN'
                    ? 'อีเวนต์นี้ยังไม่เปิดรับจองบูธหรือหมดเวลาจองแล้ว'
                    : 'ไม่สามารถจองบูธนี้ได้ในขณะนี้',
            422: 'ข้อมูลการจองบูธไม่ถูกต้อง',
            429: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่',
        };
        throw buildApiError(
            response,
            result,
            messages[response.status] || 'จองบูธไม่สำเร็จ กรุณาลองอีกครั้ง',
        );
    }
    return result.data;
}

export async function getVendorApplication(authenticatedFetch, applicationId, signal) {
    const response = await authenticatedFetch(
        `/api/vendor-applications/${encodeURIComponent(applicationId)}`,
        { signal },
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.id) {
        throw buildApiError(response, result, 'ไม่พบข้อมูลใบจองบูธ');
    }
    return result.data;
}

export async function cancelVendorApplication(
    authenticatedFetch,
    applicationId,
    idempotencyKey,
) {
    const response = await authenticatedFetch(
        `/api/vendor-applications/${encodeURIComponent(applicationId)}/cancel`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': idempotencyKey,
            },
            body: JSON.stringify({}),
        },
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.id) {
        throw buildApiError(response, result, 'ยกเลิกการจองไม่สำเร็จ');
    }
    return result.data;
}

export async function createVendorPayment(
    authenticatedFetch,
    { vendorApplicationId, idempotencyKey },
) {
    const response = await authenticatedFetch('/api/payments', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
            vendorApplicationId: String(vendorApplicationId),
        }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.id) {
        const messages = {
            401: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง',
            403: 'บัญชีนี้ไม่มีสิทธิ์ชำระเงินรายการนี้',
            404: 'ไม่พบใบจองบูธ',
            409: result?.error === 'RESERVATION_EXPIRED'
                ? 'หมดเวลาการถือบูธแล้ว กรุณาเลือกบูธใหม่อีกครั้ง'
                : result?.error === 'PAYMENT_ALREADY_PAID'
                    ? 'ใบจองนี้ชำระเงินเรียบร้อยแล้ว'
                    : 'ไม่สามารถสร้างรายการชำระเงินได้ในสถานะนี้',
            503: 'ระบบชำระเงินไม่พร้อมให้บริการชั่วคราว กรุณาลองใหม่',
        };
        throw buildApiError(
            response,
            result,
            messages[response.status] || 'สร้างรายการชำระเงินไม่สำเร็จ',
        );
    }
    return result.data;
}

export async function getPaymentStatus(authenticatedFetch, paymentId, signal) {
    const response = await authenticatedFetch(
        `/api/payments/${encodeURIComponent(paymentId)}`,
        { signal },
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data?.id) {
        throw buildApiError(response, result, 'ตรวจสอบสถานะการชำระเงินไม่สำเร็จ');
    }
    return result.data;
}
