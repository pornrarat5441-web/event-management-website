import { randomBytes, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { hashPassword } from '../src/auth/password.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';
import { connectLocalTestDatabase } from './local-test-database.js';

export async function createPaymentBrowserScenario(prisma) {
    const password = randomBytes(24).toString('hex');
    const fixtures = createPublicVisitorFixtures(prisma, await hashPassword(password));
    try {
        const organizer = await fixtures.user('ORGANIZER');
        const owner = await fixtures.organizer(organizer);
        const visitor = await fixtures.user();
        const otherVisitor = await fixtures.user();
        const vendor = await fixtures.user('VENDOR');
        const profile = await fixtures.vendor(vendor);
        const otherVendor = await fixtures.user('VENDOR');
        const alternateProfile = await fixtures.vendor(otherVendor);
        const paid = await fixtures.event(owner, { title: 'M5 ทดสอบบัตรชำระเงิน' });
        const retry = await fixtures.event(owner, { title: 'M5 ทดสอบขอ QR ใหม่' });
        const late = await fixtures.event(owner, { title: 'M5 ทดสอบคืนยอดตั๋วล่าช้า' });
        const market = await fixtures.event(owner, { title: 'M5 ทดสอบชำระค่าบูธ' });
        const short = await fixtures.event(owner, { title: 'M5 ทดสอบคืนยอดบูธล่าช้า' });
        const type = await fixtures.ticketType(paid, { price: '29.95', name: 'M5 Paid Standard' });
        const retryType = await fixtures.ticketType(retry, { price: '123.45' });
        const lateType = await fixtures.ticketType(late, { price: '45.56' });
        const booth = await fixtures.booth(market, 'M5-A01');
        const shortBooth = await fixtures.booth(short, 'M5-B01');
        const category = await fixtures.vendorCategory('M5 browser');
        await prisma.vendor_profile_categories.createMany({
            data: [profile, alternateProfile].map(row => ({ vendor_profile_id: row.id, vendor_category_id: category.id })),
        });
        await prisma.event_allowed_vendor_categories.createMany({
            data: [market, short].map(row => ({ event_id: row.id, vendor_category_id: category.id })),
        });
        const orders = createTicketOrdersService({ prisma });
        const reserve = async (row, ticket) => {
            const result = await orders.createTicketOrder({ userId: visitor.id, idempotencyKey: randomUUID(),
                body: { eventId: String(row.id), ticketTypeId: String(ticket.id) } });
            return result.body.data.id;
        };
        const retryId = await reserve(retry, retryType);
        const lateId = await reserve(late, lateType);
        return { cleanup: fixtures.cleanup, fixture: {
            password, accounts: { visitor: visitor.email, otherVisitor: otherVisitor.email, vendor: vendor.email,
                otherVendor: otherVendor.email, organizer: organizer.email },
            visitorId: String(visitor.id), profileId: String(profile.id), alternateProfileId: String(alternateProfile.id),
            paid, type, market, short, retry, late, booth, shortBooth, retryId, lateId,
        } };
    } catch (error) {
        await fixtures.cleanup();
        throw error;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const prisma = await connectLocalTestDatabase();
    try {
        const { fixture } = await createPaymentBrowserScenario(prisma);
        await writeFile(process.argv[2], JSON.stringify(fixture, (_, value) => typeof value === 'bigint' ? String(value) : value, 2), { mode: 0o600 });
    } finally { await prisma.$disconnect(); }
}
