import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '../src/auth/password.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

export async function createBrowserScenario(prisma) {
    const password = randomBytes(24).toString('hex');
    const fixtures = createPublicVisitorFixtures(prisma, await hashPassword(password));
    try {
        const organizerUser = await fixtures.user('ORGANIZER');
        const organizer = await fixtures.organizer(organizerUser);
        const otherOrganizer = await fixtures.user('ORGANIZER');
        const visitor = await fixtures.user();
        const other = await fixtures.user();
        const vendorUser = await fixtures.user('VENDOR');
        const vendor = await fixtures.vendor(vendorUser);

        const free = await fixtures.event(organizer, { province: 'Bangkok' });
        const paid = await fixtures.event(organizer);
        const reserved = await fixtures.event(organizer);
        const soldOut = await fixtures.event(organizer);
        const privateVendor = await fixtures.event(organizer, { status: 'VENDOR_OPEN', published_at: null });
        const draft = await fixtures.event(organizer, { status: 'DRAFT', published_at: null });
        const unpublishedCancellation = await fixtures.event(organizer, { status: 'CANCELLED', published_at: null });
        const publishedCancellation = await fixtures.event(organizer, { status: 'CANCELLED', published_at: new Date() });
        const ongoing = await fixtures.event(organizer, { status: 'ONGOING' });
        const completed = await fixtures.event(organizer, { status: 'COMPLETED' });

        const category = await fixtures.category('Browser');
        await prisma.event_category_mappings.create({
            data: { event_id: free.id, event_category_id: category.id },
        });
        await fixtures.ticketType(free, { name: 'Browser free ticket', quantity_total: 1 });
        const paidType = await fixtures.ticketType(paid, { name: 'Browser paid ticket', price: 300, quantity_total: 1 });
        const expiredType = await fixtures.ticketType(reserved, { name: 'Browser expiring ticket', price: 175 });
        await fixtures.ticketType(soldOut, { name: 'Browser sold out', status: 'SOLD_OUT', quantity_total: 4 });
        const otherType = await fixtures.ticketType(reserved, { name: 'Other visitor ticket' });

        const vendorCategory = await fixtures.vendorCategory('Browser');
        await prisma.vendor_profile_categories.create({
            data: { vendor_profile_id: vendor.id, vendor_category_id: vendorCategory.id },
        });
        await prisma.event_allowed_vendor_categories.create({
            data: { event_id: privateVendor.id, vendor_category_id: vendorCategory.id },
        });
        await fixtures.booth(privateVendor);

        const orders = createTicketOrdersService({ prisma });
        async function book(event, type, account) {
            const { body } = await orders.createTicketOrder({
                userId: account.id,
                body: { eventId: String(event.id), ticketTypeId: String(type.id) },
                idempotencyKey: randomUUID(),
            });
            return body.data;
        }
        const expired = await book(reserved, expiredType, visitor);
        const otherOrder = await book(reserved, otherType, other);
        await prisma.ticket_orders.update({
            where: { id: BigInt(expired.id) },
            data: { payment_due_at: new Date(Date.now() - 60000) },
        });

        return {
            cleanup: fixtures.cleanup,
            fixture: {
                password, accounts: {
                    visitor: visitor.email,
                    other: other.email,
                    vendor: vendorUser.email,
                    organizer: organizerUser.email,
                    otherOrganizer: otherOrganizer.email,
                },
                free: { slug: free.slug, title: free.title },
                paid: { slug: paid.slug, id: String(paid.id), ticketTypeId: String(paidType.id) },
                visitorId: String(visitor.id),
                soldOut: { slug: soldOut.slug },
                privateVendor: { slug: privateVendor.slug, title: privateVendor.title, id: String(privateVendor.id) },
                draft: { slug: draft.slug, id: String(draft.id) },
                unpublishedCancellation: { slug: unpublishedCancellation.slug },
                publicEvents: [free, ongoing, completed, publishedCancellation].map(({ slug, title }) => ({ slug, title })),
                reserved: { slug: reserved.slug },
                categoryId: String(category.id),
                expiredOrderId: expired.id,
                otherOrderId: otherOrder.id,
                otherTicketId: otherOrder.ticketId,
            },
        };
    } catch (error) {
        await fixtures.cleanup();
        throw error;
    }
}
