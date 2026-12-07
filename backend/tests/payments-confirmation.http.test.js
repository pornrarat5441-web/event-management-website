import { once } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

describe('Payment confirmation containment', () => {
    it.each([
        { isProduction: false, secretConfigured: false, sendSecret: false },
        { isProduction: false, secretConfigured: true, sendSecret: false },
        { isProduction: false, secretConfigured: true, sendSecret: true },
        { isProduction: true, secretConfigured: false, sendSecret: false },
        { isProduction: true, secretConfigured: true, sendSecret: true },
    ])('blocks confirmation in $isProduction/$secretConfigured/$sendSecret', async ({
        isProduction, secretConfigured, sendSecret,
    }) => {
        const fixtureSecret = 'test-only-webhook-secret';
        const handleWebhook = vi.fn();
        const authenticateAccessToken = vi.fn();
        // Build the app with each environment configuration before sending an anonymous request.
        vi.stubEnv('PAYMENT_WEBHOOK_SECRET', secretConfigured ? fixtureSecret : undefined);
        let server;
        try {
            const app = createApp({
                isProduction,
                authConfig: {},
                authService: { authenticateAccessToken },
                paymentsService: { handleWebhook },
            });
            server = app.listen(0, '127.0.0.1');
            await once(server, 'listening');
            const headers = { 'Content-Type': 'application/json' };
            if (sendSecret) headers['X-Webhook-Secret'] = fixtureSecret;

            const response = await fetch(
                `http://127.0.0.1:${server.address().port}/api/payments/webhook`,
                {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ paymentId: '1', status: 'PAID' }),
                },
            );

            expect(response.status).toBe(503);
            expect(response.headers.get('Cache-Control')).toBe('no-store');
            expect(await response.json()).toMatchObject({
                error: 'PAYMENT_PROVIDER_UNAVAILABLE',
            });
            expect(handleWebhook).not.toHaveBeenCalled();
            expect(authenticateAccessToken).not.toHaveBeenCalled();
        } finally {
            vi.unstubAllEnvs();
            if (server?.listening) {
                await new Promise((resolve, reject) => {
                    server.close(error => error ? reject(error) : resolve());
                });
            }
        }
    });
});
