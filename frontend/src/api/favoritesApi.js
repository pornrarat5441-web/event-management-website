// จัดการ Error จาก Favorites API
async function checkResponse(response) {

    if (response.ok) {
        return;
    }

    const body = await response.json()
        .catch(() => null);

    let message;

    switch (response.status) {

        case 401:
            message = 'กรุณาเข้าสู่ระบบอีกครั้ง';
            break;

        case 403:
            message = 'คุณไม่มีสิทธิ์ใช้งานรายการโปรด';
            break;

        case 404:
            message = 'ไม่พบอีเวนต์หรืออีเวนต์ไม่เปิดให้เข้าชม';
            break;

        case 429:
            message = 'มีคำขอมากเกินไป กรุณาลองใหม่ภายหลัง';
            break;

        default:
            message = body?.message ||
                'ไม่สามารถจัดการรายการโปรดได้';
    }

    const error = new Error(message);

    error.status = response.status;
    error.code = body?.error;

    throw error;
}


// GET /api/me/favorites
// ดึงรายการโปรดของ Visitor
export async function getFavorites(
    authenticatedFetch,
    {
        page = 1,
        pageSize = 20,
        signal,
    } = {},
) {

    const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
    });

    const response = await authenticatedFetch(
        `/api/me/favorites?${params.toString()}`,
        {
            method: 'GET',
            signal,
        },
    );

    await checkResponse(response);

    const result = await response.json();

    if (
        !Array.isArray(result.data) ||
        !Number.isInteger(result.meta?.totalPages)
    ) {
        throw new Error(
            'รูปแบบข้อมูลรายการโปรดไม่ถูกต้อง',
        );
    }

    return result;
}


// PUT /api/me/favorites/:eventId
// บันทึกอีเวนต์
export async function saveFavorite(
    authenticatedFetch,
    eventId,
    signal,
) {

    const response = await authenticatedFetch(
        `/api/me/favorites/${encodeURIComponent(eventId)}`,
        {
            method: 'PUT',

            headers: {
                'Content-Type': 'application/json',
            },

            body: JSON.stringify({}),

            signal,
        },
    );

    await checkResponse(response);

    const { data } = await response.json();

    return data;
}


// DELETE /api/me/favorites/:eventId
// นำอีเวนต์ออกจากรายการโปรด
export async function removeFavorite(
    authenticatedFetch,
    eventId,
    signal,
) {

    const response = await authenticatedFetch(
        `/api/me/favorites/${encodeURIComponent(eventId)}`,
        {
            method: 'DELETE',
            signal,
        },
    );

    await checkResponse(response);

    // DELETE ตอบ 204 No Content
    // จึงไม่ต้องเรียก response.json()
}