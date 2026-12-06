import { randomUUID } from 'node:crypto';

export function createPublicVisitorFixtures(prisma, passwordHash) {
    const namespace = `m2-${randomUUID()}`;
    const userIds = [];
    const eventIds = [];
    const categoryIds = [];
    const vendorCategoryIds = [];
    const boothIds = [];

    async function user(role = 'VISITOR') {
        const account = await prisma.users.create({
            data: {
                email: `${namespace}-${userIds.length}@example.invalid`,
                password_hash: passwordHash,
                first_name: role,
                last_name: 'Test',
                role,
                account_status: 'ACTIVE',
            },
        });
        userIds.push(account.id);
        return account;
    }

    async function organizer(account) {
        return prisma.organizer_profiles.create({
            data: {
                user_id: account.id,
                organization_name: 'Integration organizer',
                payout_account_no: 'private-fixture',
            },
        });
    }

    async function vendor(account) {
        return prisma.vendor_profiles.create({
            data: { user_id: account.id, shop_name: account.email, tax_id: 'private-fixture' },
        });
    }

    async function event(profile, values = {}) {
        const now = Date.now();
        const slug = `${namespace}-${eventIds.length}`;
        const created = await prisma.events.create({
            data: {
                organizer_profile_id: profile.id,
                title: `Event ${slug}`,
                slug,
                start_at: new Date(now + 3_600_000),
                end_at: new Date(now + 7_200_000),
                ticket_sale_start_at: new Date(now - 3_600_000),
                status: 'PUBLISHED',
                ...values,
            },
        });
        eventIds.push(created.id);
        return created;
    }

    function ticketType(event, values = {}) {
        return prisma.ticket_types.create({
            data: {
                event_id: event.id,
                name: 'Standard',
                price: 0,
                quantity_total: 2,
                max_per_order: 1,
                status: 'ON_SALE',
                ...values,
            },
        });
    }

    async function category(name) {
        const row = await prisma.event_categories.create({ data: { name: `${namespace} ${name}` } });
        categoryIds.push(row.id);
        return row;
    }

    async function vendorCategory(name, values = {}) {
        const row = await prisma.vendor_categories.create({ data: { name: `${namespace} ${name}`, ...values } });
        vendorCategoryIds.push(row.id);
        return row;
    }

    async function booth(event, boothCode = 'A1') {
        const type = await prisma.booth_types.create({
            data: { event_id: event.id, name: 'Integration booth', price: 100 },
        });
        const row = await prisma.booths.create({
            data: { event_id: event.id, booth_type_id: type.id, booth_code: boothCode },
        });
        boothIds.push(row.id);
        return row;
    }

    function vendorApplication(event, profile, booth, values = {}) {
        const createdAt = values.created_at ?? new Date();
        return prisma.vendor_applications.create({ data: {
            event_id: event.id, vendor_profile_id: profile.id, booth_id: booth.id,
            created_at: createdAt, amount_snapshot: '100.00',
            reservation_expires_at: new Date(+createdAt + 15 * 60_000),
            ...values,
        } });
    }

    async function cleanup() {
        const users = { in: userIds };
        const events = { in: eventIds };
        await prisma.$transaction(async tx => {
            await tx.idempotency_keys.deleteMany({ where: { user_id: users } });
            await tx.notifications.deleteMany({ where: { user_id: users } });
            await tx.refresh_tokens.deleteMany({ where: { session_relation: { user_id: users } } });
            await tx.auth_sessions.deleteMany({ where: { user_id: users } });
            await tx.favorites.deleteMany({ where: { user_id: users } });
            await tx.tickets.deleteMany({ where: { event_id: events } });
            const eventPayment = { OR: [{ ticket_order_relation: { event_id: events } }, { vendor_application_relation: { event_id: events } }] };
            const applications = await tx.vendor_applications.findMany({ where: { event_id: events }, select: { id: true } });
            const orders = await tx.ticket_orders.findMany({ where: { event_id: events }, select: { id: true } });
            const payments = await tx.payments.findMany({ where: eventPayment, select: { id: true } });
            const eventRows = await tx.sandbox_payment_events.findMany({ where: { payment: eventPayment }, select: { id: true } });
            const captures = await tx.payment_captures.findMany({ where: { payment: eventPayment }, select: { id: true } });
            const refunds = await tx.refunds.findMany({ where: { payment_relation: eventPayment }, select: { id: true } });
            await tx.reservation_exceptions.deleteMany({ where: { OR: [
                { resource_type: 'BOOTH', resource_id: { in: boothIds } },
                { resource_type: 'VENDOR_APPLICATION', resource_id: { in: applications.map(row => row.id) } },
                { resource_type: 'TICKET_ORDER', resource_id: { in: orders.map(row => row.id) } },
                { resource_type: 'PAYMENT', resource_id: { in: payments.map(row => row.id) } },
                { resource_type: 'PAYMENT_EVENT', resource_id: { in: eventRows.map(row => row.id) } },
                { resource_type: 'PAYMENT_CAPTURE', resource_id: { in: captures.map(row => row.id) } },
                { resource_type: 'SANDBOX_REFUND', resource_id: { in: refunds.map(row => row.id) } },
            ] } });
            await tx.sandbox_refund_intents.deleteMany({ where: { refund: { payment_relation: eventPayment } } });
            await tx.refunds.deleteMany({ where: { payment_relation: eventPayment } });
            await tx.payment_captures.deleteMany({ where: { payment: eventPayment } });
            await tx.sandbox_payment_events.deleteMany({ where: { payment: eventPayment } });
            await tx.sandbox_payment_intents.deleteMany({ where: { payment: eventPayment } });
            await tx.payments.deleteMany({ where: eventPayment });
            await tx.ticket_order_items.deleteMany({ where: { order_relation: { event_id: events } } });
            await tx.ticket_orders.deleteMany({ where: { event_id: events } });
            await tx.ticket_types.deleteMany({ where: { event_id: events } });
            await tx.booths.updateMany({ where: { id: { in: boothIds }, held_by_application_id: { not: null } }, data: { held_by_application_id: null } });
            await tx.vendor_applications.deleteMany({ where: { event_id: events } });
            await tx.booths.deleteMany({ where: { id: { in: boothIds } } });
            await tx.booth_types.deleteMany({ where: { event_id: events } });
            await tx.booth_zones.deleteMany({ where: { event_id: events } });
            await tx.vendor_products.deleteMany({ where: { vendor_profile_relation: { user_id: users } } });
            await tx.vendor_profile_categories.deleteMany({ where: { vendor_category_id: { in: vendorCategoryIds } } });
            await tx.vendor_profiles.deleteMany({ where: { user_id: users } });
            await tx.event_allowed_vendor_categories.deleteMany({ where: { event_id: events } });
            await tx.vendor_categories.deleteMany({ where: { id: { in: vendorCategoryIds } } });
            await tx.event_category_mappings.deleteMany({ where: { event_id: events } });
            await tx.event_categories.deleteMany({ where: { id: { in: categoryIds } } });
            await tx.event_images.deleteMany({ where: { event_id: events } });
            await tx.events.deleteMany({ where: { id: events } });
            await tx.organizer_profiles.deleteMany({ where: { user_id: users } });
            await tx.users.deleteMany({ where: { id: users } });
        });
    }

    return { namespace, user, organizer, vendor, event, ticketType, category, vendorCategory, booth, vendorApplication, cleanup };
}
