const base = (
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000'
).replace(/\/+$/, '');
//ตัวกลางระหว่างหน้า Event Detail กับ Backend
export async function getEventDetail(slug, signal) {

    const response = await fetch(
        base + '/api/events/by-slug/' + encodeURIComponent(slug),
        { signal }
    );

    const body = await response.json().catch(() => null);

    if (
        response.status === 404 &&
        body?.error === 'EVENT_NOT_FOUND'
    ) {
        return null;
    }

    if (
        !response.ok ||
        body?.data?.slug !== slug ||
        !Array.isArray(body?.data?.shops)
    ) {
        throw new Error('โหลดรายละเอียดอีเวนต์ไม่สำเร็จ');
    }

    return body.data;
}