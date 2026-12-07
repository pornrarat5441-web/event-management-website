import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import archive from '../prisma/seeds/original-catalog-archive.json' with { type: 'json' };
import { originalEvents } from '../prisma/seeds/original-event-data.js';
import { originalEventCategoryNames } from '../src/events/original-event-categories.js';

const vendorCategorySql = readFileSync(new URL('../prisma/seeds/vendor-categories.sql', import.meta.url), 'utf8');
const vendorCategoriesSource = /FOREACH category_name IN ARRAY ARRAY\[([\s\S]+?)\]/.exec(vendorCategorySql)?.[1];
const originalVendorCategoryNames = Array.from(vendorCategoriesSource?.matchAll(/'([^']+)'/g) ?? [], ([, name]) => name);
if (originalVendorCategoryNames.length !== 16 || new Set(originalVendorCategoryNames).size !== 16
    || originalEvents.length !== 12 || Object.keys(archive.events).length !== originalEvents.length) {
    throw new Error('Original catalogue sources are incomplete');
}

const ownerEmail = 'eventhub-original-catalog-organizer@example.invalid';
const slugs = originalEvents.map(event => event.slug);
const datesFromArchive = row => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, value === null ? null : new Date(value)]),
);

function restoreEventData(event, organizerId) {
    const dates = datesFromArchive(archive.events[event.slug].dates);
    if (!(dates.start_at < dates.end_at)) throw new Error('Invalid archived event dates');
    return {
        organizer_profile_id: organizerId,
        title: event.title,
        slug: event.slug,
        short_description: event.shortDescription,
        description: event.description,
        venue_name: event.venueName,
        province: event.province,
        max_attendees: 1000,
        status: event.status,
        ...dates,
    };
}

async function resolveCategories(tx) {
    await tx.event_categories.createMany({
        data: originalEventCategoryNames.map(name => ({ name })),
        skipDuplicates: true,
    });
    const events = await tx.event_categories.findMany({
        where: { name: { in: originalEventCategoryNames } },
        select: { name: true, id: true },
    });
    const vendor = await tx.vendor_categories.findMany({
        where: { name: { in: originalVendorCategoryNames }, parent_id: null },
        select: { name: true, id: true, is_active: true },
    });
    const vendors = new Map(vendor.map(row => [row.name, row]));
    if (vendors.size !== vendor.length || vendor.some(row => !row.is_active)) {
        throw new Error('Original vendor category conflicts with a duplicate or inactive target root');
    }
    for (const name of originalVendorCategoryNames) {
        if (!vendors.has(name)) {
            vendors.set(name, await tx.vendor_categories.create({ data: { name } }));
        }
    }
    return { events: new Map(events.map(row => [row.name, row.id])), vendors };
}

async function addArchivedInventory(tx, events, vendors, makeNewBoothsAvailable) {
    for (const { slug, data } of archive.tickets) {
        const { sale_start_at, sale_end_at, ...ticket } = data;
        await tx.ticket_types.create({ data: {
            ...ticket, event_id: events.get(slug),
            sale_start_at: sale_start_at && new Date(sale_start_at),
            sale_end_at: sale_end_at && new Date(sale_end_at),
        } });
    }
    const zones = new Map();
    for (const { sourceId, slug, data } of archive.boothZones) {
        zones.set(sourceId, (await tx.booth_zones.create({ data: { ...data, event_id: events.get(slug) } })).id);
    }
    const types = new Map();
    for (const { sourceId, slug, data } of archive.boothTypes) {
        types.set(sourceId, (await tx.booth_types.create({ data: { ...data, event_id: events.get(slug) } })).id);
    }
    for (const booth of archive.booths) {
        await tx.booths.create({ data: {
            event_id: events.get(booth.slug), zone_id: zones.get(booth.sourceZoneId),
            booth_type_id: types.get(booth.sourceTypeId), booth_code: booth.code, booth_name: booth.name,
            status: makeNewBoothsAvailable ? 'AVAILABLE' : 'UNAVAILABLE',
        } });
    }
    await tx.event_allowed_vendor_categories.createMany({ data: archive.allowedVendorCategories.map(({ slug, name }) => ({
        event_id: events.get(slug), vendor_category_id: vendors.get(name).id,
    })) });
}

export async function provisionOriginalCatalog(prisma, { makeNewBoothsAvailable = false } = {}) {
    return prisma.$transaction(async tx => {
        const [target] = await tx.$queryRaw`SELECT current_database() AS database, host(inet_server_addr()) AS host,
            current_setting('data_directory') AS directory`;
        const directory = process.env.EVENTHUB_TEST_DATA_DIRECTORY;
        if (!directory || target.directory !== directory || target.database !== 'eventhub_test' || target.host !== '127.0.0.1') {
            throw new Error('Original catalogue import requires the isolated eventhub_test cluster');
        }
        await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(1920709)) AS catalogue`;
        await tx.$executeRaw`LOCK TABLE vendor_categories IN SHARE ROW EXCLUSIVE MODE`;
        const owner = await tx.organizer_profiles.findFirst({
            where: { user_relation: { email: ownerEmail, role: 'ORGANIZER', account_status: 'ACTIVE' } },
            select: { id: true, organization_name: true },
        });
        if (owner?.organization_name !== 'Bangkok Creative Space') {
            throw new Error('The approved synthetic original catalogue organizer is missing');
        }
        const data = originalEvents.map(event => restoreEventData(event, owner.id));
        const existing = await tx.events.findMany({ where: { slug: { in: slugs } } });
        if (existing.length) {
            if (existing.length !== data.length || !data.every(row => {
                const current = existing.find(item => item.slug === row.slug);
                return current && Object.entries(row).every(([key, value]) => isDeepStrictEqual(current[key], value));
            })) {
                throw new Error('Original catalogue slugs are partial, changed or owned by another organizer');
            }
            return { created: false, events: existing.length };
        }
        const { events: categories, vendors } = await resolveCategories(tx);
        const eventBySlug = new Map();
        for (const [index, row] of data.entries()) {
            const event = await tx.events.create({ data: row });
            eventBySlug.set(row.slug, event.id);
            await tx.event_category_mappings.createMany({
                data: originalEvents[index].categories.map(name => ({
                    event_id: event.id, event_category_id: categories.get(name),
                })),
            });
        }
        await addArchivedInventory(tx, eventBySlug, vendors, makeNewBoothsAvailable);
        return { created: true, events: eventBySlug.size };
    }, { timeout: 30_000 });
}
