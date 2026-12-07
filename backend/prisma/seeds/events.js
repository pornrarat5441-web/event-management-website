import { prisma } from '../../src/prisma.js';
import { originalEvents } from './original-event-data.js';

const organizerEmail = 'organizer@eventhub.example.com';

// กำหนดวันที่โดยอิงจากวันที่รัน Seed
function getDate(daysFromToday, hour = 10) {
    const today = new Date();
    const thaiDate = new Date(
        today.getTime() + 7 * 60 * 60 * 1000,
    );

    const date = thaiDate.toISOString().slice(0, 10);

    return new Date(
        Date.parse(`${date}T00:00:00+07:00`) +
        daysFromToday * 86400000 +
        hour * 3600000,
    );
}


async function main() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('ใช้ Seed นี้เฉพาะ Development');
    }

    // ค้นหาบัญชี Organizer
    const user = await prisma.users.findUnique({
        where: {
            email: organizerEmail,
        },
        select: {
            role: true,
            account_status: true,

            organizer_profiles_user_id_back: {
                select: {
                    id: true,
                },
            },
        },
    });

    if (
        user?.role !== 'ORGANIZER' ||
        user.account_status !== 'ACTIVE' ||
        !user.organizer_profiles_user_id_back
    ) {
        throw new Error('ไม่พบ Organizer ที่พร้อมใช้งาน');
    }

    const organizerId =
        user.organizer_profiles_user_id_back.id;

    console.log('Organizer Profile ID:', String(organizerId));

    // ดึงหมวดหมู่อีเวนต์จาก Database
    const categories = await prisma.event_categories.findMany({
        select: {
            id: true,
            name: true,
        },
    });

    const categoryMap = new Map(
        categories.map((category) => [
            category.name,
            category.id,
        ]),
    );

    const apply = process.argv.includes('--apply');

    // ใช้ Transaction เพื่อป้องกันข้อมูลถูกเพิ่มเพียงบางส่วน
    const result = await prisma.$transaction(async (tx) => {
        let created = 0;
        let skipped = 0;

        for (const event of originalEvents) {
            // ตรวจสอบว่ามี Event นี้อยู่แล้วหรือไม่
            const existing = await tx.events.findUnique({
                where: {
                    slug: event.slug,
                },
                select: {
                    organizer_profile_id: true,
                },
            });

            if (existing) {
                if (existing.organizer_profile_id !== organizerId) {
                    throw new Error(
                        `Slug ซ้ำกับงานของผู้จัดรายอื่น ${event.slug}`,
                    );
                }

                console.log('SKIP:', event.title);
                skipped++;
                continue;
            }

            // แปลงชื่อหมวดหมู่เป็น ID จริง
            const categoryIds = event.categories.map((name) => {
                const id = categoryMap.get(name);

                if (!id) {
                    throw new Error(`ไม่พบหมวดหมู่ ${name}`);
                }

                return id;
            });

            console.log('NEW:', event.title, event.status);

            if (apply) {
                const createdEvent = await tx.events.create({
                    data: {
                        organizer_profile_id: organizerId,

                        title: event.title,
                        slug: event.slug,

                        short_description:
                            event.shortDescription,

                        description: event.description,

                        cover_image_url:
                            `https://placehold.co/960x540/DAE8FF/3C5DA0?text=${encodeURIComponent(event.title)}`,

                        venue_name: event.venueName,
                        province: event.province,

                        start_at: getDate(event.days, 10),
                        end_at: getDate(event.days + 1, 20),

                        max_attendees: 1000,
                        status: event.status,

                        published_at:
                            event.status === 'DRAFT'
                                ? null
                                : getDate(
                                    Math.min(-1, event.days - 30),
                                ),

                        booth_booking_start_at:
                            event.status === 'VENDOR_OPEN'
                                ? getDate(-1)
                                : null,

                        booth_booking_end_at:
                            event.status === 'VENDOR_OPEN'
                                ? getDate(event.days - 7, 18)
                                : null,
                    },
                });

                // เชื่อม Event กับ Category
                await tx.event_category_mappings.createMany({
                    data: categoryIds.map((categoryId) => ({
                        event_id: createdEvent.id,
                        event_category_id: categoryId,
                    })),
                });
            }

            created++;
        }

        return { created, skipped };
    }, {
        timeout: 60000,
    });

    console.log(
        apply ? 'บันทึกสำเร็จ' : 'Preview เท่านั้น ยังไม่ได้บันทึก',
        result,
    );
}

main()
    .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });