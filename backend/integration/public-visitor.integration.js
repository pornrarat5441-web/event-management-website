import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { hashPassword } from '../src/auth/password.js';
import { createVendorCategoriesService } from '../src/categories/vendor-categories.service.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { createPublicEventsService } from '../src/events/public-events.service.js';
import { createOrganizerEventsService } from '../src/events/organizer-events.service.js';
import { createFavoritesService } from '../src/favorites/favorites.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createTicketsService } from '../src/tickets/tickets.service.js';
import { createVendorApplicationsService } from '../src/vendorApplication/vendor-applications.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

let prisma;
let server;
let base;
let auth;
let orders;
let fixtures;
let owner;
let first;
let second;
let password;
let passwordHash;

beforeAll(async () => {
    prisma = await connectLocalTestDatabase();
    password = randomBytes(24).toString('hex');
    passwordHash = await hashPassword(password);
    const authConfig = loadAuthConfig({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        JWT_ISSUER: 'm2-integration',
        JWT_AUDIENCE: 'm2-integration',
    });
    auth = createAuthService({
        prisma, authConfig, accessTokenService: createAccessTokenService(authConfig),
        dummyPasswordHash: passwordHash,
    });

    orders = createTicketOrdersService({ prisma });
    const app = createApp({
        apiLimit: 1000,
        authConfig,
        authService: auth,
        checkDatabase: () => prisma.$queryRaw`SELECT 1`,
        organizerEventsService: createOrganizerEventsService({ prisma }),
        publicEventsService: createPublicEventsService({ prisma }),
        favoritesService: createFavoritesService({ prisma }),
        ticketOrdersService: orders,
        ticketsService: createTicketsService({ prisma }),
        paymentsService: createPaymentsService({ prisma }),
        vendorCategoriesService: createVendorCategoriesService({ prisma }),
        vendorApplicationsService: createVendorApplicationsService({ prisma }),
    });

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
    fixtures = createPublicVisitorFixtures(prisma, passwordHash);
    owner = await fixtures.organizer(await fixtures.user('ORGANIZER'));
    first = await fixtures.user();
    second = await fixtures.user();
});

afterEach(async () => {
    await fixtures?.cleanup();
});

afterAll(async () => {
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }
    await prisma?.$disconnect();
});

async function login(user) {
    const { data } = await auth.login({ email: user.email, password });
    return data.accessToken;
}

async function api(path, { token, body, key, method = 'GET' } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    if (body) headers['Content-Type'] = 'application/json';

    const response = await fetch(base + path, {
        method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    return {
        status: response.status,
        headers: response.headers,
        body: response.status === 204 ? null : await response.json(),
    };
}

function book(event, type, user = first, key = randomUUID(), service = orders) {
    return service.createTicketOrder({
        userId: user.id,
        idempotencyKey: key,
        body: { eventId: String(event.id), ticketTypeId: String(type.id) },
    });
}

function cancel(orderId, user = first, key = randomUUID()) {
    return orders.cancelTicketOrder({ userId: user.id, orderId, idempotencyKey: key });
}

async function inventory(event) {
    const event_id = event.id;
    return {
        orders: await prisma.ticket_orders.count({ where: { event_id } }),
        items: await prisma.ticket_order_items.count({ where: { order_relation: { event_id } } }),
        tickets: await prisma.tickets.count({ where: { event_id } }),
    };
}

async function waitForRowLocks(table, count) {
    const expires = Date.now() + 4000;
    do {
        const [waiting] = await prisma.$queryRaw`
            SELECT count(*)::integer AS count FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'
            AND query LIKE ${`%FROM ${table}%`} AND query LIKE '%FOR UPDATE%'
        `;
        if (waiting.count >= count) return;
        await delay(20);
    } while (Date.now() < expires);
    throw new Error('Concurrent requests did not reach the PostgreSQL row lock');
}

async function whileRowLocked(lock, operation) {
    const locked = Promise.withResolvers();
    const release = Promise.withResolvers();
    const blocker = prisma.$transaction(async tx => {
        await lock(tx);
        locked.resolve();
        await release.promise;
    });
    try {
        await Promise.race([locked.promise, blocker]);
        await operation();
    } finally {
        release.resolve();
        await blocker;
    }
}

function lockEvent(event, operation) {
    return whileRowLocked(
        tx => tx.$queryRaw`SELECT id FROM events WHERE id = ${event.id} FOR UPDATE`,
        operation,
    );
}

function expectOneBooking(results, rejectedCode) {
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(result => result.status === 'rejected')).toMatchObject([
        { reason: { code: rejectedCode } },
    ]);
}

describe('Public discovery and favorites on PostgreSQL', () => {
    it('returns only the authenticated Visitor profile and rejects a guest', async () => {
        expect((await api('/api/auth/me')).status).toBe(401);
        const { body, status } = await api('/api/auth/me', { token: await login(first) });
        expect(status).toBe(200);
        expect(body.data).toMatchObject({
            id: String(first.id), email: first.email, firstName: 'VISITOR',
            lastName: 'Test', role: 'VISITOR', accountStatus: 'ACTIVE',
        });
        expect(JSON.stringify(body)).not.toMatch(/password|accessToken|refreshToken|sessionId/);
    });

    it('enforces C02 on lists, IDs, slugs, ticket types and booths for every role', async () => {
        const records = await Promise.all([
            ['DRAFT', false], ['VENDOR_OPEN', false], ['PUBLISHED', true],
            ['ONGOING', true], ['COMPLETED', true], ['CANCELLED', true], ['CANCELLED', false],
        ].map(async ([status, wasPublished], index) => {
            const event = await fixtures.event(owner, {
                status, slug: `${fixtures.namespace}-visibility-${index}`,
                published_at: wasPublished ? new Date() : null,
                title: fixtures.namespace + ' visibility',
            });
            await fixtures.ticketType(event);
            await fixtures.booth(event);
            return event;
        }));

        for (const [token, vendor] of [
            [undefined, false], [await login(first), false],
            [await login(await fixtures.user('ORGANIZER')), false],
            [await login(await fixtures.user('VENDOR')), true],
        ]) {
            const { body } = await api(`/api/events?q=${fixtures.namespace}`, { token });
            const visible = [2, 3, 4, 5, ...(vendor ? [1] : [])].map(index => String(records[index].id));
            expect(body.data.map(event => event.id).sort()).toEqual(visible.sort());

            for (const event of records) {
                const expected = visible.includes(String(event.id)) ? 200 : 404;
                for (const path of [
                    `/api/events/${event.id}`, `/api/events/by-slug/${event.slug}`,
                    `/api/events/${event.id}/ticket-types`, `/api/events/${event.id}/booths`,
                ]) {
                    const response = await api(path, { token });
                    expect(response.status).toBe(expected);
                    expect(JSON.stringify(response.body)).not.toMatch(/private-fixture|qrToken|payoutAccountNo/);
                    if (response.status === 200 && event.status === 'VENDOR_OPEN' && path.endsWith('/ticket-types')) {
                        expect(response.body.data[0].canBook).toBe(false);
                    }
                }
            }
        }

        const invalid = 'invalid-token';
        for (const path of [
            '/api/events', `/api/events/${records[1].id}`, `/api/events/by-slug/${records[1].slug}`,
            `/api/events/${records[1].id}/ticket-types`, `/api/events/${records[1].id}/booths`,
        ]) {
            expect((await api(path, { token: invalid })).status).toBe(401);
        }

        const ownerToken = await login({ email: (await prisma.users.findUnique({ where: { id: owner.user_id } })).email });
        const unrelatedToken = await login(await fixtures.user('ORGANIZER'));
        for (const index of [0, 1, 6]) {
            const path = `/api/organizer/events/${records[index].id}`;
            expect((await api(path, { token: ownerToken })).status).toBe(200);
            expect((await api(path, { token: unrelatedToken })).status).toBe(404);
        }
        expect((await api('/api/events?bookableForMe=true')).status).toBe(401);
        expect((await api('/api/events?bookableForMe=true', { token: await login(first) })).status).toBe(403);
        expect((await api('/api/events/invalid')).status).toBe(422);
    });

    it('uses database categories, applies search/date/province filters and paginates', async () => {
        const category = await fixtures.category('Craft');
        const otherCategory = await fixtures.category('Other');
        let vendorCategory = await fixtures.vendorCategory('Craft');
        if (vendorCategory.id === category.id) vendorCategory = await fixtures.vendorCategory('Craft');
        const baseTime = Date.now() + 86_400_000;
        const matching = [];
        for (let index = 0; index < 4; index++) {
            const start_at = new Date(baseTime + index * 3_600_000);
            const event = await fixtures.event(owner, {
                province: index === 2 ? 'Chiang Mai' : 'Bangkok', start_at,
                end_at: new Date(start_at.getTime() + 3_600_000),
            });
            await prisma.event_category_mappings.create({
                data: { event_id: event.id, event_category_id: index === 3 ? otherCategory.id : category.id },
            });
            if (index < 2) matching.push(event);
        }

        const categories = await api('/api/event-categories');
        expect(categories.body.data).toContainEqual({ id: String(category.id), name: category.name, icon: null });
        expect(categories.body.data.filter(entry => entry.name === category.name)).toHaveLength(1);
        const vendorCategories = await api('/api/vendor-categories');
        expect(vendorCategories.body.data).toContainEqual({
            id: String(vendorCategory.id), name: category.name, parentId: null,
        });
        const filters = new URLSearchParams({
            q: 'CRAFT', categoryId: String(category.id), province: 'Bangkok',
            startFrom: new Date(baseTime).toISOString(),
            startTo: new Date(baseTime + 3 * 3_600_000).toISOString(),
            pageSize: '1', page: '2',
        });
        const { body } = await api(`/api/events?${filters}`);
        expect(body.meta).toEqual({ page: 2, pageSize: 1, totalItems: 2, totalPages: 2 });
        expect(body.data[0].id).toBe(String(matching[1].id));
        const empty = await api('/api/events?q=no-event-' + fixtures.namespace);
        expect(empty.body.data).toEqual([]);
    });

    it('keeps visibility separate from the existing eligible Vendor booking filter after publication', async () => {
        const account = await fixtures.user('VENDOR');
        const vendor = await fixtures.vendor(account);
        const category = await fixtures.vendorCategory('eligible');
        const token = await login(account);
        await prisma.vendor_profile_categories.create({
            data: { vendor_profile_id: vendor.id, vendor_category_id: category.id },
        });
        const ids = [];
        for (const status of ['VENDOR_OPEN', 'PUBLISHED']) {
            const event = await fixtures.event(owner, { status });
            ids.push(String(event.id));
            await fixtures.booth(event);
            await prisma.event_allowed_vendor_categories.create({
                data: { event_id: event.id, vendor_category_id: category.id },
            });
        }
        const hiddenByEligibility = await fixtures.event(owner, { status: 'VENDOR_OPEN' });
        const filter = `/api/events?q=${fixtures.namespace}`;
        const bookable = await api(filter + '&bookableForMe=true', { token });
        expect(bookable.body.data.map(event => event.id).sort()).toEqual(ids.sort());
        expect((await api(filter, { token })).body.data.map(event => event.id)).toContain(String(hiddenByEligibility.id));

        for (const status of ['DRAFT', 'CANCELLED']) {
            const hidden = await fixtures.event(owner, { status, published_at: null });
            const booth = await fixtures.booth(hidden);
            expect(await api('/api/vendor-applications', {
                method: 'POST', token, key: randomUUID(),
                body: { eventId: String(hidden.id), boothId: String(booth.id) },
            })).toMatchObject({ status: 404, body: { error: 'EVENT_NOT_FOUND' } });
        }

        await prisma.users.update({ where: { id: account.id }, data: { account_status: 'SUSPENDED' } });
        expect((await api(`/api/events/${hiddenByEligibility.id}`, { token })).status).toBe(403);
    });

    it('lists only confirmed vendors and active products without private fields', async () => {
        const event = await fixtures.event(owner);
        const confirmed = await fixtures.vendor(await fixtures.user('VENDOR'));
        const pending = await fixtures.vendor(await fixtures.user('VENDOR'));
        for (const [index, profile] of [confirmed, pending].entries()) {
            const booth = await fixtures.booth(event, `B${index}`);
            await fixtures.vendorApplication(event, profile, booth, {
                status: index === 0 ? 'CONFIRMED' : 'PENDING_PAYMENT', organizer_note: 'private-fixture',
            });
        }
        await prisma.vendor_products.createMany({
            data: [
                { vendor_profile_id: confirmed.id, name: 'Public product', is_active: true },
                { vendor_profile_id: confirmed.id, name: 'Hidden product', is_active: false },
            ],
        });
        const { body } = await api(`/api/events/by-slug/${event.slug}`);
        expect(body.data.shops).toHaveLength(1);
        expect(body.data.shops[0].products.map(product => product.name)).toEqual(['Public product']);
        expect(JSON.stringify(body)).not.toMatch(/private-fixture|taxId|organizerNote/);
    });

    it('scopes favorite state to active Visitors, deduplicates, sorts and hides nonpublic events', async () => {
        const token = await login(first);
        const otherToken = await login(second);
        const event = await fixtures.event(owner);
        const next = await fixtures.event(owner);
        const hidden = await fixtures.event(owner, { status: 'VENDOR_OPEN' });
        const former = await fixtures.event(owner);
        const path = `/api/me/favorites/${event.id}`;

        expect((await api(path, { method: 'PUT', body: {} })).status).toBe(401);
        for (const role of ['VENDOR', 'ORGANIZER']) {
            const denied = await login(await fixtures.user(role));
            expect((await api(path, { method: 'PUT', body: {}, token: denied })).status).toBe(403);
            expect((await api('/api/me/favorites', { token: denied })).status).toBe(403);
        }
        expect((await api(`/api/me/favorites/${hidden.id}`, { token, method: 'PUT', body: {} })).status).toBe(404);

        const saves = await Promise.all([1, 2].map(() => api(path, { token, method: 'PUT', body: {} })));
        expect(saves.map(save => save.status)).toEqual([200, 200]);
        expect(await prisma.favorites.count({ where: { user_id: first.id, event_id: event.id } })).toBe(1);

        for (const item of [next, former]) {
            expect((await api(`/api/me/favorites/${item.id}`, { token, method: 'PUT', body: {} })).status).toBe(200);
        }
        await prisma.favorites.updateMany({ where: { user_id: first.id }, data: { created_at: new Date() } });
        await prisma.events.update({ where: { id: former.id }, data: { status: 'DRAFT' } });
        const result = await api('/api/me/favorites?page=1&pageSize=1', { token });
        expect(result.body.meta).toMatchObject({ totalItems: 2, totalPages: 2 });
        expect(result.body.data[0].id).toBe(String(next.id));
        expect((await api('/api/me/favorites', { token: otherToken })).body.data).toEqual([]);
        await prisma.users.update({ where: { id: second.id }, data: { account_status: 'DISABLED' } });
        expect((await api('/api/me/favorites', { token: otherToken })).status).toBe(403);

        for (let index = 0; index < 2; index++) {
            expect((await api(path, { token, method: 'DELETE' })).status).toBe(204);
        }
        expect((await api(`/api/me/favorites/${former.id}`, { token, method: 'DELETE' })).status).toBe(204);
        expect(await prisma.favorites.count({ where: { user_id: first.id } })).toBe(1);
    });
});

describe('Visitor booking transactions on PostgreSQL', () => {
    it.each(['same account', 'last ticket', 'last event-wide seat'])(
        'serializes competing requests for the %s',
        async (scenario) => {
            const event = await fixtures.event(owner, { max_attendees: scenario === 'last event-wide seat' ? 1 : null });
            const type = await fixtures.ticketType(event, { quantity_total: scenario === 'last ticket' ? 1 : 4 });
            const otherType = scenario === 'last ticket' ? type : await fixtures.ticketType(event);
            let competing;

            await lockEvent(event, async () => {
                competing = Promise.allSettled([
                    book(event, type, first),
                    book(event, otherType, scenario === 'same account' ? first : second),
                ]);
                await waitForRowLocks('events', 2);
            });

            expectOneBooking(await competing, scenario === 'same account' ? 'TICKET_ALREADY_BOOKED' : 'TICKET_SOLD_OUT');
            expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 1 });
        },
    );

    it('reports an in-flight key, replays a lost response and rejects changed payload', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event);
        const otherType = await fixtures.ticketType(event);
        const key = randomUUID();
        let request;
        await lockEvent(event, async () => {
            request = book(event, type, first, key);
            request.catch(() => {});
            await waitForRowLocks('events', 1);
            await expect(book(event, type, first, key)).rejects.toMatchObject({ code: 'REQUEST_IN_PROGRESS' });
        });

        const committed = await request;
        const replay = await book(event, type, first, key);
        expect(replay).toEqual({ ...committed, replayed: true });
        expect(replay.body.data).toMatchObject({ status: 'CONFIRMED', totalAmount: 0, ticketId: expect.any(String) });
        await expect(book(event, otherType, first, key)).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 1 });
        expect(await prisma.payments.count({ where: { ticket_order_relation: { event_id: event.id } } })).toBe(0);
    });

    it('rolls back order, item, ticket and key if issuance fails after inserting the ticket', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event);
        const key = randomUUID();
        const failingPrisma = prisma.$extends({
            query: {
                notifications: {
                    create() {
                        throw new Error('Injected issuance failure');
                    },
                },
            },
        });
        await expect(book(event, type, first, key, createTicketOrdersService({ prisma: failingPrisma })))
            .rejects.toThrow('Injected issuance failure');
        expect(await inventory(event)).toEqual({ orders: 0, items: 0, tickets: 0 });
        expect(await prisma.idempotency_keys.count({ where: { user_id: first.id } })).toBe(0);
        expect((await book(event, type, first, key)).body.data.ticketId).toEqual(expect.any(String));
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 1 });
    });

    it('rolls back an order if the item write fails and permits a same-key retry', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event);
        const key = randomUUID();
        const failingPrisma = prisma.$extends({
            query: {
                ticket_order_items: {
                    create() {
                        throw new Error('Injected item failure');
                    },
                },
            },
        });
        await expect(book(event, type, first, key, createTicketOrdersService({ prisma: failingPrisma })))
            .rejects.toThrow('Injected item failure');
        expect(await inventory(event)).toEqual({ orders: 0, items: 0, tickets: 0 });
        expect(await prisma.idempotency_keys.count({ where: { user_id: first.id } })).toBe(0);
        expect((await book(event, type, first, key)).body.data.status).toBe('CONFIRMED');
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 1 });
    });

    it('isolates the same key across accounts and operations and revalidates after the key expires', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event, { price: 100, quantity_total: 2 });
        const key = randomUUID();
        const firstOrder = (await book(event, type, first, key)).body.data;
        const secondOrder = (await book(event, type, second, key)).body.data;
        expect(firstOrder.id).not.toBe(secondOrder.id);

        await prisma.idempotency_keys.updateMany({
            where: { user_id: first.id, request_path: '/api/ticket-orders' },
            data: { expires_at: new Date(Date.now() - 1) },
        });
        await expect(book(event, type, first, key)).rejects.toMatchObject({ code: 'PENDING_ORDER_EXISTS' });
        expect(await inventory(event)).toEqual({ orders: 2, items: 2, tickets: 0 });
        expect((await cancel(firstOrder.id, first, key)).body.data.status).toBe('CANCELLED');
        const retry = await book(event, type, first, key);
        expect(retry.replayed).toBe(false);
        expect(retry.body.data.id).not.toBe(firstOrder.id);
        expect(await prisma.idempotency_keys.count({ where: { idempotency_key: key } })).toBe(3);
        expect(await inventory(event)).toEqual({ orders: 3, items: 3, tickets: 0 });
    });

    it('will not replay an accepted HTTP order after the actor loses authorization', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event);
        const request = {
            method: 'POST', token: await login(first), key: randomUUID(),
            body: { eventId: String(event.id), ticketTypeId: String(type.id) },
        };
        expect((await api('/api/ticket-orders', request)).status).toBe(201);
        expect((await api('/api/ticket-orders', { ...request, token: null })).status).toBe(401);
        await prisma.users.update({ where: { id: first.id }, data: { account_status: 'SUSPENDED' } });
        expect((await api('/api/ticket-orders', request)).status).toBe(403);
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 1 });
    });

    it('includes the sale opening instant and excludes the type close, event close and event start instants', async () => {
        const clock = Date.now();
        const opens = new Date(clock + 10_000);
        const typeCloses = new Date(clock + 20_000);
        const eventCloses = new Date(clock + 30_000);
        const starts = new Date(clock + 40_000);
        const event = await fixtures.event(owner, { start_at: starts, ticket_sale_end_at: eventCloses });
        const type = await fixtures.ticketType(event, { sale_start_at: opens, sale_end_at: typeCloses });
        const other = await fixtures.ticketType(event);
        const withoutDeadline = await fixtures.event(owner, { start_at: starts });
        const untilStart = await fixtures.ticketType(withoutDeadline);

        vi.useFakeTimers({ toFake: ['Date'] });
        try {
            vi.setSystemTime(new Date(opens.getTime() - 1));
            await expect(book(event, type)).rejects.toMatchObject({ code: 'TICKET_SALES_NOT_OPEN' });
            vi.setSystemTime(opens);
            expect((await book(event, type)).body.data.status).toBe('CONFIRMED');
            vi.setSystemTime(typeCloses);
            await expect(book(event, type, second)).rejects.toMatchObject({ code: 'TICKET_SALES_NOT_OPEN' });
            vi.setSystemTime(eventCloses);
            await expect(book(event, other, second)).rejects.toMatchObject({ code: 'TICKET_SALES_NOT_OPEN' });
            vi.setSystemTime(starts);
            await expect(book(withoutDeadline, untilStart, second)).rejects.toMatchObject({ code: 'TICKET_SALES_NOT_OPEN' });
        } finally {
            vi.useRealTimers();
        }
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 1 });
        expect(await inventory(withoutDeadline)).toEqual({ orders: 0, items: 0, tickets: 0 });
    });

    it('rejects mismatched types, unsellable statuses, closed windows and client overrides', async () => {
        const event = await fixtures.event(owner);
        const other = await fixtures.event(owner);
        const type = await fixtures.ticketType(event);
        await expect(book(other, type)).rejects.toMatchObject({ code: 'TICKET_TYPE_NOT_FOUND' });

        for (const [status, code] of [
            ['DRAFT', 'TICKET_TYPE_NOT_FOUND'], ['SOLD_OUT', 'TICKET_SOLD_OUT'], ['CLOSED', 'TICKET_SALES_NOT_OPEN'],
        ]) {
            const unavailable = await fixtures.ticketType(event, { status });
            await expect(book(event, unavailable)).rejects.toMatchObject({ code });
        }
        const closed = await fixtures.ticketType(event, { sale_end_at: new Date(Date.now() - 1000) });
        await expect(book(event, closed)).rejects.toMatchObject({ code: 'TICKET_SALES_NOT_OPEN' });

        const token = await login(first);
        for (const field of ['userId', 'price', 'quantity', 'status', 'paymentState']) {
            const result = await api('/api/ticket-orders', {
                method: 'POST', token, key: randomUUID(),
                body: { eventId: String(event.id), ticketTypeId: String(type.id), [field]: 1 },
            });
            expect([400, 422]).toContain(result.status);
        }
        expect(await inventory(event)).toEqual({ orders: 0, items: 0, tickets: 0 });
    });

    it('rejects rebooking after a used, refunded or historically paid ticket', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event, { quantity_total: 4 });
        const { body: { data: confirmed } } = await book(event, type);
        await prisma.tickets.update({ where: { id: BigInt(confirmed.ticketId) }, data: { status: 'USED' } });
        await expect(book(event, type)).rejects.toMatchObject({ code: 'TICKET_ALREADY_BOOKED' });
        await prisma.tickets.update({ where: { id: BigInt(confirmed.ticketId) }, data: { status: 'REFUNDED' } });
        await prisma.ticket_orders.update({ where: { id: BigInt(confirmed.id) }, data: { status: 'REFUNDED' } });
        await expect(book(event, type)).rejects.toMatchObject({ code: 'TICKET_ALREADY_BOOKED' });

        const paid = await fixtures.ticketType(event, { price: 100 });
        const { body: { data: pending } } = await book(event, paid, second);
        await prisma.ticket_orders.update({
            where: { id: BigInt(pending.id) }, data: { payment_due_at: null, paid_at: new Date() },
        });
        await expect(book(event, paid, second)).rejects.toMatchObject({ code: 'TICKET_ALREADY_BOOKED' });
    });

    it('reserves paid capacity and cancels a real pending attempt before releasing the seat', async () => {
        const event = await fixtures.event(owner, { max_attendees: 1 });
        const type = await fixtures.ticketType(event, { price: 175, sale_end_at: new Date(Date.now() + 60_000) });
        const { body: { data: pending } } = await book(event, type);
        expect(pending).toMatchObject({
            status: 'PENDING_PAYMENT', totalAmount: 175, ticketId: null, paymentId: null,
            paymentDueAt: type.sale_end_at.toISOString(),
        });
        const orderId = BigInt(pending.id);
        await expect(book(event, type)).rejects.toMatchObject({ code: 'PENDING_ORDER_EXISTS' });
        await expect(book(event, type, second)).rejects.toMatchObject({ code: 'TICKET_SOLD_OUT' });
        const payment = await prisma.payments.create({
            data: {
                payment_no: randomUUID(), payer_user_id: first.id, ticket_order_id: orderId,
                amount: 175, status: 'PENDING',
            },
        });

        await expect(cancel(orderId, second)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' });
        const key = randomUUID();
        const cancelled = await cancel(orderId, first, key);
        expect(cancelled.body.data.status).toBe('CANCELLED');
        expect(cancelled.body.data.paymentStatus).toBe('CANCELLED');
        expect(await cancel(orderId, first, key)).toEqual({ ...cancelled, replayed: true });
        expect((await cancel(orderId)).body.data.cancelledAt).toBe(cancelled.body.data.cancelledAt);
        expect((await prisma.payments.findUnique({ where: { id: payment.id } })).status).toBe('CANCELLED');

        expect((await book(event, type, second)).body.data.status).toBe('PENDING_PAYMENT');
        expect(await inventory(event)).toEqual({ orders: 2, items: 2, tickets: 0 });
    });

    it('serializes duplicate cancellations across the same and different Idempotency-Keys', async () => {
        const event = await fixtures.event(owner, { max_attendees: 1 });
        const type = await fixtures.ticketType(event, { price: 90, quantity_total: 1 });
        const pending = (await book(event, type)).body.data;
        const orderId = BigInt(pending.id);
        const key = randomUUID();
        const payment = await prisma.payments.create({
            data: {
                payment_no: randomUUID(), ticket_order_id: orderId, payer_user_id: first.id,
                amount: 90, status: 'PENDING',
            },
        });
        let competing;
        await lockEvent(event, async () => {
            competing = Promise.allSettled([cancel(orderId, first, key), cancel(orderId)]);
            await waitForRowLocks('events', 2);
            await expect(cancel(orderId, first, key)).rejects.toMatchObject({ code: 'REQUEST_IN_PROGRESS' });
        });
        const results = await competing;
        expect(results.map(result => result.status)).toEqual(['fulfilled', 'fulfilled']);
        const [firstCancellation, secondCancellation] = results.map(result => result.value.body.data);
        expect(firstCancellation.status).toBe('CANCELLED');
        expect(secondCancellation.cancelledAt).toBe(firstCancellation.cancelledAt);
        expect((await prisma.payments.findUnique({ where: { id: payment.id } })).status).toBe('CANCELLED');
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 0 });
        expect((await book(event, type, second)).body.data.status).toBe('PENDING_PAYMENT');
        expect(await inventory(event)).toEqual({ orders: 2, items: 2, tickets: 0 });
    });

    it('rolls back the pending attempt if cancellation fails after its update', async () => {
        const event = await fixtures.event(owner, { max_attendees: 1 });
        const type = await fixtures.ticketType(event, { price: 90 });
        const { id } = (await book(event, type)).body.data;
        const orderId = BigInt(id);
        const payment = await prisma.payments.create({
            data: {
                payment_no: randomUUID(), ticket_order_id: orderId, payer_user_id: first.id,
                amount: 90, status: 'PENDING',
            },
        });
        const failingPrisma = prisma.$extends({
            query: {
                ticket_orders: {
                    updateMany() {
                        throw new Error('Injected cancellation failure');
                    },
                },
            },
        });
        const key = randomUUID();
        await expect(createTicketOrdersService({ prisma: failingPrisma }).cancelTicketOrder({
            userId: first.id, orderId, idempotencyKey: key,
        })).rejects.toThrow('Injected cancellation failure');
        expect((await prisma.ticket_orders.findUnique({ where: { id: orderId } })).status).toBe('PENDING_PAYMENT');
        expect((await prisma.payments.findUnique({ where: { id: payment.id } })).status).toBe('PENDING');
        expect(await prisma.idempotency_keys.count({ where: { idempotency_key: key } })).toBe(0);
        await expect(book(event, type, second)).rejects.toMatchObject({ code: 'TICKET_SOLD_OUT' });
        expect((await cancel(orderId, first, key)).body.data.status).toBe('CANCELLED');
    });

    it('excludes expired and null-deadline pending reservations consistently without persisting expiry', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event, { price: 50, quantity_total: 1 });
        const expiredIds = [];
        for (const deadline of [new Date(Date.now() - 1000), null]) {
            const { body: { data: order } } = await book(event, type);
            expiredIds.push(order.id);
            await prisma.ticket_orders.update({ where: { id: BigInt(order.id) }, data: { payment_due_at: deadline } });
            await expect(cancel(order.id)).rejects.toMatchObject({ code: 'RESERVATION_EXPIRED' });
        }
        const token = await login(first);
        const expired = await api('/api/me/ticket-orders?status=EXPIRED', { token });
        expect(expired.body.data.map(order => order.id).sort()).toEqual(expiredIds.sort());
        expect((await api('/api/me/ticket-orders?status=PENDING_PAYMENT', { token })).body.data).toEqual([]);
        for (const orderId of expiredIds) {
            expect((await api(`/api/ticket-orders/${orderId}`, { token })).body.data.status).toBe('EXPIRED');
        }

        const types = await api(`/api/events/${event.id}/ticket-types`);
        expect(types.body.data[0]).toMatchObject({ pendingQuantity: 0, availableQuantity: 1, canBook: true });
        expect(await prisma.ticket_orders.count({ where: { event_id: event.id, status: 'PENDING_PAYMENT' } })).toBe(2);
        expect((await book(event, type)).body.data.status).toBe('PENDING_PAYMENT');
    });

    it('keeps payment initiation and confirmation closed for Visitor paid reservations', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event, { price: 50 });
        const { body: { data: order } } = await book(event, type);
        const token = await login(first);
        const payment = await api('/api/payments', {
            token, key: randomUUID(), method: 'POST', body: { ticketOrderId: order.id },
        });
        expect(payment.status).toBe(503);
        expect(await prisma.payments.count({ where: { ticket_order_id: BigInt(order.id) } })).toBe(0);
        const webhook = await api('/api/payments/webhook', {
            method: 'POST', body: { paymentId: '1', status: 'PAID' },
        });
        expect(webhook.status).toBe(503);
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 0 });
    });

    it('rejects cancellation of confirmed, refunded and paid orders', async () => {
        const event = await fixtures.event(owner);
        const free = await fixtures.ticketType(event);
        const { body: { data: confirmed } } = await book(event, free);
        await expect(cancel(confirmed.id)).rejects.toMatchObject({ code: 'INVALID_STATE' });
        await prisma.ticket_orders.update({ where: { id: BigInt(confirmed.id) }, data: { status: 'REFUNDED' } });
        await expect(cancel(confirmed.id)).rejects.toMatchObject({ code: 'INVALID_STATE' });
        const paid = await fixtures.ticketType(event, { price: 100 });
        const { body: { data: pending } } = await book(event, paid, second);
        await prisma.payments.create({
            data: {
                ticket_order_id: BigInt(pending.id), payer_user_id: second.id, payment_no: randomUUID(),
                amount: 100, status: 'PAID', paid_at: new Date(),
            },
        });
        await expect(cancel(pending.id, second)).rejects.toMatchObject({ code: 'INVALID_STATE' });
        await expect(book(event, paid, second)).rejects.toMatchObject({ code: 'TICKET_ALREADY_BOOKED' });
        expect((await api(`/api/ticket-orders/${pending.id}`, { token: await login(second) })).body.data)
            .toMatchObject({ status: 'PENDING_PAYMENT', paymentStatus: 'PAID' });
        expect((await prisma.ticket_orders.findUnique({ where: { id: BigInt(pending.id) } })).status).toBe('PENDING_PAYMENT');
    });

    it('checks ownership, list redaction, no-store and every eligible QR state', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event);
        const { body: { data: order } } = await book(event, type);
        const token = await login(first);
        const otherToken = await login(second);
        const detailPath = `/api/tickets/${order.ticketId}`;
        const orderPath = `/api/ticket-orders/${order.id}`;
        expect((await api(detailPath, { token: otherToken })).status).toBe(404);
        expect((await api(orderPath, { token: otherToken })).status).toBe(404);

        const allowed = await api(detailPath, { token });
        expect(allowed.headers.get('cache-control')).toBe('no-store');
        expect(allowed.body.data.qrToken).toHaveLength(64);
        const tokenPattern = /qrToken|qr_token/;
        for (const path of ['/api/me/tickets?pageSize=1&status=ACTIVE', '/api/me/ticket-orders?pageSize=1', orderPath]) {
            const response = await api(path, { token });
            expect(response.headers.get('cache-control')).toBe('no-store');
            expect(JSON.stringify(response.body)).not.toMatch(tokenPattern);
        }
        expect((await api(`/api/me/ticket-orders?eventId=${event.id}&status=CONFIRMED&pageSize=1`, { token }))
            .body.data.map(item => item.id)).toEqual([order.id]);
        expect((await api('/api/me/tickets', { token: otherToken })).body.data).toEqual([]);
        for (const path of ['/api/events', `/api/events/by-slug/${event.slug}`, `/api/events/${event.id}/ticket-types`]) {
            expect(JSON.stringify((await api(path)).body)).not.toMatch(tokenPattern);
        }

        const ticket = { id: BigInt(order.ticketId) };
        for (const state of ['USED', 'REFUNDED', 'CANCELLED', 'EXPIRED']) {
            await prisma.tickets.update({ where: ticket, data: { status: state } });
            expect((await api(detailPath, { token })).body.data.qrToken).toBeNull();
        }
        await prisma.tickets.update({ where: ticket, data: { status: 'ACTIVE', checked_in_at: new Date() } });
        expect((await api(detailPath, { token })).body.data.qrToken).toBeNull();
        await prisma.tickets.update({ where: ticket, data: { checked_in_at: null } });
        await prisma.events.update({ where: { id: event.id }, data: { status: 'CANCELLED' } });
        expect((await api(detailPath, { token })).body.data.qrToken).toBeNull();
        await prisma.events.update({ where: { id: event.id }, data: { status: 'ONGOING', end_at: new Date(0) } });
        expect((await api(detailPath, { token })).body.data.qrToken).toBeNull();
        await prisma.events.update({ where: { id: event.id }, data: { status: 'ONGOING', end_at: event.end_at } });
        await prisma.ticket_orders.update({ where: { id: BigInt(order.id) }, data: { status: 'CANCELLED' } });
        expect((await api(detailPath, { token })).body.data.qrToken).toBeNull();
    });
});

it('refuses a loopback database whose data directory does not match the authorized test cluster', async () => {
    vi.stubEnv('EVENTHUB_TEST_DATA_DIRECTORY', '/isolated-test-directory-that-does-not-match');
    try {
        await expect(connectLocalTestDatabase()).rejects.toThrow('not the isolated M2 test cluster');
    } finally {
        vi.unstubAllEnvs();
    }
});

describe('M7 booking recovery over the mounted Visitor API', () => {
    it.each(['PENDING_PAYMENT', 'EXPIRED', 'CANCELLED', 'CONFIRMED', 'REFUNDED'])(
        'reconciles the retained receipt with the actual %s order without another reservation', async status => {
            const event = await fixtures.event(owner);
            const type = await fixtures.ticketType(event, { price: ['CONFIRMED', 'REFUNDED'].includes(status) ? 0 : '250.00' });
            const key = randomUUID();
            const original = (await book(event, type, first, key)).body.data;
            const id = BigInt(original.id);
            if (status === 'CANCELLED') await cancel(id, first);
            if (status === 'EXPIRED') await prisma.ticket_orders.update({
                where: { id }, data: { status: 'EXPIRED' },
            });
            if (status === 'REFUNDED') await prisma.ticket_orders.update({
                where: { id }, data: { status: 'REFUNDED' },
            });
            await prisma.idempotency_keys.updateMany({ where: { idempotency_key: key }, data: { expires_at: new Date(Date.now() - 1) } });

            const path = `/api/ticket-orders/recovery?eventId=${event.id}&ticketTypeId=${type.id}`;
            const token = await login(first);
            const recovered = await api(path, { token, key });
            expect(recovered.status).toBe(200);
            expect(recovered.headers.get('Cache-Control')).toBe('no-store');
            expect(recovered.body).toEqual({ data: { outcome: 'EXACT', orderId: original.id } });
            const current = await api(`/api/ticket-orders/${id}`, { token });
            expect(current.body.data).toMatchObject({ status, totalAmount: original.totalAmount, paymentDueAt: original.paymentDueAt });
            expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: type.price.isZero() ? 1 : 0 });
            expect(await prisma.payments.count({ where: { ticket_order_id: id } })).toBe(0);
            expect((await api(path, { token: await login(second), key })).body).toEqual({ data: { outcome: 'NO_ORDER' } });
        },
    );

    it('checks independently persisted history when a receipt is missing and keeps the recovery route read-only', async () => {
        const event = await fixtures.event(owner);
        const type = await fixtures.ticketType(event, { price: '250.00' });
        const original = (await book(event, type)).body.data;
        const token = await login(first);
        const path = `/api/ticket-orders/recovery?eventId=${event.id}&ticketTypeId=${type.id}`;
        const result = await api(path, { token, key: randomUUID() });
        expect(result.body).toEqual({ data: { outcome: 'HISTORY', orderId: original.id } });
        expect((await api(path, { key: randomUUID() })).status).toBe(401);
        expect((await api(path, { token, key: 'invalid' })).status).toBe(422);
        expect(await inventory(event)).toEqual({ orders: 1, items: 1, tickets: 0 });
    });
});
