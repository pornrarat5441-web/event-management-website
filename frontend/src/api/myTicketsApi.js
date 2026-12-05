// จัดการ API สำหรับตั๋วของ Visitor

async function readResponse(response) {
    const body = await response.json().catch(() => null);

    if (!response.ok) {
        const messages = {
            401: 'กรุณาเข้าสู่ระบบอีกครั้ง',
            403: 'คุณไม่มีสิทธิ์เข้าถึงตั๋วนี้',
            404: 'ไม่พบตั๋วที่ต้องการ',
            429: 'มีคำขอมากเกินไป กรุณาลองใหม่ภายหลัง',
        };

        const error = new Error(
            messages[response.status] ||
            'ไม่สามารถโหลดข้อมูลตั๋วได้',
        );

        error.status = response.status;
        error.code = body?.error;

        throw error;
    }

    if (!body || body.data == null) {
        throw new Error('รูปแบบข้อมูลตั๋วไม่ถูกต้อง');
    }

    return body;
}

// ดึงรายการตั๋วของผู้ใช้ที่เข้าสู่ระบบ
export async function getMyTickets(
    authenticatedFetch,
    {
        page = 1,
        pageSize = 20,
        status,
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

    const response = await authenticatedFetch(
        `/api/me/tickets?${params}`,
        {
            method: 'GET',
            cache: 'no-store',
            signal,
        },
    );

    const result = await readResponse(response);

    if (
        !Array.isArray(result.data) ||
        !Number.isInteger(result.meta?.totalPages)
    ) {
        throw new Error('รูปแบบรายการตั๋วไม่ถูกต้อง');
    }

    return result;
}

// ดึงรายละเอียดตั๋วพร้อม QR Token
export async function getTicketDetail(
    authenticatedFetch,
    ticketId,
    signal,
) {
    const response = await authenticatedFetch(
        `/api/tickets/${encodeURIComponent(ticketId)}`,
        {
            method: 'GET',
            cache: 'no-store',
            signal,
        },
    );

    return readResponse(response);
}