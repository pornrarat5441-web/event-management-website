import { once } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const shell = '<!doctype html><title>EventHub fixture</title>';
let directory;

beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'eventhub-static-'));
    await mkdir(join(directory, 'assets'));
    await writeFile(join(directory, 'index.html'), shell);
    await writeFile(join(directory, 'assets', 'index-Abc123XY.js'), 'export {};');
});

afterAll(async () => {
    if (directory) await rm(directory, { recursive: true });
});

async function withApp(options, check) {
    const server = createApp({ frontendDirectory: directory, checkDatabase: async () => {}, ...options })
        .listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    try {
        await check((path, options) => fetch(origin + path, options));
    } finally {
        await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    }
}

describe('same-origin React production hosting', () => {
    it('serves root and navigation deep links separately from fingerprinted assets', async () => {
        await withApp({ isProduction: true }, async get => {
            expect(await (await get('/')).text()).toBe(shell);
            const deepLink = await get('/reset-password', { headers: { accept: 'text/html' } });
            expect(deepLink.status).toBe(200);
            expect(deepLink.headers.get('cache-control')).toBe('no-store');
            expect(deepLink.headers.get('content-security-policy')).toContain("img-src 'self' data: https:");
            expect(await deepLink.text()).toBe(shell);
            const asset = await get('/assets/index-Abc123XY.js');
            expect(await asset.text()).toBe('export {};');
            expect(asset.headers.get('cache-control')).toContain('immutable');
        });
    });

    it('does not turn API errors, stale assets, or non-HTML requests into the SPA', async () => {
        await withApp({}, async get => {
            const html = { headers: { accept: 'text/html' } };
            expect(await (await get('/api/health', html)).json()).toMatchObject({ status: 'ok' });
            for (const path of ['/api/unknown', '/API/unknown', '/assets/gone.js', '/assets/gone', '/missing.png']) {
                const result = await get(path, html);
                expect(result.status).toBe(404);
                expect(await result.json()).toMatchObject({ error: 'ROUTE_NOT_FOUND' });
            }
            expect((await get('/orders/123', { headers: { accept: 'application/json' } })).status).toBe(404);
            expect((await get('/login', { ...html, method: 'POST' })).status).toBe(404);
        });
    });

    it('lets frequent readiness probes run without using the API request budget', async () => {
        const readiness = { acceptsBusinessTraffic: () => false, status: async () => ({ runtime: 'unavailable' }) };
        await withApp({ apiLimit: 1, readiness }, async get => {
            expect((await get('/api/health/ready')).status).toBe(503);
            expect((await get('/api/health/ready')).status).toBe(503);
            expect((await (await get('/api/events')).json()).error).toBe('SERVICE_NOT_READY');
            expect((await get('/api/events')).status).toBe(429);
        });
    });
});
