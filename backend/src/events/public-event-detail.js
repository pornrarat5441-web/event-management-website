import { AppError } from '../utils/app-error.js';
import { findMalformedBoothIds, vendorBookableBooth, vendorBookingDecision } from './vendor-booking-eligibility.js';
//ไฟล์นี้เตรียมฟังก์ชันสำหรับ API สอง Endpoint
// Method	Endpoint	                  หน้าที่
// GET	    /api/events/:eventId	      ดึงรายละเอียดจาก Event ID
// GET	    /api/events/by-slug/:slug	  ดึงรายละเอียดจาก Slug พร้อมร้านค้าและสินค้า
const iso = value => value?.toISOString() ?? null;
const number = value => value == null ? null : Number(value);

const details = {
    description: true,
    floor_plan_image_url: true,
    address_line: true,
    district: true,
    postal_code: true,
    latitude: true,
    longitude: true,
    max_attendees: true,
    booth_booking_start_at: true,
    booth_booking_end_at: true,
    ticket_sale_start_at: true,
    ticket_sale_end_at: true,
    published_at: true,
    created_at: true,
    updated_at: true,

    event_images_event_id_back: {
        orderBy: [
            { sort_order: 'asc' },
            { id: 'asc' }
        ],
        select: {
            id: true,
            image_url: true,
            alt_text: true,
            sort_order: true
        },
    },

    event_allowed_vendor_categories_event_id_back: {
        orderBy: { vendor_category_id: 'asc' },
        select: {
            vendor_category_relation: {
                select: {
                    id: true,
                    name: true,
                    parent_id: true,
                }
            }
        },
    },

    organizer_profile_relation: {
        select: {
            id: true,
            organization_name: true,
            organization_description: true,
            logo_url: true,
            website_url: true,
            contact_name: true,
            contact_email: true,
            contact_phone: true,
        }
    },
};

const shops = {
    where: {
        status: 'CONFIRMED',
        vendor_profile_relation: { user_relation: { role: 'VENDOR', account_status: 'ACTIVE' } },
    },

    orderBy: { booth_id: 'asc' },

    select: {
        booth_relation: {
            select: {
                event_id: true,
                booth_code: true
            }
        },

        vendor_profile_relation: {
            select: {
                id: true,
                shop_name: true,
                shop_description: true,
                logo_url: true,

                vendor_products_vendor_profile_id_back: {
                    where: { is_active: true },

                    orderBy: { id: 'asc' },

                    select: {
                        id: true,
                        name: true,
                        price: true,
                        image_url: true
                    },
                },
            }
        },
    },
};

function formatShops(event) {
    return event.vendor_applications_event_id_back
        .filter(row =>
            row.booth_relation.event_id === event.id
        )
        .map(row => {

            const shop = row.vendor_profile_relation;

            return {
                id: String(shop.id),
                shopName: shop.shop_name,
                shopDescription: shop.shop_description,
                logoUrl: shop.logo_url,
                boothCode: row.booth_relation.booth_code,

                products:
                    shop.vendor_products_vendor_profile_id_back.map(p => ({
                        id: String(p.id),
                        name: p.name,
                        imageUrl: p.image_url,
                        price: number(p.price),
                    })),
            };
        });
}

export function createDetailMethods({
    prisma,
    visibilityFor,
    summarySelect,
    toSummary
}) {

    async function read(key, includeShops, user) {
        const now = new Date();
        const available = user?.role === 'VENDOR' ? vendorBookableBooth(now, await findMalformedBoothIds(prisma, key)) : {
            OR: [
                { status: 'AVAILABLE' },
                {
                    status: 'PAYMENT_HOLD',
                    hold_expires_at: { lte: now }
                },
            ]
        };

        const e = await prisma.events.findFirst({
            where: {
                AND: [visibilityFor(user), key]
            },

            select: {
                ...summarySelect(available),
                ...details,

                ...(includeShops
                    ? { vendor_applications_event_id_back: shops }
                    : {}),
            },
        });

        if (!e) {
            throw new AppError(
                404,
                'EVENT_NOT_FOUND',
                'Event not found'
            );
        }

        const o = e.organizer_profile_relation;
        const vendorBooking = user?.role === 'VENDOR'
            ? { vendorBooking: { blockedBy: await vendorBookingDecision(prisma, e.id, user.id, now) } }
            : {};

        return {
            ...toSummary(e),
            ...vendorBooking,

            description: e.description,
            floorPlanImageUrl: e.floor_plan_image_url,
            addressLine: e.address_line,
            district: e.district,
            postalCode: e.postal_code,

            latitude: number(e.latitude),
            longitude: number(e.longitude),

            maxAttendees: e.max_attendees,

            boothBookingStartAt: iso(e.booth_booking_start_at),
            boothBookingEndAt: iso(e.booth_booking_end_at),

            ticketSaleStartAt: iso(e.ticket_sale_start_at),
            ticketSaleEndAt: iso(e.ticket_sale_end_at),

            publishedAt: iso(e.published_at),
            createdAt: iso(e.created_at),
            updatedAt: iso(e.updated_at),

            images: e.event_images_event_id_back.map(i => ({
                id: String(i.id),
                imageUrl: i.image_url,
                altText: i.alt_text,
                sortOrder: i.sort_order,
            })),

            allowedVendorCategories:
                e.event_allowed_vendor_categories_event_id_back.map(row => {

                    const c = row.vendor_category_relation;

                    return {
                        id: String(c.id),
                        name: c.name,
                        parentId: c.parent_id == null
                            ? null
                            : String(c.parent_id),
                    };
                }),

            organizer: {
                id: String(o.id),
                organizationName: o.organization_name,
                organizationDescription: o.organization_description,
                logoUrl: o.logo_url,
                websiteUrl: o.website_url,
                contactName: o.contact_name,
                contactEmail: o.contact_email,
                contactPhone: o.contact_phone,
            },

            ...(includeShops
                ? { shops: e.status === 'VENDOR_OPEN' ? [] : formatShops(e) }
                : {}),
        };
    }

    return {

        getEventById(value, user) {

            if (
                !/^[1-9][0-9]{0,18}$/.test(value) ||
                BigInt(value) > 9223372036854775807n
            ) {
                throw new AppError(
                    422,
                    'VALIDATION_ERROR',
                    'Invalid event ID'
                );
            }

            return read({ id: BigInt(value) }, false, user);
        },

        getEventBySlug(slug, user) {

            if (
                !slug?.trim() ||
                [...slug].length > 280 ||
                slug.includes('/') ||
                slug.includes('\0')
            ) {
                throw new AppError(
                    422,
                    'VALIDATION_ERROR',
                    'Invalid event slug'
                );
            }

            return read({ slug }, true, user);
        },
    };
}

export function registerDetailRoutes(
    router,
    service,
    prefix,
    middleware = [],
) {
    // ดึงรายละเอียดอีเวนต์ด้วย slug
    router.get(
        prefix + '/by-slug/:slug',
        ...middleware,

        async (req, res) => {
            const event = await service.getEventBySlug(
                req.params.slug,
                req.auth?.user,
            );

            res.status(200).json({
                data: event,
            });
        },
    );

    // ดึงรายละเอียดอีเวนต์ด้วย Event ID
    router.get(
        prefix + '/:eventId',
        ...middleware,

        async (req, res) => {
            const event = await service.getEventById(
                req.params.eventId,
                req.auth?.user,
            );

            res.status(200).json({
                data: event,
            });
        },
    );
}
