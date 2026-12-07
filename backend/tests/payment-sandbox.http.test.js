import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { loadPaymentSandbox } from '../src/payments/sandbox-config.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';

const secret = randomBytes(32);
let server;

afterEach(async () => {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function requestApp(app, path = '/api/payments/webhook') {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return options => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: 'POST', ...options });
}

it('accepts only the exact signed provider payload over the raw webhook route', async () => {
    const event = { provider: 'internal_sandbox', eventId: `sbx_evt_${randomUUID()}`, type: 'CAPTURED',
        paymentReference: `sbx_pi_${randomUUID()}`, captureReference: `sbx_cap_${randomUUID()}`,
        currency: 'THB', amountSatang: '1100', occurredAt: new Date().toISOString() };
    const updateMany = vi.fn();
    const prisma = { sandbox_payment_events: { findUnique: vi.fn().mockResolvedValue({ id: 12n, facts: event }), updateMany } };
    const request = await requestApp(createApp({ authService: {}, authConfig: {}, paymentsService: { sandboxEnabled: true },
        paymentEvents: createPaymentEventsService({ prisma, config: { secret } }) }));
    const signed = signSandboxEvent(secret, event);
    const invalidType = await request({ ...signed, headers: { ...signed.headers, 'Content-Type': 'text/plain' } });
    expect(invalidType.status).toBe(415);
    expect((await request({ ...signed, body: Buffer.alloc(8193, 'x') })).status).toBe(413);
    expect((await request({ ...signed, body: Buffer.concat([signed.body, Buffer.from(' ')]) })).status).toBe(401);
    expect((await request({ body: signed.body, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fixture' } })).status).toBe(401);
    expect((await request(signSandboxEvent(secret, { ...event, captureReference: undefined }))).status).toBe(422);
    expect((await request(signSandboxEvent(secret, { ...event, provider: 'unknown' }))).status).toBe(422);
    for (const amountSatang of ['11.01', '0', '-1', '1000000000000', undefined]) {
        expect((await request(signSandboxEvent(secret, { ...event, amountSatang }))).status).toBe(422);
    }
    expect((await request(signSandboxEvent(secret, { ...event, type: 'PAID' }))).status).toBe(422);
    expect((await request(signSandboxEvent(randomBytes(32), event))).status).toBe(401);
    const broken = Buffer.from('{');
    const at = signed.headers['X-EventHub-Timestamp'];
    const signature = createHmac('sha256', secret).update(`${at}.`).update(broken).digest('hex');
    expect((await request({ ...signed, body: broken, headers: { ...signed.headers, 'X-EventHub-Signature': signature } })).status).toBe(400);
    expect((await request(signSandboxEvent(secret, event, Date.now() - 301_000))).status).toBe(401);
    expect(updateMany).not.toHaveBeenCalled();
    const result = await request(signed);
    expect(result.status).toBe(202);
    expect(result.headers.get('Cache-Control')).toBe('no-store');
    expect(updateMany).toHaveBeenCalledOnce();
});

it('validates initiation headers, role and strict XOR payload before the payment service', async () => {
    const createPayment = vi.fn().mockResolvedValue({ status: 201, location: '/api/payments/1', body: { data: { id: '1' } } });
    const request = await requestApp(createApp({ authConfig: {}, paymentsService: { sandboxEnabled: true, createPayment },
        authService: { authenticateAccessToken: token => ({ user: { id: '1', role: token === 'organizer' ? 'ORGANIZER' : 'VISITOR' } }) },
    }), '/api/payments');
    const authorization = 'Bearer fixture';
    const key = randomUUID();
    const post = (payload, headers = {}) => request({ body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json', ...headers } });
    expect((await post({ ticketOrderId: '10' })).status).toBe(401);
    expect((await post({ ticketOrderId: '10' }, { Authorization: 'Bearer organizer', 'Idempotency-Key': key })).status).toBe(403);
    expect((await post({ ticketOrderId: '10' }, { Authorization: authorization, 'Idempotency-Key': 'invalid' })).status).toBe(422);
    for (const payload of [{}, { ticketOrderId: '10', vendorApplicationId: '20' }, { ticketOrderId: '-10' },
        { ticketOrderId: '10', amount: 1 }, { ticketOrderId: '10', status: 'PAID' }, { ticketOrderId: '10', qrExpiresAt: '2099-01-01' }]) {
        expect((await post(payload, { Authorization: authorization, 'Idempotency-Key': key })).status).toBe(422);
    }
    expect(createPayment).not.toHaveBeenCalled();
    const response = await post({ ticketOrderId: '10' }, { Authorization: authorization, 'Idempotency-Key': key });
    expect(response.status).toBe(201);
    expect(response.headers.get('Location')).toBe('/api/payments/1');
    expect(createPayment).toHaveBeenCalledWith({ userId: '1', role: 'VISITOR', body: { ticketOrderId: '10' }, idempotencyKey: key });
});

it('disables provider injection in production at the Express boundary', async () => {
    const receive = vi.fn();
    const request = await requestApp(createApp({ isProduction: true, authService: {}, authConfig: {},
        paymentsService: { sandboxEnabled: true }, paymentEvents: { receive } }));
    const response = await request({ headers: { 'Content-Type': 'application/json' }, body: '{}' });
    expect(response.status).toBe(503);
    expect(receive).not.toHaveBeenCalled();
});

it('fails closed on default, malformed, production and wrong database configurations', async () => {
    const good = { NODE_ENV: 'test', PAYMENT_SANDBOX_ENABLED: 'true', PAYMENT_PROVIDER: 'internal_sandbox',
        PAYMENT_WEBHOOK_SECRET: secret.toString('hex'), DATABASE_URL: 'postgresql://eventhub_fixture@127.0.0.1:55567/eventhub_test',
        EVENTHUB_TEST_DATA_DIRECTORY: '/isolated-fixture-directory' };
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ database: 'eventhub_test', host: '127.0.0.1', directory: good.EVENTHUB_TEST_DATA_DIRECTORY }]) };
    for (const override of [{ PAYMENT_SANDBOX_ENABLED: undefined }, { PAYMENT_WEBHOOK_SECRET: 'short' }, { PAYMENT_PROVIDER: 'external' },
        { NODE_ENV: 'production' }, { DATABASE_URL: 'postgresql://fixture@db.example.invalid/eventhub_test' },
        { DATABASE_URL: good.DATABASE_URL + '?database=other' }, { PAYMENT_SANDBOX_RECOVERY_MS: 'NaN' }]) {
        expect(await loadPaymentSandbox(prisma, { ...good, ...override })).toBeNull();
    }
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(await loadPaymentSandbox(prisma, good)).toMatchObject({ qrLifetimeMs: 300_000 });
    expect(await loadPaymentSandbox(prisma, { ...good, EVENTHUB_TEST_DATA_DIRECTORY: '/wrong' })).toBeNull();
});
