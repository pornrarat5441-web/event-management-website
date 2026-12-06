import { hashPassword } from '../auth/password.js';
import { lockEvent } from '../reservations/reservation-locks.js';

const base = 'eventhub-hosted-sandbox';
const accounts = [
    ['ORGANIZER', 'organizer'], ['VENDOR', 'vendor'], ['VISITOR', 'visitor'], ['VISITOR', 'visitor2'],
];
const scenarios = [
    ['market', 'ตลาดจำลอง EventHub'], ['cancel', 'กิจกรรมจำลองสำหรับทดสอบการยกเลิก'],
];
const email = alias => `${base}-${alias}@example.invalid`;
const slug = scenario => `${base}-${scenario}`;
const hour = 3_600_000;

async function addEvent(tx, organizer, category, scenario, title) {
    const now = Date.now();
    const event = await tx.events.create({ data: {
        organizer_profile_id: organizer.id, title, slug: slug(scenario), status: 'PUBLISHED',
        short_description: 'กิจกรรมสาธิต ข้อมูลและการชำระเงินเป็นการจำลอง',
        venue_name: 'ศูนย์กิจกรรมจำลอง', province: 'กรุงเทพมหานคร', published_at: new Date(now - hour),
        start_at: new Date(now + 24 * hour), end_at: new Date(now + 26 * hour),
        ticket_sale_start_at: new Date(now - hour), booth_booking_start_at: new Date(now - hour),
        booth_booking_end_at: new Date(now + 23 * hour),
    } });
    await tx.ticket_types.createMany({ data: [
        { event_id: event.id, name: 'บัตรสาธิตแบบชำระเงิน', price: '120.00', quantity_total: 30, status: 'ON_SALE' },
        { event_id: event.id, name: 'บัตรเข้าฟรี', price: '0.00', quantity_total: 30, status: 'ON_SALE' },
    ] });
    if (scenario === 'market') {
        await tx.event_allowed_vendor_categories.create({ data: { event_id: event.id, vendor_category_id: category.id } });
        const type = await tx.booth_types.create({ data: { event_id: event.id, name: 'บูธสาธิต', price: '350.00' } });
        await tx.booths.createMany({ data: ['DEMO-A1', 'DEMO-A2', 'DEMO-A3'].map(code => ({
            event_id: event.id, booth_type_id: type.id, booth_code: code,
        })) });
    }
    return { id: String(event.id), slug: event.slug };
}

export async function provisionHostedSample(prisma, env) {
    const passwords = accounts.map(([, alias]) => env[`EVENTHUB_DEMO_${alias.toUpperCase()}_PASSWORD`]);
    if (passwords.some(value => typeof value !== 'string' || Buffer.byteLength(value) < 20 || Buffer.byteLength(value) > 72)
        || new Set(passwords).size !== accounts.length) throw new Error('Four distinct sample passwords of 20 to 72 bytes are required');
    const hashes = await Promise.all(passwords.map(hashPassword));
    return prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1::int FROM hosted_demo.identity FOR UPDATE`;
        const existing = await tx.events.findMany({ where: { slug: { in: scenarios.map(([name]) => slug(name)) } },
            select: { slug: true, id: true, organizer_profile_relation: { select: { user_relation: { select: { email: true } } } } } });
        const users = accounts.map(([, alias]) => email(alias));
        if (existing.length === scenarios.length && existing.every(row => row.organizer_profile_relation.user_relation.email === email('organizer'))
            && await tx.users.count({ where: { email: { in: users } } }) === accounts.length) {
            return { created: false, users, events: existing.map(row => ({ id: String(row.id), slug: row.slug })) };
        }
        if (await tx.users.count() || await tx.events.count()) throw new Error('Synthetic sample provisioning requires an empty application database');
        const created = [];
        for (const [index, [role, alias]] of accounts.entries()) {
            created.push(await tx.users.create({ data: {
                email: email(alias), role, account_status: 'ACTIVE', first_name: 'Demo', last_name: alias,
                password_hash: hashes[index], email_verified_at: new Date(),
            } }));
        }
        const [organizerUser, vendorUser] = created;
        const organizer = await tx.organizer_profiles.create({ data: {
            user_id: organizerUser.id, organization_name: 'EventHub Demo Organizer',
        } });
        const vendor = await tx.vendor_profiles.create({ data: { user_id: vendorUser.id, shop_name: 'EventHub Demo Vendor', tax_id: 'DEMO-ONLY' } });
        const category = await tx.vendor_categories.create({ data: { name: 'สินค้าสาธิต' } });
        await tx.vendor_profile_categories.create({ data: { vendor_profile_id: vendor.id, vendor_category_id: category.id } });
        const events = [];
        for (const [scenario, title] of scenarios) events.push(await addEvent(tx, organizer, category, scenario, title));
        return { created: true, users, events };
    });
}

// Only the fixed synthetic market may change its schedule through this owner-only tool.
export function advanceHostedSample(prisma, stage) {
    if (!['open-check-in', 'complete-event'].includes(stage)) throw new Error('Unknown synthetic sample stage');
    return prisma.$transaction(async tx => {
        const event = await tx.events.findFirst({ where: { slug: slug('market'),
            organizer_profile_relation: { user_relation: { email: email('organizer') } } } });
        if (!event || !await lockEvent(tx, event.id)) throw new Error('Synthetic market is unavailable');
        const row = await tx.events.findUniqueOrThrow({ where: { id: event.id } });
        const next = stage === 'open-check-in' ? 'ONGOING' : 'COMPLETED';
        if (row.status === next) return { eventId: String(row.id), status: next };
        if ((stage === 'open-check-in' && row.status !== 'PUBLISHED') || (stage === 'complete-event' && row.status !== 'ONGOING')) {
            throw new Error('Synthetic market is in the wrong stage');
        }
        const now = Date.now();
        await tx.events.update({ where: { id: row.id }, data: { status: next,
            start_at: new Date(now - hour), end_at: new Date(now + (next === 'ONGOING' ? hour : -1000)), updated_at: new Date(now) } });
        return { eventId: String(row.id), status: next };
    });
}
