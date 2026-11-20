import { AppError } from '../utils/app-error.js';

export function createOrganizerEventsService({ prisma }) {
    async function listMyEvents({ userId, page, limit }) {
        // ใช้ userId จากผู้ใช้ที่ผ่าน requireAuth เท่านั้น
        const where = {
            organizer_profile_relation: {
                is: {
                    user_id: BigInt(userId),
                },
            },
        };

        const rows = await prisma.events.findMany({
            where,
            select: {          //เงื่อนไขเจ้าของอยู่ในคำสั่งอ่านฐานข้อมูลเลย จึงไม่ดึงงานของทุกคนออกมาแล้วค่อยกรอง และ Organizer ที่ยังไม่มีงานจะได้ data: []
                id: true,
                title: true,
                slug: true,
                short_description: true,
                cover_image_url: true,
                venue_name: true,
                province: true,
                start_at: true,
                end_at: true,
                status: true,
            },
            orderBy: [
                { created_at: 'desc' },
                { id: 'desc' },
            ],
            skip: (page - 1) * limit,
            // อ่านเพิ่มหนึ่งรายการ เพื่อบอกว่ามีหน้าถัดไปหรือไม่
            take: limit + 1,
        });

        return {
            data: rows.slice(0, limit).map((event) => ({
                id: String(event.id),
                title: event.title,
                slug: event.slug,
                shortDescription: event.short_description,
                coverImageUrl: event.cover_image_url,
                venueName: event.venue_name,
                province: event.province,
                startAt: event.start_at.toISOString(),
                endAt: event.end_at.toISOString(),
                status: event.status,
            })),
            pagination: {
                page,
                limit,
                hasNextPage: rows.length > limit,
            },
        };
    }
//จุดสำคัญ: เราค้นด้วย event ID และเจ้าของพร้อมกัน จึงไม่สามารถเปลี่ยนเลขท้าย URL เพื่ออ่านงานของคนอื่นได้
    async function getMyEvent({ userId, eventId }) {
        const event = await prisma.events.findFirst({
            where: {
                id: BigInt(eventId),
                organizer_profile_relation: {
                    is: {
                        user_id: BigInt(userId),
                    },
                },
            },
            select: {
                id: true,
                title: true,
                slug: true,
                short_description: true,
                description: true,
                cover_image_url: true,
                floor_plan_image_url: true,
                venue_name: true,
                address_line: true,
                district: true,
                province: true,
                postal_code: true,
                latitude: true,
                longitude: true,
                start_at: true,
                end_at: true,
                max_attendees: true,
                booth_booking_start_at: true,
                booth_booking_end_at: true,
                ticket_sale_start_at: true,
                ticket_sale_end_at: true,
                status: true,
                published_at: true,
                created_at: true,
                updated_at: true,
            },
        });

        if (!event) {
            throw new AppError(
                404,
                'EVENT_NOT_FOUND',
                'Event not found',
            );
        }

        return {
            id: String(event.id),
            title: event.title,
            slug: event.slug,
            shortDescription: event.short_description,
            description: event.description,
            coverImageUrl: event.cover_image_url,
            floorPlanImageUrl: event.floor_plan_image_url,
            venueName: event.venue_name,
            addressLine: event.address_line,
            district: event.district,
            province: event.province,
            postalCode: event.postal_code,
            latitude: event.latitude?.toNumber() ?? null,
            longitude: event.longitude?.toNumber() ?? null,
            startAt: event.start_at.toISOString(),
            endAt: event.end_at.toISOString(),
            maxAttendees: event.max_attendees,
            boothBookingStartAt:
                event.booth_booking_start_at?.toISOString() ?? null,
            boothBookingEndAt:
                event.booth_booking_end_at?.toISOString() ?? null,
            ticketSaleStartAt:
                event.ticket_sale_start_at?.toISOString() ?? null,
            ticketSaleEndAt:
                event.ticket_sale_end_at?.toISOString() ?? null,
            status: event.status,
            publishedAt: event.published_at?.toISOString() ?? null,
            createdAt: event.created_at.toISOString(),
            updatedAt: event.updated_at.toISOString(),
        };
    }

    return {
        listMyEvents,
        getMyEvent,
    };
}