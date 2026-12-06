import { checkInTicket } from '../tickets/check-ins.service.js';
import { listAttendees } from '../tickets/attendees.service.js';
import { readOrganizerAnalytics } from './organizer-analytics.service.js';
import { createOrganizerFinanceService } from '../finance/organizer-finance.service.js';
import { lockOwnedEvent } from './organizer-ownership.js';
import { AppError } from '../utils/app-error.js';
import { runIdempotent } from '../services/idempotency.service.js';
import { listEventBooths } from './public-booths.js';
import { listTicketTypes } from './public-ticket-types.js';
import { findMalformedBoothIds } from './vendor-booking-eligibility.js';
import { listOrganizerApplications } from '../vendorApplication/vendor-applications.service.js';

const ownedBy = userId => ({ organizer_profile_relation: { is: { user_id: BigInt(userId) } } });

function eventNotFound() {
    return new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
}

function validWindow(start, end, eventStart) {
    return (!start || start < eventStart) && (!start || !end || start < end);
}

async function assertPublicationReady(tx, event, now) {
    if (!event.title.trim() || !event.slug.trim() || event.start_at <= now || event.end_at <= event.start_at
        || event.max_attendees < 0
        || !validWindow(event.booth_booking_start_at, event.booth_booking_end_at, event.start_at)
        || !validWindow(event.ticket_sale_start_at, event.ticket_sale_end_at, event.start_at)) {
        throw new AppError(422, 'EVENT_NOT_READY', 'Check event title, dates and configured windows before publication');
    }

    const invalidBoothIds = await findMalformedBoothIds(tx, { id: event.id });
    const invalidPrice = await tx.booths.findFirst({
        where: {
            event_id: event.id,
            booth_type_relation: { price: { lt: 0 } },
        },
        select: { id: true },
    });
    const ticketTypes = await tx.ticket_types.findMany({
        where: { event_id: event.id },
        select: { sale_start_at: true, sale_end_at: true, quantity_total: true, price: true, max_per_order: true },
    });
    if (invalidBoothIds.length || invalidPrice || ticketTypes.some(ticket => ticket.quantity_total < 0 || Number(ticket.price) < 0
        || ticket.max_per_order < 1 || !validWindow(ticket.sale_start_at, ticket.sale_end_at, event.start_at))) {
        throw new AppError(422, 'EVENT_NOT_READY', 'Check event inventory configuration before publication');
    }
}

export function createOrganizerEventsService({ prisma }) {
    async function listMyEvents({ userId, page, limit, q, status, upcoming }) {
        // ใช้ userId จากผู้ใช้ที่ผ่าน requireAuth เท่านั้น
        const where = {
            ...ownedBy(userId),
            ...(status && { status: { in: status } }),
            ...(upcoming && {
                start_at: { gt: new Date() },
                AND: [{ status: { notIn: ['CANCELLED', 'COMPLETED'] } }],
            }),
            ...(q && { OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { venue_name: { contains: q, mode: 'insensitive' } },
            ] }),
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
            orderBy: upcoming ? [{ start_at: 'asc' }, { id: 'asc' }] : [{ created_at: 'desc' }, { id: 'desc' }],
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
    async function getMyEvent({ userId, eventId }, db = prisma) {
        const event = await db.events.findFirst({
            where: {
                id: BigInt(eventId),
                ...ownedBy(userId),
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
                organizer_profile_id: true,
                event_images_event_id_back: {
                    select: { id: true, image_url: true, alt_text: true, sort_order: true },
                    orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
                },
                event_category_mappings_event_id_back: {
                    select: { event_category_relation: { select: { id: true, name: true } } },
                    orderBy: { event_category_id: 'asc' },
                },
            },
        });

        if (!event) {
            throw eventNotFound();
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
            organizerProfileId: String(event.organizer_profile_id),
            images: event.event_images_event_id_back.map(image => ({
                id: String(image.id), imageUrl: image.image_url, altText: image.alt_text, sortOrder: image.sort_order,
            })),
            categories: event.event_category_mappings_event_id_back.map(({ event_category_relation: category }) => ({
                id: String(category.id), name: category.name,
            })),
        };
    }

    async function getMyProfile(userId) {
        const profile = await prisma.organizer_profiles.findUnique({
            where: { user_id: BigInt(userId) },
            select: {
                id: true, organization_name: true, organization_description: true, logo_url: true, website_url: true,
                contact_name: true, contact_email: true, contact_phone: true,
            },
        });
        if (!profile) throw new AppError(404, 'ORGANIZER_PROFILE_NOT_FOUND', 'Organizer profile not found');
        return {
            id: String(profile.id), organizationName: profile.organization_name,
            organizationDescription: profile.organization_description, logoUrl: profile.logo_url,
            websiteUrl: profile.website_url, contactName: profile.contact_name,
            contactEmail: profile.contact_email, contactPhone: profile.contact_phone,
        };
    }

    function publish({ userId, eventId, idempotencyKey }) {
        const lock = tx => lockOwnedEvent(tx, BigInt(eventId), userId);
        return runIdempotent({
            prisma, userId, method: 'POST', path: `/api/organizer/events/${eventId}/publish`,
            body: {}, key: idempotencyKey, authorizeReplay: lock,
            execute: async tx => {
                const event = await lock(tx);
                if (event.status !== 'PUBLISHED') {
                    if (!['DRAFT', 'VENDOR_OPEN'].includes(event.status)) {
                        throw new AppError(409, 'INVALID_STATE', 'Event cannot be published in its current state');
                    }
                    const now = new Date();
                    await assertPublicationReady(tx, event, now);
                    await tx.events.update({
                        where: { id: event.id },
                        data: { status: 'PUBLISHED', published_at: now, updated_at: now },
                    });
                }
                return { status: 200, body: { data: await getMyEvent({ userId, eventId }, tx) } };
            },
        });
    }

    return {
        finance: createOrganizerFinanceService(prisma),
        checkIn: (userId, eventId, token) => checkInTicket(prisma, userId, eventId, token),
        listAttendees: (userId, eventId, query) => listAttendees(prisma, userId, eventId, query),
        analytics: (userId, eventId) => readOrganizerAnalytics(prisma, userId, eventId),
        listMyEvents,
        getMyEvent,
        getMyProfile,
        publish,
        listBooths: (userId, input) => listEventBooths({ prisma, publicVisibility: ownedBy(userId), input, organizer: true }),
        listTicketTypes: (userId, input) => listTicketTypes(prisma, ownedBy(userId), input, { organizer: true }),
        listApplications: (userId, eventId, query) => listOrganizerApplications(prisma, BigInt(eventId), ownedBy(userId), query),
    };
}
