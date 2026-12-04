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
    signal,
} = {}) {
    const params = new URLSearchParams();

    params.set('page', String(page));
    params.set('pageSize', String(pageSize));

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

    const response = await fetch(
        `${API_URL}/api/events?${params.toString()}`,
        { signal },
    );

    if (!response.ok) {
        const error = await response.json().catch(() => null);

        throw new Error(
            error?.message ||
            'ไม่สามารถโหลดข้อมูลอีเวนต์ได้',
        );
    }

    return response.json();
}