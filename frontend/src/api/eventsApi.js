const API_URL =
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000';

// ดึงรายการอีเวนต์สาธารณะจาก Backend
export async function getPublicEvents({
    page = 1,
    pageSize = 20,
    q,
    province,
    categoryId,
    status,
    startFrom,
    startTo,
    endFrom,
    signal,
    bookableForMe = false,
    authenticatedFetch,
} = {}) {
    const params = new URLSearchParams();

    params.set('page', String(page));
    params.set('pageSize', String(pageSize));

    if (bookableForMe) {
        if (!authenticatedFetch) {
            throw new Error('ต้องเข้าสู่ระบบเพื่อค้นหางานที่จองได้');
        }
        params.set('bookableForMe', 'true');
    }

    if (q?.trim()) {
        params.set('q', q.trim());
    }

    if (province) {
        params.set('province', province);
    }

    if (categoryId) {
        params.set('categoryId', String(categoryId));
    }

    if (status) {
        params.set('status', status);
    }

    if (startFrom) {
        params.set('startFrom', startFrom);
    }

    if (startTo) {
        params.set('startTo', startTo);
    }

    if (endFrom) {
        params.set('endFrom', endFrom);
    }

    const path = `/api/events?${params.toString()}`;
    const response = authenticatedFetch
        ? await authenticatedFetch(path, { signal })
        : await fetch(`${API_URL}${path}`, { signal });

    if (!response.ok) {
        const error = await response.json().catch(() => null);

        throw new Error(
            error?.message ||
            'ไม่สามารถโหลดข้อมูลอีเวนต์ได้',
        );
    }

    const result = await response.json();
    if (!Array.isArray(result?.data) || !Number.isInteger(result.meta?.totalPages)
        || !Number.isInteger(result.meta?.totalItems)) {
        throw new Error('รูปแบบข้อมูลอีเวนต์ไม่ถูกต้อง');
    }
    return result;
}
export async function getEventCategories(signal) {
    const response = await fetch(`${API_URL}/api/event-categories`, { signal });
    if (!response.ok) throw new Error('โหลดหมวดหมู่อีเวนต์ไม่สำเร็จ');
    const { data } = await response.json();
    if (!Array.isArray(data)) throw new Error('รูปแบบข้อมูลหมวดหมู่อีเวนต์ไม่ถูกต้อง');
    return data;
}
