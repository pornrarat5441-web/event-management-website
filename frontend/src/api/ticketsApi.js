//ตัวกลางสำหรับติดต่อ Backend และรองรับกรณีอีเวนต์มีประเภทตั๋วหลายหน้า
const base = (
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000'
).replace(/\/+$/, '');


// ดึงประเภทตั๋วทั้งหมดของอีเวนต์
export async function getTicketTypes(eventId, signal) {

    const tickets = [];

    let page = 1;

    while (true) {

        const params = new URLSearchParams({
            page: String(page),
            pageSize: '100',
        });

        const response = await fetch(
            `${base}/api/events/${encodeURIComponent(eventId)}/ticket-types?${params}`,
            { signal },
        );

        const body = await response.json().catch(() => null);

        if (
            !response.ok ||
            !Array.isArray(body?.data) ||
            body.meta?.page !== page ||
            !Number.isInteger(body.meta?.totalPages)
        ) {
            throw new Error('โหลดประเภทตั๋วไม่สำเร็จ');
        }

        tickets.push(...body.data);

        if (page >= body.meta.totalPages) {
            break;
        }

        page += 1;
    }

    return tickets;
}