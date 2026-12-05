import { randomBytes } from 'node:crypto';
import { hashPassword } from '../src/auth/password.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

const describeEvent = event => ({ id: String(event.id), slug: event.slug, title: event.title });

export async function createOrganizerVendorBrowserScenario(prisma) {
    const password = randomBytes(24).toString('hex');
    const fixtures = createPublicVisitorFixtures(prisma, await hashPassword(password));
    try {
        const organizerUser = await fixtures.user('ORGANIZER');
        const organizer = await fixtures.organizer(organizerUser);
        const otherOrganizer = await fixtures.user('ORGANIZER');
        const otherProfile = await fixtures.organizer(otherOrganizer);
        const visitor = await fixtures.user();
        const vendorUser = await fixtures.user('VENDOR');
        const vendor = await fixtures.vendor(vendorUser);
        const original = await fixtures.vendorCategory('ร้านอาหารออริจินัล');
        const replacement = await fixtures.vendorCategory('งานหัตถกรรม');
        await prisma.vendor_profile_categories.create({
            data: { vendor_profile_id: vendor.id, vendor_category_id: original.id },
        });

        const privateEvent = await fixtures.event(organizer, { status: 'VENDOR_OPEN', title: 'เปิดรับร้านค้าหมวดเดิม', province: 'Chiang Mai' });
        const published = await fixtures.event(organizer, { status: 'PUBLISHED', title: 'งานเผยแพร่ที่ยังรับร้านค้า' });
        const toPublish = await fixtures.event(organizer, {
            status: 'VENDOR_OPEN', title: 'มหกรรมงานฝีมือและผลิตภัณฑ์ชุมชนสร้างสรรค์จังหวัดเชียงใหม่',
            floor_plan_image_url: 'https://example.invalid/fixture-map.png',
        });
        const closed = await fixtures.event(organizer, {
            status: 'PUBLISHED', title: 'งานที่หมดเวลาจอง', booth_booking_end_at: new Date(Date.now() - 1000),
        });
        const history = await fixtures.event(organizer, { status: 'COMPLETED', title: 'งานที่จบแล้วของผู้จัดงาน' });
        const otherEvent = await fixtures.event(otherProfile, { status: 'DRAFT', title: 'ข้อมูลเฉพาะผู้จัดงานอีกบัญชี' });

        async function allow(event, category) {
            await prisma.event_allowed_vendor_categories.create({
                data: { event_id: event.id, vendor_category_id: category.id },
            });
        }
        await allow(privateEvent, original);
        await allow(published, original);
        await allow(published, replacement);
        await allow(toPublish, replacement);
        await allow(closed, replacement);
        for (const event of [privateEvent, published, closed]) await fixtures.booth(event);

        const booth = await fixtures.booth(toPublish, 'M3-A01');
        const occupied = await fixtures.booth(toPublish, 'M3-A02');
        const zone = await prisma.booth_zones.create({ data: { event_id: toPublish.id, name: 'โซนงานฝีมือ' } });
        await prisma.booths.update({ where: { id: booth.id }, data: { zone_id: zone.id } });
        await fixtures.ticketType(toPublish, { name: 'บัตรทดสอบสำหรับผู้จัดงาน', status: 'DRAFT' });
        const application = await prisma.vendor_applications.create({
            data: {
                event_id: toPublish.id, vendor_profile_id: vendor.id, booth_id: occupied.id,
                status: 'PAID_PENDING_REVIEW', application_message: 'ใบสมัครเก่าก่อนเปลี่ยนหมวดร้าน',
                organizer_note: 'fixture note for owner only',
            },
        });
        await prisma.booths.update({
            where: { id: occupied.id },
            data: { status: 'RESERVED_PENDING_REVIEW', held_by_application_id: application.id },
        });
        return {
            cleanup: fixtures.cleanup,
            fixture: {
                password, accounts: {
                    vendor: vendorUser.email, organizer: organizerUser.email, otherOrganizer: otherOrganizer.email, visitor: visitor.email,
                },
                organizerId: String(organizer.id), otherProfileId: String(otherProfile.id), vendorId: String(vendor.id),
                originalCategory: original.name, replacementCategory: replacement.name, replacementCategoryId: replacement.id,
                privateEvent: describeEvent(privateEvent), published: describeEvent(published), toPublish: describeEvent(toPublish),
                closed: describeEvent(closed), history: describeEvent(history), otherEvent: describeEvent(otherEvent),
                applicationId: application.id,
            },
        };
    } catch (error) {
        await fixtures.cleanup();
        throw error;
    }
}
