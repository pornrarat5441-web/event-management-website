import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '../src/auth/password.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

export async function createReservationBrowserScenario(prisma) {
    const password = randomBytes(24).toString('hex');
    const fixtures = createPublicVisitorFixtures(prisma, await hashPassword(password));
    try {
        const owner = await fixtures.user('ORGANIZER');
        const organizer = await fixtures.organizer(owner);
        const vendorAccount = await fixtures.user('VENDOR');
        const vendor = await fixtures.vendor(vendorAccount);
        const unrelated = await fixtures.user('VENDOR');
        const otherVendor = await fixtures.vendor(unrelated);
        const visitor = await fixtures.user();
        const event = await fixtures.event(organizer, { title: 'งานจองบูธทดสอบ ระบบคงยอดและกำหนดเวลา' });
        const short = await fixtures.event(organizer, { title: 'งานทดสอบบูธหมดเวลา' });
        const ticket = await fixtures.event(organizer, { title: 'งานทดสอบบัตรหมดเวลา' });
        const category = await fixtures.vendorCategory('M4 browser');
        await prisma.vendor_profile_categories.createMany({
            data: [vendor, otherVendor].map(profile => ({ vendor_profile_id: profile.id, vendor_category_id: category.id })),
        });
        await prisma.event_allowed_vendor_categories.createMany({
            data: [event, short].map(row => ({ event_id: row.id, vendor_category_id: category.id })),
        });
        const first = await fixtures.booth(event, 'M4-A01');
        const second = await fixtures.booth(event, 'M4-A02');
        const expiring = await fixtures.booth(short, 'M4-B01');
        await prisma.booth_types.update({ where: { id: first.booth_type_id }, data: { price: '29.95' } });
        const type = await fixtures.ticketType(ticket, { price: 120, quantity_total: 1 });
        const orders = createTicketOrdersService({ prisma });
        const { body } = await orders.createTicketOrder({
            userId: visitor.id, idempotencyKey: randomUUID(),
            body: { eventId: String(ticket.id), ticketTypeId: String(type.id) },
        });
        return {
            cleanup: fixtures.cleanup,
            fixture: {
                password, accounts: { vendor: vendorAccount.email, otherVendor: unrelated.email, organizer: owner.email, visitor: visitor.email },
                vendorProfileId: String(vendor.id), vendorUserId: String(vendorAccount.id), otherVendorProfileId: String(otherVendor.id),
                event, short, first, second, expiring, orderId: BigInt(body.data.id),
            },
        };
    } catch (error) {
        await fixtures.cleanup();
        throw error;
    }
}
