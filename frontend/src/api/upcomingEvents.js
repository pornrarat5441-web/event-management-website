//ใช้ eventsApi.js เดิมที่มีอยู่แล้ว โดยต้องรองรับ getPublicEvents และ signal ไม่ต้องสร้าง API Client ใหม่
import { getPublicEvents } from './eventsApi.js';

// startFrom จะตัดงานที่เริ่มไปแล้วแต่ยังไม่จบ
// จึงใช้ endAt จนกว่า API จะรองรับตัวกรองนี้
export async function loadUpcomingEvents(query, signal) {
    const events = new Map();

    for (let page = 1; ; page++) {
        const result = await getPublicEvents({
            page,
            pageSize: 20,
            status: 'PUBLISHED',
            q: query,
            signal,
        });

        if (
            !Array.isArray(result?.data) ||
            result.meta?.page !== page ||
            !Number.isInteger(result.meta.totalPages)
        ) {
            throw new Error('รูปแบบข้อมูลอีเวนต์ไม่ถูกต้อง');
        }

        for (const event of result.data) {
            if (event.status === 'PUBLISHED') {
                events.set(event.id, event);
            }
        }

        if (page >= result.meta.totalPages) break;
    }

    const now = Date.now();

    return [...events.values()].filter(
        event => Date.parse(event.endAt) >= now
    );
}