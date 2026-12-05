import { Prisma } from '../generated/prisma/index.js';

export async function findMalformedBoothIds(db, event = {}) {
    const eventFilter = event.id !== undefined ? Prisma.sql`AND b.event_id = ${event.id}`
        : event.slug !== undefined ? Prisma.sql`AND e.slug = ${event.slug}` : Prisma.empty;
    const rows = await db.$queryRaw`
        SELECT b.id FROM booths b
        JOIN events e ON e.id = b.event_id
        JOIN booth_types t ON t.id = b.booth_type_id
        LEFT JOIN booth_zones z ON z.id = b.zone_id
        LEFT JOIN vendor_applications a ON a.id = b.held_by_application_id
        WHERE (t.event_id <> b.event_id OR z.event_id <> b.event_id
               OR a.event_id <> b.event_id OR a.booth_id <> b.id)
        ${eventFilter}
    `;
    return rows.map(row => row.id);
}

export function vendorBookingWindow(now) {
    return {
        status: { in: ['VENDOR_OPEN', 'PUBLISHED'] },
        start_at: { gt: now },
        AND: [
            { OR: [{ booth_booking_start_at: null }, { booth_booking_start_at: { lte: now } }] },
            { OR: [{ booth_booking_end_at: null }, { booth_booking_end_at: { gt: now } }] },
        ],
    };
}

export function vendorCategoryMatch(userId) {
    return {
        event_allowed_vendor_categories_event_id_back: {
            some: {
                vendor_category_relation: {
                    is_active: true,
                    vendor_profile_categories_vendor_category_id_back: {
                        some: { vendor_profile_relation: { user_id: BigInt(userId) } },
                    },
                },
            },
        },
    };
}

const paidAttempt = { OR: [{ status: 'PAID' }, { paid_at: { not: null } }] };

export function vendorBookableBooth(now, invalidIds = []) {
    return {
        ...(invalidIds.length && { id: { notIn: invalidIds } }),
        booth_type_relation: { price: { gt: 0 } },
        OR: [
            { status: 'AVAILABLE', held_by_application_id: null },
            {
                status: 'PAYMENT_HOLD',
                hold_expires_at: { lte: now },
                held_by_application_relation: {
                    status: 'PENDING_PAYMENT',
                    paid_at: null,
                    payments_vendor_application_id_back: { none: paidAttempt },
                },
            },
        ],
        vendor_applications_booth_id_back: {
            none: {
                OR: [
                    { status: { in: ['PAID_PENDING_REVIEW', 'CONFIRMED'] } },
                    {
                        status: 'PENDING_PAYMENT',
                        OR: [
                            { paid_at: { not: null } },
                            { payments_vendor_application_id_back: { some: paidAttempt } },
                            { booths_held_by_application_id_back: { hold_expires_at: { gt: now } } },
                        ],
                    },
                    {
                        status: 'REJECTED',
                        payments_vendor_application_id_back: {
                            some: { AND: [paidAttempt, { refunds_payment_id_back: { none: { status: 'COMPLETED' } } }] },
                        },
                    },
                ],
            },
        },
    };
}

export async function vendorBookingDecision(db, eventId, userId, now) {
    const open = await db.events.count({ where: { id: eventId, ...vendorBookingWindow(now) } });
    if (!open) return 'BOOKING_NOT_OPEN';

    const category = await db.events.count({ where: { id: eventId, ...vendorCategoryMatch(userId) } });
    return category ? null : 'VENDOR_CATEGORY_NOT_ALLOWED';
}
