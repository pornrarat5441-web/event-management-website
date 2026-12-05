//ดึงข้อมูลอีเวนต์จากฐานข้อมูล กรองข้อมูลตามเงื่อนไข และจัดรูปแบบข้อมูลให้ตรงกับ API Contract
// เงื่อนไขอีเวนต์ที่บุคคลทั่วไปสามารถมองเห็นได้
import { createDetailMethods } from './public-event-detail.js';
import { listTicketTypes } from './public-ticket-types.js';
import { listEventBooths } from './public-booths.js';
const publicVisibility = {
    OR: [
        {
            status: {
                in: [
                    'PUBLISHED',
                    'ONGOING',
                    'COMPLETED',
                ],
            },
        },
        {
            status: 'CANCELLED',
            published_at: {
                not: null,
            },
        },
    ],
};

const vendorVisibility = { OR: [...publicVisibility.OR, { status: 'VENDOR_OPEN' }] };

function visibilityFor(user) {
    return user?.role === 'VENDOR' ? vendorVisibility : publicVisibility;
}

// ตรวจสอบว่างานนี้เปิดให้ Vendor คนนี้จองบูธได้หรือไม่
function vendorBookingFilter(userId, now, availableBooth) {
    return {
        status: {
            in: ['VENDOR_OPEN', 'PUBLISHED'],
        },

        start_at: {
            gt: now,
        },

        AND: [
            {
                OR: [
                    { booth_booking_start_at: null },
                    { booth_booking_start_at: { lte: now } },
                ],
            },
            {
                OR: [
                    { booth_booking_end_at: null },
                    { booth_booking_end_at: { gte: now } },
                ],
            },
        ],

        // หมวดหมู่ร้านค้าต้องตรงกับหมวดที่งานเปิดรับอย่างน้อย 1 หมวด
        event_allowed_vendor_categories_event_id_back: {
            some: {
                vendor_category_relation: {
                    is: {
                        vendor_profile_categories_vendor_category_id_back: {
                            some: {
                                vendor_profile_relation: {
                                    is: {
                                        user_id: BigInt(userId),
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },

        // ต้องมีบูธว่างที่มีราคามากกว่า 0
        booths_event_id_back: {
            some: {
                ...availableBooth,

                booth_type_relation: {
                    is: {
                        price: {
                            gt: 0,
                        },
                    },
                },
            },
        },
    };
}

// สร้างเงื่อนไขค้นหาจาก Query ที่ Frontend ส่งมา
function buildWhere(query, user, now, availableBooth) {
    const conditions = [visibilityFor(user)];

    // กรองสถานะอีเวนต์
    if (query.status) {
        conditions.push({
            status: query.status,
        });
    }

    // กรองจังหวัด
    if (query.province) {
        conditions.push({
            province: query.province,
        });
    }

    // ค้นหาจากชื่อและคำอธิบายสั้นของอีเวนต์
    if (query.q) {
        const text = query.q.replace(/[\\%_]/g, '\\$&');

        const search = {
            contains: text,
            mode: 'insensitive',
        };

        conditions.push({
            OR: [
                { title: search },
                { short_description: search },
                { description: search },
                { venue_name: search },
                { district: search },
                { province: search },
                {
                    event_category_mappings_event_id_back: {
                        some: {
                            event_category_relation: {
                                is: {
                                    name: search,
                                },
                            },
                        },
                    },
                },
            ],
        });
    }

    // กรองหมวดหมู่อีเวนต์
    if (query.categoryId) {
        conditions.push({
            event_category_mappings_event_id_back: {
                some: {
                    event_category_id: BigInt(query.categoryId),
                },
            },
        });
    }

    // กรองช่วงวันเริ่มจัดงาน
    if (query.startFrom || query.startTo) {
        const range = {};

        if (query.startFrom) {
            range.gte = new Date(query.startFrom);
        }

        if (query.startTo) {
            range.lte = new Date(query.startTo);
        }

        conditions.push({
            start_at: range,
        });
    }

    if (query.endFrom) {
        conditions.push({ end_at: { gte: new Date(query.endFrom) } });
    }

    // แสดงเฉพาะงานที่ Vendor สามารถจองพื้นที่ได้
    if (query.bookableForMe) {
        conditions.push(
            vendorBookingFilter(user.id, now, availableBooth),
        );
    }

    return {
        AND: conditions,
    };
}

// เลือกเฉพาะข้อมูลที่ต้องใช้แสดง EventSummary
function summarySelect(availableBooth) {
    return {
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

        // ดึงหมวดหมู่ของอีเวนต์
        event_category_mappings_event_id_back: {
            orderBy: {
                event_category_id: 'asc',
            },

            select: {
                event_category_relation: {
                    select: {
                        id: true,
                        name: true,
                        icon: true,
                    },
                },
            },
        },

        // นับจำนวนบูธที่ว่าง
        _count: {
            select: {
                booths_event_id_back: {
                    where: availableBooth,
                },
            },
        },
    };
}

// แปลงข้อมูลจาก Prisma ให้ตรงกับ API Contract
function toSummary(event) {
    return {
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

        categories: event.event_category_mappings_event_id_back.map(
            (mapping) => {
                const category = mapping.event_category_relation;

                return {
                    id: String(category.id),
                    name: category.name,
                    icon: category.icon,
                };
            },
        ),

        availableBoothCount: event._count.booths_event_id_back,
    };
}

export function createPublicEventsService({ prisma }) {

    async function listEvents(query, user) {
        const { page, pageSize } = query;

        const now = new Date();

        // นับบูธ AVAILABLE และบูธที่หมดเวลาถือไว้เพื่อชำระเงิน
        // ตอนจองจริงต้องตรวจสอบสถานะอีกครั้งใน Transaction
        const availableBooth = {
            OR: [
                {
                    status: 'AVAILABLE',
                },
                {
                    status: 'PAYMENT_HOLD',
                    hold_expires_at: {
                        lte: now,
                    },
                },
            ],
        };

        const where = buildWhere(
            query,
            user,
            now,
            availableBooth,
        );

        const skip = (page - 1) * pageSize;

        // อ่านจำนวนทั้งหมดและรายการใน Transaction เดียวกัน
        return prisma.$transaction(async (tx) => {

            const totalItems = await tx.events.count({
                where,
            });

            const rows = skip >= totalItems
                ? []
                : await tx.events.findMany({
                    where,

                    select: summarySelect(availableBooth),

                    orderBy: [
                        { start_at: 'asc' },
                        { id: 'asc' },
                    ],

                    skip,
                    take: pageSize,
                });

            return {
                data: rows.map(toSummary),

                meta: {
                    page,
                    pageSize,
                    totalItems,
                    totalPages: Math.ceil(
                        totalItems / pageSize,
                    ),
                },
            };

        }, {
            isolationLevel: 'RepeatableRead',
        });
    }

    async function listCategories() {
        const categories = await prisma.event_categories.findMany({
            select: { id: true, name: true, icon: true },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
        });

        return {
            data: categories.map(category => ({ ...category, id: String(category.id) })),
            meta: { total: categories.length },
        };
    }

    return {
        listEvents,
        listCategories,

        // ดึงประเภทตั๋วของอีเวนต์
        listTicketTypes: (input, user) =>
            listTicketTypes(
                prisma,
                visibilityFor(user),
                input,
            ),

        // ดึงรายการบูธของอีเวนต์
        listBooths: (input, user) =>
            listEventBooths({
                prisma,
                publicVisibility: visibilityFor(user),
                input,
            }),

        ...createDetailMethods({
            prisma,
            visibilityFor,
            summarySelect,
            toSummary,
        }),
    };
}

export {
    publicVisibility,
    vendorVisibility,
    summarySelect,
    toSummary,
};
