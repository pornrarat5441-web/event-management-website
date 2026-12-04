import { prisma } from '../../src/prisma.js';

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

// ข้อมูลอีเวนต์ตัวอย่าง
const events = [
    {
        title: 'Craft & Coffee Fest',
        slug: 'craft-and-coffee-fest',
        shortDescription: 'เทศกาลกาแฟและสินค้าทำมือ',
        description: 'พบกับร้านกาแฟพิเศษ งานคราฟต์ และเวิร์กชอปสร้างสรรค์',
        venueName: 'Samyan Mitrtown Hall',
        province: 'กรุงเทพมหานคร',
        categories: ['เครื่องดื่ม', 'ศิลปะและงานคราฟต์'],
        days: 14,
        status: 'PUBLISHED',
    },
    {
        title: 'Bangkok Art Market',
        slug: 'bangkok-art-market',
        shortDescription: 'ตลาดงานศิลปะและภาพประกอบ',
        description: 'รวบรวมผลงานจากศิลปินอิสระและนักวาดภาพประกอบ',
        venueName: 'หอศิลปวัฒนธรรมแห่งกรุงเทพมหานคร',
        province: 'กรุงเทพมหานคร',
        categories: ['ศิลปะและงานคราฟต์', 'ของสะสม'],
        days: 21,
        status: 'PUBLISHED',
    },
    {
        title: 'Paws & Friends Expo',
        slug: 'paws-and-friends-expo',
        shortDescription: 'มหกรรมสำหรับคนรักสัตว์เลี้ยง',
        description: 'เลือกซื้อสินค้าและร่วมกิจกรรมกับสัตว์เลี้ยงตัวโปรด',
        venueName: 'IMPACT Arena',
        province: 'นนทบุรี',
        categories: ['สัตว์เลี้ยง'],
        days: 28,
        status: 'PUBLISHED',
    },
    {
        title: 'Chiang Mai Vinyl Fair',
        slug: 'chiang-mai-vinyl-fair',
        shortDescription: 'งานแฟร์แผ่นเสียงและดนตรีอินดี้',
        description: 'พบร้านแผ่นเสียงวินเทจและการแสดงดนตรีสด',
        venueName: 'One Nimman',
        province: 'เชียงใหม่',
        categories: ['ดนตรี', 'ของสะสม'],
        days: 35,
        status: 'PUBLISHED',
    },
    {
        title: 'Siam Street Food Festival',
        slug: 'siam-street-food-festival',
        shortDescription: 'เทศกาลอาหารใจกลางสยาม',
        description: 'รวมร้านอาหารและเครื่องดื่มยอดนิยมจากทั่วประเทศ',
        venueName: 'Siam Square',
        province: 'กรุงเทพมหานคร',
        categories: ['อาหาร', 'เครื่องดื่ม'],
        days: 42,
        status: 'PUBLISHED',
    },
    {
        title: 'Bangkok Book Weekend',
        slug: 'bangkok-book-weekend',
        shortDescription: 'งานหนังสือสำหรับนักอ่าน',
        description: 'พบสำนักพิมพ์ นักเขียน และร้านเครื่องเขียนมากมาย',
        venueName: 'ศูนย์การประชุมแห่งชาติสิริกิติ์',
        province: 'กรุงเทพมหานคร',
        categories: ['หนังสือและเครื่องเขียน'],
        days: 49,
        status: 'PUBLISHED',
    },
    {
        title: 'Vintage Fashion Market',
        slug: 'vintage-fashion-market',
        shortDescription: 'ตลาดแฟชั่นและเสื้อผ้าวินเทจ',
        description: 'เลือกซื้อเสื้อผ้า เครื่องประดับ และสินค้าแฟชั่นมือสอง',
        venueName: 'Warehouse 30',
        province: 'กรุงเทพมหานคร',
        categories: ['แฟชั่น'],
        days: 56,
        status: 'PUBLISHED',
    },
    {
        title: 'Green Living Festival',
        slug: 'green-living-festival',
        shortDescription: 'เทศกาลต้นไม้และการแต่งบ้าน',
        description: 'เลือกซื้อต้นไม้และเข้าร่วมเวิร์กชอปจัดสวน',
        venueName: 'สวนสาธารณะหนองบวกหาด',
        province: 'เชียงใหม่',
        categories: ['ต้นไม้', 'บ้านและไลฟ์สไตล์'],
        days: 63,
        status: 'PUBLISHED',
    },
    {
        title: 'Sunset Music Festival',
        slug: 'sunset-music-festival',
        shortDescription: 'เทศกาลดนตรีริมทะเล',
        description: 'สัมผัสบรรยากาศดนตรีสดและอาหารริมชายหาด',
        venueName: 'หาดบางแสน',
        province: 'ชลบุรี',
        categories: ['ดนตรี', 'อาหาร'],
        days: 70,
        status: 'VENDOR_OPEN',
    },
    {
        title: 'Beauty & Wellness Expo',
        slug: 'beauty-and-wellness-expo',
        shortDescription: 'มหกรรมความงามและสุขภาพ',
        description: 'พบผลิตภัณฑ์ดูแลผิวและกิจกรรมเพื่อสุขภาพ',
        venueName: 'BITEC Bangna',
        province: 'กรุงเทพมหานคร',
        categories: ['ความงาม', 'สุขภาพ'],
        days: 77,
        status: 'VENDOR_OPEN',
    },
    {
        title: 'Future Tech Thailand',
        slug: 'future-tech-thailand',
        shortDescription: 'นิทรรศการเทคโนโลยีแห่งอนาคต',
        description: 'รวบรวมนวัตกรรมและผลงานจากนักพัฒนาไทย',
        venueName: 'True Digital Park',
        province: 'กรุงเทพมหานคร',
        categories: ['เทคโนโลยี'],
        days: -14,
        status: 'COMPLETED',
    },
    {
        title: 'Family Fun Day',
        slug: 'family-fun-day',
        shortDescription: 'วันแห่งความสนุกสำหรับครอบครัว',
        description: 'กิจกรรมสร้างสรรค์สำหรับเด็กและผู้ปกครอง',
        venueName: 'Future Park Rangsit',
        province: 'ปทุมธานี',
        categories: ['เด็กและครอบครัว'],
        days: 84,
        status: 'DRAFT',
    },
];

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

        for (const event of events) {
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