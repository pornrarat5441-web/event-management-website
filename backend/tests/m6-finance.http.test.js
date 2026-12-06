import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';
import { AppError } from '../src/utils/app-error.js';

let server;

afterEach(async () => {
    if (server?.listening) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
});

async function mount(dependencies) {
    const authService = { authenticateAccessToken: async token => {
        const roles = { organizer: 'ORGANIZER', visitor: 'VISITOR', vendor: 'VENDOR' };
        if (!roles[token]) throw new AppError(401, token === 'revoked' ? 'SESSION_REVOKED' : 'INVALID_TOKEN', 'Session invalid');
        return { user: { id: '9', role: roles[token] } };
    } };
    server = createApp({ authService, authConfig: {}, ...dependencies }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    return (path, { token, ...options } = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        ...options, headers: { ...(token && { Authorization: `Bearer ${token}` }), ...options.headers },
    });
}

it('requires the Organizer role, UUID key and strict review body before handing off the mutation', async () => {
    const reviewApplication = vi.fn().mockResolvedValue({ status: 202, body: { data: {} } });
    const request = await mount({ paymentsService: { sandboxEnabled: true }, vendorApplicationsService: { reviewApplication } });
    const idempotencyKey = randomUUID();
    const post = (action, token, body, key = idempotencyKey) => request(`/api/vendor-applications/42/${action}`, {
        token, method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    });
    expect((await post('approve', null, {})).status).toBe(401);
    expect((await post('approve', 'revoked', {})).status).toBe(401);
    expect((await post('approve', 'invalid', {})).status).toBe(401);
    expect((await post('approve', 'visitor', {})).status).toBe(403);
    expect((await post('approve', 'vendor', {})).status).toBe(403);
    expect((await post('approve', 'organizer', {}, 'invalid')).status).toBe(422);
    for (const body of [{ rejectionReason: ' ' }, { rejectionReason: 'x'.repeat(1001) }, { rejectionReason: 'reason', amount: 1 }]) {
        expect((await post('reject', 'organizer', body)).status).toBe(422);
    }
    expect((await post('approve', 'organizer', { status: 'CONFIRMED' })).status).toBe(422);
    expect(reviewApplication).not.toHaveBeenCalled();
    const result = await post('reject', 'organizer', { rejectionReason: ' reason ' });
    expect(result.status).toBe(202);
    expect(result.headers.get('Cache-Control')).toBe('no-store');
    expect(reviewApplication).toHaveBeenCalledWith({
        userId: '9', applicationId: '42', action: 'reject', idempotencyKey, body: { rejectionReason: 'reason' },
    });
});

it('validates Organizer finance lists and detail with private caching and has no privileged HTTP mutation', async () => {
    const list = vi.fn().mockResolvedValue({ data: [] });
    const detail = vi.fn().mockResolvedValue({ data: {} });
    const request = await mount({ organizerEventsService: { finance: { list, detail } } });
    const path = '/api/organizer/events/42';
    expect((await request(`${path}/payments`)).status).toBe(401);
    expect((await request(`${path}/refunds`, { token: 'vendor' })).status).toBe(403);
    expect((await request(`${path}/payouts?pageSize=101`, { token: 'organizer' })).status).toBe(422);
    expect((await request(`${path}/payouts?status=COMPLETED`, { token: 'organizer' })).status).toBe(422);
    expect((await request(`${path}/payouts?organizerProfileId=12`, { token: 'organizer' })).status).toBe(422);
    expect((await request(`${path}/payouts/9223372036854775808`, { token: 'organizer' })).status).toBe(400);
    for (const privileged of [`${path}/payouts`, `${path}/cancel`, '/api/payouts', '/api/refunds']) {
        expect((await request(privileged, { token: 'organizer', method: 'POST' })).status).toBe(404);
    }
    expect(list).not.toHaveBeenCalled();
    const response = await request(`${path}/refunds?page=2&pageSize=3&status=COMPLETED`, { token: 'organizer' });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(list).toHaveBeenCalledWith('9', '42', 'refunds', { page: 2, pageSize: 3, status: 'COMPLETED' });
    expect((await request(`${path}/payouts/44`, { token: 'organizer' })).status).toBe(200);
    expect(detail).toHaveBeenCalledWith('9', '42', '44', { page: 1, pageSize: 20 });
});

it('accepts exact HMAC-protected payout event bytes with typed amount and original provider', async () => {
    const secret = randomBytes(32);
    const event = { provider: 'internal_sandbox', eventId: `sbx_evt_${randomUUID()}`, type: 'PAYOUT_COMPLETED',
        payoutReference: `sbx_po_${randomUUID()}`, payoutId: '42', eventResourceId: '21', organizerProfileId: '9',
        attempt: 1, amountSatang: '1234', currency: 'THB', occurredAt: new Date().toISOString() };
    const updateMany = vi.fn();
    const prisma = { sandbox_payment_events: { findUnique: vi.fn().mockResolvedValue({ id: 12n, payout_id: 42n, facts: event }), updateMany } };
    const request = await mount({ paymentsService: { sandboxEnabled: true },
        paymentEvents: createPaymentEventsService({ prisma, config: { secret } }) });
    const send = options => request('/api/payments/webhook', { method: 'POST', ...options });
    const signed = signSandboxEvent(secret, event);
    expect((await send({ ...signed, body: Buffer.concat([signed.body, Buffer.from(' ')]) })).status).toBe(401);
    expect((await send(signSandboxEvent(randomBytes(32), event))).status).toBe(401);
    expect((await send(signSandboxEvent(secret, { ...event, provider: 'external' }))).status).toBe(422);
    expect((await send(signSandboxEvent(secret, { ...event, attempt: '1' }))).status).toBe(422);
    expect((await send(signSandboxEvent(secret, { ...event, amountSatang: '12.34' }))).status).toBe(422);
    expect(updateMany).not.toHaveBeenCalled();
    expect((await send(signed)).status).toBe(202);
    expect(updateMany).toHaveBeenCalledOnce();
});
