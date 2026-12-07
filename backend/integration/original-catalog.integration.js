import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectLocalTestDatabase } from './local-test-database.js';
import { provisionOriginalCatalog } from './original-catalog.js';
import { createPublicEventsService } from '../src/events/public-events.service.js';
import { originalEventCategoryNames } from '../src/events/original-event-categories.js';
import { vendorBookingDecision, vendorBookableBooth } from '../src/events/vendor-booking-eligibility.js';

let db;

beforeAll(async () => {
    db = await connectLocalTestDatabase();
});
afterAll(async () => db?.$disconnect());

it('restores the original catalogue alongside legacy data and preserves identity on replay', async () => {
    const account = await db.users.create({ data: {
        email: 'eventhub-original-catalog-organizer@example.invalid', role: 'ORGANIZER',
        account_status: 'ACTIVE', first_name: 'Catalogue', last_name: 'Operator', password_hash: 'unused-in-test',
        organizer_profiles_user_id_back: { create: { organization_name: 'Bangkok Creative Space' } },
    }, include: { organizer_profiles_user_id_back: true } });
    const owner = account.organizer_profiles_user_id_back;
    const legacy = await db.event_categories.create({ data: { name: 'นำเสนอ · ศิลปะและงานออกแบบ' } });
    const oldEvent = await db.events.create({ data: {
        organizer_profile_id: owner.id, slug: 'existing-fixture', title: 'Existing fixture',
        status: 'PUBLISHED', published_at: new Date('2026-12-01T00:00:00Z'),
        start_at: new Date('2026-12-11T00:00:00Z'), end_at: new Date('2026-12-11T10:00:00Z'),
        event_category_mappings_event_id_back: { create: { event_category_id: legacy.id } },
    } });
    const service = createPublicEventsService({ prisma: db });
    expect((await service.listCategories()).data.map(c => c.name)).toEqual([legacy.name]);
    await expect(provisionOriginalCatalog(db, { makeNewBoothsAvailable: true }))
        .resolves.toEqual({ created: true, events: 12 });
    const idsBefore = await db.events.findMany({ orderBy: { id: 'asc' }, select: { id: true, slug: true } });
    await expect(provisionOriginalCatalog(db)).resolves.toEqual({ created: false, events: 12 });
    expect(await db.events.findMany({ orderBy: { id: 'asc' }, select: { id: true, slug: true } })).toEqual(idsBefore);
    const labels = await service.listCategories();
    expect(labels.meta.total).toBe(16);
    expect(new Set(labels.data.map(c => c.name))).toEqual(new Set(originalEventCategoryNames));
    const counts = await db.event_category_mappings.count();
    expect(counts).toBe(20);
    expect(await db.event_categories.count()).toBe(17);
    expect(await db.vendor_categories.count({ where: { is_active: true, parent_id: null } })).toBe(16);
    expect(await db.event_category_mappings.findUnique({
        where: { event_id_event_category_id: { event_id: oldEvent.id, event_category_id: legacy.id } },
    })).toBeTruthy();
    const result = await service.listEvents({ page: 1, pageSize: 20, categoryId: String(legacy.id) });
    expect(result.data.map(event => event.slug)).toEqual([oldEvent.slug]);
    const crafts = labels.data.find(category => category.name === 'ศิลปะและงานคราฟต์');
    const craftEvents = await service.listEvents({ page: 1, pageSize: 20, categoryId: crafts.id });
    expect(craftEvents.data.map(event => event.slug)).toEqual(['craft-and-coffee-fest', 'bangkok-art-market']);

    const event = await db.events.findUniqueOrThrow({ where: { slug: 'craft-and-coffee-fest' } });
    expect(event.start_at.toISOString()).toBe('2026-12-18T03:00:00.000Z');
    expect(event.organizer_profile_id).toBe(owner.id);
    const prices = await db.ticket_types.findMany({ orderBy: { price: 'asc' } });
    expect(prices.map(ticket => [ticket.name, ticket.price.toFixed(2)])).toEqual([
        ['Free Admission', '0.00'], ['Early Coffee Art', '100.00'],
    ]);
    const booths = await db.booths.findMany({ where: { event_id: event.id }, orderBy: { booth_code: 'asc' }, include: {
        zone_relation: true, booth_type_relation: true,
    } });
    expect(booths.map(booth => [booth.booth_code, booth.zone_relation.name, booth.booth_type_relation.price.toFixed(2)]))
        .toEqual([['A01', 'A', '2500.00'], ['B01', 'B', '2000.00']]);
    expect(booths.every(booth => booth.held_by_application_id === null)).toBe(true);
    expect(await db.payments.count()).toBe(0);
    expect(await db.ticket_orders.count()).toBe(0);

    const allowed = await db.vendor_categories.findFirstOrThrow({ where: { name: 'ศิลปะและงานคราฟต์' } });
    const vendor = await db.users.create({ data: {
        email: 'original-catalog-vendor@example.invalid', role: 'VENDOR',
        account_status: 'ACTIVE', first_name: 'Synthetic', last_name: 'Vendor', password_hash: 'unused-in-test',
        vendor_profiles_user_id_back: { create: { shop_name: 'Test shop' } },
    }, include: { vendor_profiles_user_id_back: true } });
    const now = new Date('2026-12-07T10:00:00Z');
    expect(await vendorBookingDecision(db, event.id, vendor.id, now)).toBe('VENDOR_CATEGORY_NOT_ALLOWED');
    await db.vendor_profile_categories.create({ data: {
        vendor_profile_id: vendor.vendor_profiles_user_id_back.id, vendor_category_id: allowed.id,
    } });
    expect(await vendorBookingDecision(db, event.id, vendor.id, now)).toBeNull();
    expect(await db.booths.count({ where: { event_id: event.id, ...vendorBookableBooth(now) } })).toBe(2);
    expect(await vendorBookingDecision(db, event.id, vendor.id, new Date('2026-12-11T00:00:00Z')))
        .toBe('BOOKING_NOT_OPEN');
});

it('refuses a colliding slug and missing isolated target identity before any further writes', async () => {
    const event = await db.events.findUniqueOrThrow({ where: { slug: 'craft-and-coffee-fest' } });
    await db.events.update({ where: { id: event.id }, data: { title: 'Existing local edit' } });
    await expect(provisionOriginalCatalog(db)).rejects.toThrow('slugs are partial, changed or owned');
    expect((await db.events.findUnique({ where: { id: event.id } })).title).toBe('Existing local edit');
    const directory = process.env.EVENTHUB_TEST_DATA_DIRECTORY;
    try {
        delete process.env.EVENTHUB_TEST_DATA_DIRECTORY;
        await expect(provisionOriginalCatalog(db)).rejects.toThrow('requires the isolated eventhub_test cluster');
    } finally {
        process.env.EVENTHUB_TEST_DATA_DIRECTORY = directory;
    }
    expect(await db.events.count()).toBe(13);
});
