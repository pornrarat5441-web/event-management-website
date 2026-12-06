import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { hashPassword } from '../src/auth/password.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { loadPaymentSandbox } from '../src/payments/sandbox-config.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';

const prisma = await connectLocalTestDatabase();
const servers = [];
try {
    const compatibility = process.argv.includes('--m5-schema');
    const [{ count }] = await prisma.$queryRaw`SELECT count(*)::int AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
    assert.equal(count, compatibility ? 6 : 8);
    const password = randomBytes(24).toString('hex');
    const passwordHash = await hashPassword(password);
    const fixtures = createPublicVisitorFixtures(prisma, passwordHash);
    const organizer = await fixtures.organizer(await fixtures.user('ORGANIZER'));
    const authConfig = loadAuthConfig({
        NODE_ENV: 'test', JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        JWT_ISSUER: 'm7-booking-fixture', JWT_AUDIENCE: 'm7-booking-fixture',
    });
    const authService = createAuthService({ prisma, authConfig,
        accessTokenService: createAccessTokenService(authConfig), dummyPasswordHash: passwordHash,
    });
    const key = randomBytes(32).toString('hex');
    const sandbox = await loadPaymentSandbox(prisma, {
        ...process.env, NODE_ENV: 'test', PAYMENT_SANDBOX_ENABLED: 'true',
        PAYMENT_PROVIDER: 'internal_sandbox', PAYMENT_WEBHOOK_SECRET: key,
    });
    assert.ok(sandbox);

    for (const [variant, price, enabled] of [
        ['free', '0.00', false], ['paid-disabled', '250.00', false],
        ...(!compatibility ? [['paid-enabled', '250.00', true]] : []),
    ]) {
        const server = createApp({ authConfig, authService,
            ticketOrdersService: createTicketOrdersService({ prisma }),
            paymentsService: createPaymentsService({ prisma, config: enabled ? sandbox : null }),
        }).listen(0, '127.0.0.1');
        servers.push(server);
        await once(server, 'listening');
        const event = await fixtures.event(organizer, { title: 'Synthetic Craft & Coffee' });
        const visitor = await fixtures.user();
        const type = await fixtures.ticketType(event, { price, name: 'General Admission (1-Day Pass)' });
        const { data } = await authService.login({ email: visitor.email, password });
        const bookingKey = randomUUID();
        async function request(path, payload, idempotencyKey = randomUUID()) {
            const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
                method: payload ? 'POST' : 'GET',
                headers: { Authorization: `Bearer ${data.accessToken}`, 'Idempotency-Key': idempotencyKey,
                    'Content-Type': 'application/json' },
                body: payload ? JSON.stringify(payload) : undefined,
            });
            return { status: response.status, body: await response.json() };
        }
        const payload = { eventId: String(event.id), ticketTypeId: String(type.id) };
        const booked = await request('/api/ticket-orders', payload, bookingKey);
        const free = variant === 'free';
        const orders = await prisma.ticket_orders.findMany({ where: { event_id: event.id },
            select: { id: true, status: true, total_amount: true, payment_due_at: true } });
        const tickets = await prisma.tickets.count({ where: { event_id: event.id } });
        const keys = await prisma.idempotency_keys.count({ where: { idempotency_key: bookingKey } });
        const report = { migrations: count, variant, post: booked.status, postCode: booked.body.error ?? null,
            orders: orders.length, tickets, recordedResponses: keys };
        if (compatibility && free) {
            assert.equal(booked.status, 500);
            assert.equal(booked.body.error, 'INTERNAL_SERVER_ERROR');
            assert.deepEqual([orders.length, tickets, keys], [0, 0, 0]);
        } else {
            assert.equal(booked.status, 201);
            assert.deepEqual([orders.length, tickets, keys], [1, Number(free), 1]);
            assert.equal(orders[0].total_amount.toFixed(2), price);
            assert.equal(orders[0].status, free ? 'CONFIRMED' : 'PENDING_PAYMENT');
            const replay = await request('/api/ticket-orders', payload, bookingKey);
            assert.deepEqual(replay.body, booked.body);
            const detail = await request(`/api/ticket-orders/${booked.body.data.id}`);
            assert.equal(detail.status, compatibility ? 500 : 200);
            if (compatibility) assert.equal(detail.body.error, 'INTERNAL_SERVER_ERROR');
            const before = await prisma.payments.count({ where: { ticket_order_id: orders[0].id } });
            assert.equal(before, 0);
            Object.assign(report, { replay: replay.status, detail: detail.status, detailCode: detail.body.error ?? null,
                orderStatus: orders[0].status, amount: orders[0].total_amount.toFixed(2), deadline: orders[0].payment_due_at,
                paymentsBeforeInitiation: before });
            if (!free) {
                assert.ok(orders[0].payment_due_at > new Date());
                const started = await request('/api/payments', { ticketOrderId: booked.body.data.id });
                assert.equal(started.status, enabled ? 201 : 503);
                if (!enabled) assert.equal(started.body.error, 'PAYMENT_PROVIDER_UNAVAILABLE');
                const after = await prisma.payments.count({ where: { ticket_order_id: orders[0].id } });
                assert.equal(after, Number(enabled));
                Object.assign(report, { initiation: started.status, initiationCode: started.body.error ?? null, paymentsAfterInitiation: after });
            }
        }
        console.log(JSON.stringify(report));
    }
} finally {
    for (const server of servers) {
        await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    }
    await prisma.$disconnect();
}
