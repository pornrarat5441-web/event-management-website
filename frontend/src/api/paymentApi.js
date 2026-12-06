async function readPayment(response) {
    const result = await response.json().catch(() => null);
    if (response.ok && result?.data?.id) return result.data;
    const labels = {
        PAYMENT_PROVIDER_UNAVAILABLE: 'การชำระเงิน Sandbox ปิดชั่วคราว',
        PAYMENT_REVIEW_REQUIRED: 'รายการชำระเดิมต้องได้รับการตรวจสอบ',
        RESERVATION_EXPIRED: 'เวลาถือสิทธิ์หมดลงแล้ว',
        REQUEST_IN_PROGRESS: 'คำขอเดิมกำลังดำเนินการ กรุณาตรวจสอบอีกครั้ง',
        PAYMENT_NOT_FOUND: 'ไม่พบรายการชำระเงิน',
    };
    const error = new Error(labels[result?.error] || 'ตรวจสอบผลการชำระเงินไม่สำเร็จ กรุณาลองอีกครั้ง');
    error.status = response.status;
    error.code = result?.error;
    throw error;
}

export async function getPaymentStatus(authenticatedFetch, id, signal) {
    return readPayment(await authenticatedFetch(`/api/payments/${encodeURIComponent(id)}`, { signal }));
}

export async function initiatePayment(authenticatedFetch, payload, key, signal) {
    return readPayment(await authenticatedFetch('/api/payments', {
        method: 'POST', signal, body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    }));
}
