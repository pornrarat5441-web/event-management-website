import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { hashPassword } from '../src/auth/password.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { createVendorCategoriesService } from '../src/categories/vendor-categories.service.js';
import { createOrganizerEventsService } from '../src/events/organizer-events.service.js';
import { createPublicEventsService } from '../src/events/public-events.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createVendorApplicationsService } from '../src/vendorApplication/vendor-applications.service.js';
import { createVendorProfilesService } from '../src/vendor-profiles/vendor-profiles.service.js';
import { createVendorProductsService } from '../src/vendor-products/vendor-products.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

let prisma, server, base, password, passwordHash, auth, authConfig, fixtures;
let owner, vendor, vendorAccount, ownerAccount, ownerToken, vendorToken, category;

beforeAll(async () => {
    prisma = await connectLocalTestDatabase();
    password = randomBytes(24).toString('hex');
    passwordHash = await hashPassword(password);
    authConfig = loadAuthConfig({
        NODE_ENV: 'test', JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        JWT_ISSUER: 'm3-integration', JWT_AUDIENCE: 'm3-integration',
    });
    auth = createAuthService({
        prisma, authConfig, accessTokenService: createAccessTokenService(authConfig),
        dummyPasswordHash: passwordHash,
    });
    server = createApp({
        apiLimit: 600, authConfig, authService: auth,
        organizerEventsService: createOrganizerEventsService({ prisma }),
        publicEventsService: createPublicEventsService({ prisma }),
        vendorProfilesService: createVendorProfilesService({ prisma }),
        vendorProductsService: createVendorProductsService({ prisma }),
        vendorCategoriesService: createVendorCategoriesService({ prisma }),
        vendorApplicationsService: createVendorApplicationsService({ prisma }),
        paymentsService: createPaymentsService({ prisma }),
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
});

async function login(account) {
    return (await auth.login({ email: account.email, password })).data.accessToken;
}

beforeEach(async () => {
    fixtures = createPublicVisitorFixtures(prisma, passwordHash);
    ownerAccount = await fixtures.user('ORGANIZER');
    owner = await fixtures.organizer(ownerAccount);
    vendorAccount = await fixtures.user('VENDOR');
    vendor = await fixtures.vendor(vendorAccount);
    ownerToken = await login(ownerAccount);
    vendorToken = await login(vendorAccount);
    category = await fixtures.vendorCategory('Eligible');
    await prisma.vendor_profile_categories.create({
        data: { vendor_profile_id: vendor.id, vendor_category_id: category.id },
    });
});

afterEach(async () => {
    vi.useRealTimers();
    await fixtures?.cleanup();
});

afterAll(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await prisma?.$disconnect();
});

async function api(path, { token, body, method = 'GET', key } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json().catch(() => null) };
}

const profilePath = '/api/me/vendor-profile';
const productPath = '/api/me/vendor-products';
const eventsPath = '/api/organizer/events';
const patchProfile = (body, token = vendorToken) => api(profilePath, { method: 'PATCH', token, body });
const publish = (event, token = ownerToken, key = randomUUID(), body = {}) => api(`${eventsPath}/${event.id}/publish`, { method: 'POST', token, key, body });
const allow = (event, entry = category) => prisma.event_allowed_vendor_categories.create({
    data: { event_id: event.id, vendor_category_id: entry.id },
});
const application = (event, booth, status = 'CONFIRMED') => fixtures.vendorApplication(
    event, vendor, booth, { status, organizer_note: 'private-note-fixture' },
);
const apply = (event, booth, key = randomUUID()) => api('/api/vendor-applications', {
    method: 'POST', token: vendorToken, key, body: { eventId: String(event.id), boothId: String(booth.id) },
});

it('reads only the signed-in Vendor and atomically validates profile fields and replacement categories', async () => {
    const replacement = await fixtures.vendorCategory('Replacement');
    const inactive = await fixtures.vendorCategory('Inactive', { is_active: false });
    const child = await fixtures.vendorCategory('Child', { parent_id: category.id });
    expect(await api(profilePath, { token: vendorToken })).toMatchObject({
        status: 200, cache: 'no-store', body: { data: { id: String(vendor.id), taxId: 'private-fixture' } },
    });
    expect((await api(profilePath, { token: ownerToken })).status).toBe(403);
    expect((await api(profilePath)).status).toBe(401);
    for (const invalid of [
        {}, { role: 'ORGANIZER' }, { userId: String(ownerAccount.id) }, { shopName: '' }, { contactEmail: 'invalid' },
        { logoUrl: 'http://example.invalid/logo' }, { categoryIds: [] }, { categoryIds: ['9223372036854775808'] },
        { categoryIds: [String(child.id)] }, { categoryIds: [String(inactive.id)] },
        { categoryIds: [String(category.id), String(category.id)] },
    ]) expect((await patchProfile(invalid)).status).toBe(422);
    expect(await patchProfile({ shopName: 'Updated Shop', contactEmail: 'shop@example.invalid', categoryIds: [String(replacement.id)] }))
        .toMatchObject({ status: 200, cache: 'no-store', body: { data: { shopName: 'Updated Shop' } } });
    expect(await prisma.vendor_profile_categories.findMany({ where: { vendor_profile_id: vendor.id } }))
        .toEqual([{ vendor_profile_id: vendor.id, vendor_category_id: replacement.id }]);
    expect((await api(profilePath, { token: vendorToken })).body.data.contactEmail).toBe('shop@example.invalid');
    await prisma.vendor_profile_categories.create({ data: { vendor_profile_id: vendor.id, vendor_category_id: child.id } });
    expect((await patchProfile({ categoryIds: [String(child.id)] })).status).toBe(200);
    expect((await patchProfile({ categoryIds: [String(replacement.id)] })).status).toBe(200);
    expect((await patchProfile({ categoryIds: [String(child.id)] })).status).toBe(422);
});

it('rolls back category replacement when the profile update fails', async () => {
    const replacement = await fixtures.vendorCategory('Rollback');
    const faulty = prisma.$extends({
        query: {
            vendor_profiles: {
                async update({ args, query }) {
                    await query(args);
                    throw new Error('profile-update-fixture');
                },
            },
        },
    });
    await expect(createVendorProfilesService({ prisma: faulty }).updateMine(vendorAccount.id, {
        shopName: 'Rollback shop', categoryIds: [String(replacement.id)],
    })).rejects.toThrow('profile-update-fixture');
    expect((await prisma.vendor_profiles.findUnique({ where: { id: vendor.id } })).shop_name).toBe(vendor.shop_name);
    expect((await prisma.vendor_profile_categories.findFirst({ where: { vendor_profile_id: vendor.id } })).vendor_category_id).toBe(category.id);
});

it('keeps product management owner scoped, paginated and decimal-accurate through racing update and delete', async () => {
    const second = await fixtures.user('VENDOR');
    const otherVendor = await fixtures.vendor(second);
    const otherToken = await login(second);
    const otherProduct = await prisma.vendor_products.create({ data: { vendor_profile_id: otherVendor.id, name: 'Other shop' } });
    for (const body of [
        { name: 'Bad', price: -0.01 }, { name: 'Bad', price: 1.001 }, { name: 'Bad', price: 10_000_000_000 },
        { name: 'Bad', vendorProfileId: String(otherVendor.id) }, { name: 'Bad', imageUrl: 'ftp://example.invalid/file' },
    ]) expect((await api(productPath, { method: 'POST', token: vendorToken, body })).status).toBe(422);
    const created = await api(productPath, { method: 'POST', token: vendorToken, body: { name: 'Iced tea', price: 19.99 } });
    expect(created).toMatchObject({ status: 201, cache: 'no-store', body: { data: { price: 19.99 } } });
    const id = created.body.data.id;
    const item = productPath + '/' + id;
    expect((await api(item, { token: vendorToken })).status).toBe(200);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
        const body = method === 'PATCH' ? { name: 'Unauthorized' } : undefined;
        expect((await api(item, { token: otherToken, method, body })).status).toBe(404);
    }
    expect((await api(item, { token: vendorToken, method: 'PATCH', body: { price: 0, isActive: false } })).status).toBe(200);
    expect((await api(productPath + '?pageSize=1&isActive=true', { token: vendorToken })).body.meta.totalItems).toBe(0);
    expect((await api(productPath + '?pageSize=1&isActive=false', { token: vendorToken })).body.data[0].price).toBe(0);
    expect((await api(item, { token: vendorToken, method: 'PATCH', body: { isActive: true, price: null } })).body.data.price).toBeNull();
    const [changed, deleted] = await Promise.all([
        api(item, { token: vendorToken, method: 'PATCH', body: { name: 'Racing edit' } }),
        api(item, { token: vendorToken, method: 'DELETE' }),
    ]);
    expect([200, 404]).toContain(changed.status);
    expect(deleted.status).toBe(204);
    expect(await prisma.vendor_products.findUnique({ where: { id: BigInt(id) } })).toBeNull();
    expect((await prisma.vendor_products.findUniqueOrThrow({ where: { id: otherProduct.id } })).name).toBe('Other shop');
});

it('limits public Vendor profiles, shops and products to ACTIVE confirmed public participants', async () => {
    const hidden = await fixtures.event(owner, { status: 'VENDOR_OPEN' });
    await application(hidden, await fixtures.booth(hidden));
    const profile = '/api/vendors/' + vendor.id;
    const products = profile + '/products';
    expect((await api(profile)).status).toBe(404);
    expect((await api(products)).status).toBe(404);
    expect((await api('/api/events/by-slug/' + hidden.slug, { token: vendorToken })).body.data.shops).toEqual([]);
    const event = await fixtures.event(owner);
    await application(event, await fixtures.booth(event), 'PAID_PENDING_REVIEW');
    await application(event, await fixtures.booth(hidden, 'CROSS-EVENT'));
    expect((await api(profile)).status).toBe(404);
    await application(event, await fixtures.booth(event, 'B2'));
    await application(event, await fixtures.booth(event, 'B3'));
    await prisma.vendor_profiles.update({ where: { id: vendor.id }, data: { shop_name: 'Public shop', contact_email: 'shop@example.invalid', address_line: 'private-address' } });
    for (const [name, active] of [['Old product', true], ['Hidden', false], ['New product', true]]) {
        await prisma.vendor_products.create({ data: { vendor_profile_id: vendor.id, is_active: active, name } });
    }
    const publicProfile = await api(profile);
    expect(publicProfile).toMatchObject({ status: 200, cache: 'no-store', body: { data: { contactEmail: 'shop@example.invalid' } } });
    expect(JSON.stringify(publicProfile.body)).not.toMatch(/private|organizerNote/);
    expect((await api(products + '?pageSize=1')).body.data.map(row => row.name)).toEqual(['New product']);
    expect((await api(products + '?page=2&pageSize=1')).body.data.map(row => row.name)).toEqual(['Old product']);
    expect((await api(products + '?isActive=false')).status).toBe(422);
    expect((await api('/api/events/by-slug/' + event.slug)).body.data.shops.map(shop => shop.boothCode)).toEqual(['B2', 'B3']);
    await prisma.users.update({ where: { id: vendorAccount.id }, data: { account_status: 'SUSPENDED' } });
    expect((await api(profile)).status).toBe(404);
    expect((await api(products)).status).toBe(404);
    expect((await api('/api/events/by-slug/' + event.slug)).body.data.shops).toEqual([]);
});

it('applies the same exact category, window and positive booth rules before counts and direct applications', async () => {
    const now = new Date();
    vi.setSystemTime(now);
    const parent = await fixtures.vendorCategory('Parent');
    const child = await fixtures.vendorCategory('Child', { parent_id: category.id });
    const inactive = await fixtures.vendorCategory('Inactive', { is_active: false });
    await prisma.vendor_profile_categories.create({ data: { vendor_profile_id: vendor.id, vendor_category_id: inactive.id } });
    const cases = [
        { name: 'Start inclusive', status: 'VENDOR_OPEN', start: now, expected: true },
        { name: 'Nullable PUBLISHED', status: 'PUBLISHED', expected: true },
        { name: 'End exclusive', end: now, code: 'BOOKING_NOT_OPEN' },
        { name: 'Event start exclusive', eventStart: now, code: 'BOOKING_NOT_OPEN' },
        { name: 'Unopened', start: new Date(+now + 1000), code: 'BOOKING_NOT_OPEN' },
        { name: 'Empty', categories: [], code: 'VENDOR_CATEGORY_NOT_ALLOWED' },
        { name: 'Wrong', categories: [parent], code: 'VENDOR_CATEGORY_NOT_ALLOWED' },
        { name: 'Child mismatch', categories: [child], code: 'VENDOR_CATEGORY_NOT_ALLOWED' },
        { name: 'Inactive', categories: [inactive], code: 'VENDOR_CATEGORY_NOT_ALLOWED' },
        { name: 'Free booth', price: 0, code: 'BOOTH_UNAVAILABLE' },
        { name: 'Blocked booth', boothStatus: 'UNAVAILABLE', code: 'BOOTH_UNAVAILABLE' },
        { name: 'Booth with a zone from another event', badReference: true, code: 'BOOTH_UNAVAILABLE' },
    ];
    const expected = [];
    for (const row of cases) {
        const event = await fixtures.event(owner, {
            title: fixtures.namespace + ' ' + row.name, status: row.status || 'PUBLISHED',
            booth_booking_start_at: row.start ?? null, booth_booking_end_at: row.end ?? null,
            ...(row.eventStart && { start_at: row.eventStart }),
        });
        const booth = await fixtures.booth(event);
        for (const entry of row.categories || [category]) await allow(event, entry);
        if (row.price === 0) await prisma.booth_types.update({ where: { id: booth.booth_type_id }, data: { price: 0 } });
        if (row.boothStatus) await prisma.booths.update({ where: { id: booth.id }, data: { status: row.boothStatus } });
        if (row.badReference) {
            const privateEvent = await fixtures.event(owner, { status: 'DRAFT' });
            const zone = await prisma.booth_zones.create({ data: { event_id: privateEvent.id, name: 'Private fixture zone' } });
            await prisma.booths.update({ where: { id: booth.id }, data: { zone_id: zone.id } });
        }
        const details = await api('/api/events/' + event.id, { token: vendorToken });
        expect(details.body.data.vendorBooking.blockedBy).toBe(row.code === 'BOOTH_UNAVAILABLE' ? null : row.code ?? null);
        const booths = await api('/api/events/' + event.id + '/booths', { token: vendorToken });
        if (row.badReference) expect(booths.body.data).toEqual([]);
        else expect(booths.body.data[0].canBook).toBe(Boolean(row.expected));
        const filteredBooths = await api('/api/events/' + event.id + '/booths?bookableForMe=true', { token: vendorToken });
        expect(filteredBooths.body.meta.totalItems).toBe(row.expected ? 1 : 0);
        if (row.expected) expected.push({ event, booth });
        else expect((await apply(event, booth)).body.error).toBe(row.code);
    }
    const lookup = `/api/events?q=${fixtures.namespace}&bookableForMe=true&pageSize=1`;
    for (const [i, { event }] of expected.entries()) {
        expect((await api(lookup + '&page=' + (i + 1), { token: vendorToken })).body).toMatchObject({
            data: [{ id: String(event.id) }], meta: { totalItems: 2, totalPages: 2 },
        });
    }
    expect((await api(lookup)).status).toBe(401);
    expect((await api(lookup, { token: ownerToken })).status).toBe(403);
    const visitor = await fixtures.user();
    expect((await api(lookup, { token: await login(visitor) })).status).toBe(403);
    expect((await api('/api/events/' + expected[1].event.id + '/booths?bookableForMe=true')).status).toBe(401);
    for (const { event, booth } of expected) expect((await apply(event, booth)).status).toBe(201);
    const missingProfile = await fixtures.user('VENDOR');
    expect((await api(lookup, { token: await login(missingProfile) })).body.meta.totalItems).toBe(0);
});

it('allows multiple distinct booths, safely replays, and rebooks an unpaid cancelled booth with preserved history', async () => {
    const event = await fixtures.event(owner, { status: 'VENDOR_OPEN' });
    await allow(event);
    const first = await fixtures.booth(event, 'A01');
    const second = await fixtures.booth(event, 'A02');
    const key = randomUUID();
    const firstResult = await apply(event, first, key);
    expect(firstResult.status).toBe(201);
    expect((await apply(event, first, key)).body).toEqual(firstResult.body);
    expect(await apply(event, first)).toMatchObject({ status: 409, body: { error: 'BOOTH_UNAVAILABLE' } });
    expect((await apply(event, second)).status).toBe(201);
    const id = firstResult.body.data.id;
    expect((await api('/api/vendor-applications/' + id + '/cancel', {
        method: 'POST', key: randomUUID(), token: vendorToken, body: {},
    })).status).toBe(200);
    const rebooked = await apply(event, first);
    expect(rebooked.status).toBe(201);
    expect(rebooked.body.data.id).not.toBe(id);
    expect(await prisma.vendor_applications.count({ where: { event_id: event.id, vendor_profile_id: vendor.id } })).toBe(3);
    const saved = await patchProfile({ categoryIds: [String((await fixtures.vendorCategory('New category')).id)] });
    expect(saved.status).toBe(200);
    expect((await api(`/api/events?q=${event.slug}&bookableForMe=true`, { token: vendorToken })).body.meta.totalItems).toBe(0);
    expect((await api('/api/vendor/applications', { token: vendorToken })).body).toHaveLength(3);
    expect((await api('/api/me/vendor-applications', { token: vendorToken })).body.meta.totalItems).toBe(3);
    expect((await api('/api/vendor-applications/' + id, { token: vendorToken })).body.data.status).toBe('CANCELLED');
});

it('keeps failed or unresolved refunds unavailable and allows a released booth after a completed refund', async () => {
    const event = await fixtures.event(owner);
    const booth = await fixtures.booth(event);
    await allow(event);
    const rejected = await application(event, booth, 'REJECTED');
    const payment = await prisma.payments.create({
        data: {
            payment_no: fixtures.namespace, vendor_application_id: rejected.id, payer_user_id: vendorAccount.id,
            amount: 100, status: 'PAID', paid_at: new Date(), qr_payload: 'fixture-payment-marker',
        },
    });
    const refund = await prisma.refunds.create({
        data: { refund_no: fixtures.namespace, payment_id: payment.id, amount: 100, reason: 'Fixture', status: 'FAILED' },
    });
    expect((await apply(event, booth)).body.error).toBe('BOOTH_UNAVAILABLE');
    await prisma.refunds.update({ where: { id: refund.id }, data: { status: 'COMPLETED' } });
    await prisma.booths.update({ where: { id: booth.id }, data: { status: 'REFUND_HOLD' } });
    expect((await apply(event, booth)).body.error).toBe('BOOTH_UNAVAILABLE');
    await prisma.booths.update({ where: { id: booth.id }, data: { status: 'AVAILABLE' } });
    expect((await apply(event, booth)).status).toBe(201);
    expect((await prisma.vendor_applications.findUnique({ where: { id: rejected.id } })).status).toBe('REJECTED');
});

it('uses owner scopes and endpoint-specific pagination for profile, events, booths, tickets and applications', async () => {
    const event = await fixtures.event(owner, {
        status: 'DRAFT', title: 'Owned sample', floor_plan_image_url: 'https://example.invalid/map.png',
    });
    const otherAccount = await fixtures.user('ORGANIZER');
    const otherProfile = await fixtures.organizer(otherAccount);
    const unrelated = await fixtures.event(otherProfile);
    const otherToken = await login(otherAccount);
    const visitorToken = await login(await fixtures.user());
    const archived = await fixtures.event(owner, { status: 'CANCELLED' });
    const zone = await prisma.booth_zones.create({ data: { event_id: event.id, name: 'Main stand' } });
    const otherZone = await prisma.booth_zones.create({ data: { event_id: unrelated.id, name: 'Other stand' } });
    const booth = await fixtures.booth(event);
    await prisma.booths.update({ where: { id: booth.id }, data: { zone_id: zone.id } });
    const hiddenTicket = await fixtures.ticketType(event, { status: 'DRAFT', price: 99 });
    const app = await application(event, booth, 'PAID_PENDING_REVIEW');
    const payment = await prisma.payments.create({
        data: { payment_no: fixtures.namespace, vendor_application_id: app.id, payer_user_id: vendorAccount.id, amount: 100, status: 'PAID', qr_payload: 'private-fixture-qr' },
    });
    const eventPath = eventsPath + '/' + event.id;
    const applicationPath = '/api/vendor-applications/' + app.id;

    const profile = await api('/api/me/organizer-profile', { token: ownerToken });
    expect(profile).toMatchObject({ status: 200, cache: 'no-store', body: { data: { id: String(owner.id) } } });
    expect(profile.body.data).not.toHaveProperty('payoutAccountNo');
    const noProfile = await fixtures.user('ORGANIZER');
    const noProfileToken = await login(noProfile);
    expect((await api('/api/me/organizer-profile', { token: noProfileToken })).body.error).toBe('ORGANIZER_PROFILE_NOT_FOUND');
    expect((await api(eventsPath, { token: noProfileToken })).body.data).toEqual([]);
    expect((await api(eventsPath, { token: 'invalid' })).status).toBe(401);
    expect((await api(eventsPath, { token: visitorToken })).status).toBe(403);
    expect((await api(eventsPath, { token: vendorToken })).status).toBe(403);
    expect((await api(eventsPath)).status).toBe(401);
    expect((await api(eventsPath + '?page=1&limit=1', { token: ownerToken })).body.pagination).toEqual({ page: 1, limit: 1, hasNextPage: true });
    expect((await api(eventsPath + '?page=2&limit=1', { token: ownerToken })).body.data[0].id).toBe(String(event.id));
    expect((await api(eventsPath + '?status=COMPLETED,CANCELLED', { token: ownerToken })).body.data.map(row => row.id)).toEqual([String(archived.id)]);
    expect((await api(eventsPath + '?upcoming=true', { token: ownerToken })).body.data.map(row => row.id)).toEqual([String(event.id)]);
    expect((await api(eventsPath + '?q=owned', { token: ownerToken })).body.data.map(row => row.id)).toEqual([String(event.id)]);
    expect((await api(eventsPath + '?organizerProfileId=' + otherProfile.id, { token: ownerToken })).status).toBe(400);
    for (const path of [eventPath, eventPath + '/booths', eventPath + '/ticket-types', eventPath + '/vendor-applications', applicationPath]) {
        expect((await api(path, { token: otherToken })).status).toBe(404);
    }
    expect((await api(eventPath, { token: ownerToken })).body.data.floorPlanImageUrl).toBe('https://example.invalid/map.png');
    expect((await api(eventPath + '/booths?zoneId=' + otherZone.id, { token: ownerToken })).status).toBe(422);
    const readBooths = await api(eventPath + '/booths?zoneId=' + zone.id, { token: ownerToken });
    expect(readBooths.body).toMatchObject({ zones: [{ id: String(zone.id) }], data: [{ boothCode: 'A1', storedStatus: 'AVAILABLE' }] });
    expect((await api(eventPath + '/ticket-types', { token: ownerToken })).body.data[0])
        .toMatchObject({ id: String(hiddenTicket.id), storedStatus: 'DRAFT', pendingQuantity: 0 });
    expect((await api('/api/events/' + event.id + '/ticket-types')).status).toBe(404);
    const list = await api(eventPath + '/vendor-applications?status=PAID_PENDING_REVIEW', { token: ownerToken });
    expect(list).toMatchObject({ status: 200, cache: 'no-store', body: { data: [{ paymentStatus: 'PAID', organizerNote: 'private-note-fixture' }] } });
    expect(JSON.stringify(list.body)).not.toContain('private-fixture-qr');
    expect((await api(applicationPath, { token: vendorToken })).body.data).not.toHaveProperty('organizerNote');
    expect((await api(applicationPath, { token: ownerToken })).body.data.organizerNote).toBe('private-note-fixture');
    expect((await api('/api/payments/' + payment.id, { token: vendorToken })).body.data.qrPayload).toBeNull();
    expect((await api('/api/payments', {
        token: vendorToken, method: 'POST', key: randomUUID(), body: { vendorApplicationId: String(app.id) },
    })).status).toBe(503);
    expect((await api(eventsPath, { method: 'POST', token: ownerToken, body: { title: 'Forbidden' } })).status).toBe(404);
});

it('publishes DRAFT and VENDOR_OPEN, keeps eligible booking and preserves inventory and timestamp', async () => {
    const draft = await fixtures.event(owner, { status: 'DRAFT' });
    const event = await fixtures.event(owner, { status: 'VENDOR_OPEN', booth_booking_start_at: new Date(Date.now() - 1000) });
    await allow(event);
    const booth = await fixtures.booth(event);
    const second = await fixtures.booth(event, 'A2');
    await fixtures.ticketType(event, { quantity_total: 10, price: 100 });
    const reservation = await apply(event, booth);
    expect(reservation.status).toBe(201);
    const before = await prisma.booths.findMany({ where: { event_id: event.id }, orderBy: { id: 'asc' } });
    const draftPublish = await publish(draft);
    expect(draftPublish).toMatchObject({ status: 200, cache: 'no-store', body: { data: { status: 'PUBLISHED' } } });
    const key = randomUUID();
    expect((await api('/api/events/' + event.id)).status).toBe(404);
    const first = await publish(event, ownerToken, key);
    expect(first.body.data.publishedAt).toBeTruthy();
    expect((await publish(event, ownerToken, key)).body).toEqual(first.body);
    expect((await publish(event)).body.data.publishedAt).toBe(first.body.data.publishedAt);
    expect((await api('/api/events/' + event.id)).status).toBe(200);
    expect((await api(`/api/events?q=${event.slug}&bookableForMe=true`, { token: vendorToken })).body.meta.totalItems).toBe(1);
    expect(await prisma.booths.findMany({ where: { event_id: event.id }, orderBy: { id: 'asc' } })).toEqual(before);
    expect((await prisma.ticket_types.findFirst({ where: { event_id: event.id } })).quantity_total).toBe(10);
    expect(await prisma.payments.count({ where: { vendor_application_relation: { event_id: event.id } } })).toBe(0);
    expect((await api('/api/vendor-applications/' + reservation.body.data.id, { token: vendorToken })).body.data.status).toBe('PENDING_PAYMENT');
    expect((await apply(event, second)).status).toBe(201);
    const another = await fixtures.organizer(await fixtures.user('ORGANIZER'));
    await prisma.events.update({ where: { id: event.id }, data: { organizer_profile_id: another.id } });
    expect((await publish(event, ownerToken, key)).status).toBe(404);
});

it('rejects invalid publication state, dates, configuration, credentials, ownership and body', async () => {
    const event = await fixtures.event(owner, { status: 'DRAFT' });
    expect((await publish(event, '', randomUUID())).status).toBe(401);
    expect((await publish(event, vendorToken)).status).toBe(403);
    expect((await publish(event, await login(await fixtures.user()))).status).toBe(403);
    expect((await publish(event, await login(await fixtures.user('ORGANIZER')))).status).toBe(404);
    expect((await publish(event, ownerToken, '')).status).toBe(422);
    expect((await publish(event, ownerToken, 'invalid-key')).status).toBe(422);
    expect((await publish(event, ownerToken, randomUUID(), { status: 'PUBLISHED' })).status).toBe(422);
    expect((await publish({ id: 'bad-id' })).status).toBe(400);
    for (const status of ['CANCELLED', 'ONGOING', 'COMPLETED']) {
        expect((await publish(await fixtures.event(owner, { status }))).body.error).toBe('INVALID_STATE');
    }
    for (const values of [
        { title: ' ' }, { start_at: new Date(Date.now() - 10_000) }, { end_at: new Date() },
        { booth_booking_start_at: new Date(Date.now() + 1000), booth_booking_end_at: new Date() },
        { max_attendees: -1 },
    ]) expect((await publish(await fixtures.event(owner, { status: 'DRAFT', ...values }))).body.error).toBe('EVENT_NOT_READY');
    const wrongBooth = await fixtures.booth(event);
    const other = await fixtures.event(owner);
    const foreignZone = await prisma.booth_zones.create({ data: { event_id: other.id, name: 'Wrong Zone' } });
    await prisma.booths.update({ where: { id: wrongBooth.id }, data: { zone_id: foreignZone.id } });
    expect((await publish(event)).body.error).toBe('EVENT_NOT_READY');
    await prisma.users.update({ where: { id: ownerAccount.id }, data: { account_status: 'SUSPENDED' } });
    expect((await publish(event)).status).toBe(403);
});

it('rolls back publication and idempotency together when the post-write transaction fails', async () => {
    const event = await fixtures.event(owner, { status: 'DRAFT' });
    const key = randomUUID();
    const faulty = prisma.$extends({
        query: {
            idempotency_keys: {
                async create({ args, query }) {
                    await query(args);
                    throw new Error('publication-rollback-fixture');
                },
            },
        },
    });
    await expect(createOrganizerEventsService({ prisma: faulty }).publish({
        userId: ownerAccount.id, eventId: String(event.id), idempotencyKey: key,
    })).rejects.toThrow('publication-rollback-fixture');
    expect(await prisma.events.findUnique({ where: { id: event.id } })).toMatchObject({ status: 'DRAFT', published_at: null });
    expect(await prisma.idempotency_keys.count({ where: { user_id: ownerAccount.id, idempotency_key: key } })).toBe(0);
    expect((await api('/api/events/' + event.id)).status).toBe(404);
    expect((await publish(event, ownerToken, key)).status).toBe(200);
});

it('serializes competing publication requests on an actual row lock and exposes the result after commit', async () => {
    const event = await fixtures.event(owner, { status: 'DRAFT' });
    const locked = Promise.withResolvers();
    const release = Promise.withResolvers();
    const blocker = prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`;
        locked.resolve();
        await release.promise;
    });
    await Promise.race([locked.promise, blocker]);
    const key = randomUUID();
    const first = publish(event, ownerToken, key);
    const next = publish(event);
    try {
        const expires = Date.now() + 4000;
        let waiting = 0;
        while (Date.now() < expires) {
            const [result] = await prisma.$queryRaw`
                SELECT count(*)::int AS count FROM pg_stat_activity
                WHERE datname = current_database() AND wait_event_type = 'Lock'
                AND query LIKE '%FOR UPDATE OF e%' AND query LIKE '%organizer_profiles%'
            `;
            waiting = result.count;
            if (waiting >= 2) break;
            await delay(25);
        }
        expect(waiting).toBeGreaterThanOrEqual(2);
        expect((await api('/api/events/' + event.id)).status).toBe(404);
        expect(await publish(event, ownerToken, key)).toMatchObject({ status: 409, body: { error: 'REQUEST_IN_PROGRESS' } });
    } finally {
        release.resolve();
        await blocker;
        const results = await Promise.all([first, next]);
        expect(results.map(result => result.status)).toEqual([200, 200]);
        const state = await prisma.events.findUniqueOrThrow({ where: { id: event.id } });
        expect(state.status).toBe('PUBLISHED');
        expect(results.map(result => result.body.data.publishedAt)).toEqual(Array(2).fill(state.published_at.toISOString()));
    }
    expect((await api('/api/events/' + event.id)).status).toBe(200);
});

it('rejects expired tokens, revoked sessions and throttles requests before business handlers', async () => {
    vi.setSystemTime(new Date(Date.now() + 20 * 60_000));
    const expired = await api(profilePath, { token: vendorToken });
    expect(expired.status).toBe(401);
    vi.useRealTimers();
    await prisma.auth_sessions.updateMany({ where: { user_id: ownerAccount.id }, data: { revoked_at: new Date() } });
    expect((await api(eventsPath, { token: ownerToken })).status).toBe(401);
    const limited = createApp({ apiLimit: 1 }).listen(0, '127.0.0.1');
    try {
        await once(limited, 'listening');
        const url = `http://127.0.0.1:${limited.address().port}/api/health`;
        expect((await fetch(url)).status).toBe(200);
        const response = await fetch(url);
        expect(response.status).toBe(429);
        expect((await response.json()).error).toBe('RATE_LIMITED');
    } finally {
        await new Promise(resolve => limited.close(resolve));
    }
});

it('projects expired holds without mutation and reuses only a correctly linked unpaid expired hold', async () => {
    const event = await fixtures.event(owner, { status: 'VENDOR_OPEN' });
    const booth = await fixtures.booth(event);
    await allow(event);
    const expiry = new Date(Date.now() - 5000);
    const old = await fixtures.vendorApplication(event, vendor, booth, {
        status: 'PENDING_PAYMENT', created_at: new Date(+expiry - 600_000), reservation_expires_at: expiry,
    });
    await prisma.booths.update({
        where: { id: booth.id },
        data: { status: 'PAYMENT_HOLD', held_by_application_id: old.id, hold_expires_at: expiry },
    });
    expect((await api(`${eventsPath}/${event.id}/booths?status=AVAILABLE`, { token: ownerToken })).body.data[0])
        .toMatchObject({ status: 'AVAILABLE', storedStatus: 'PAYMENT_HOLD', currentApplicationId: String(old.id), holdExpiresAt: expiry.toISOString() });
    expect((await prisma.booths.findUniqueOrThrow({ where: { id: booth.id } })).status).toBe('PAYMENT_HOLD');
    expect((await prisma.vendor_applications.findUniqueOrThrow({ where: { id: old.id } })).status).toBe('PENDING_PAYMENT');
    expect((await api('/api/events/' + event.id + '/booths', { token: vendorToken })).body.data[0].canBook).toBe(true);
    const newReservation = await apply(event, booth);
    expect(newReservation.status).toBe(201);
    expect(newReservation.body.data.id).not.toBe(String(old.id));
    expect((await prisma.vendor_applications.findUniqueOrThrow({ where: { id: old.id } })).status).toBe('PAYMENT_EXPIRED');
});
