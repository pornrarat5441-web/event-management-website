import { once } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

let server;
let baseUrl;
let checkDatabase;

beforeEach(async () => {
    checkDatabase = vi.fn().mockResolvedValue(undefined);

    const app = createApp({
        checkDatabase,
        apiLimit: 2,
    });

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
    vi.restoreAllMocks();

    if (server) {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
            server.closeAllConnections();
        });
    }
});

describe('EventHub API', () => {
    it('health check ตอบ 200 โดยไม่เรียกฐานข้อมูล', async () => {
        const response = await fetch(`${baseUrl}/api/health`);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            status: 'ok',
            message: 'EventHub API is running',
        });
        expect(checkDatabase).not.toHaveBeenCalled();
    });

    it('ตอบ connected เมื่อเช็กฐานข้อมูลสำเร็จ', async () => {
        const response = await fetch(`${baseUrl}/api/health/db`);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            status: 'ok',
            database: 'connected',
        });
        expect(checkDatabase).toHaveBeenCalledTimes(1);
    });

    it('ตอบ 503 โดยไม่ส่งรายละเอียด error ให้ผู้ใช้', async () => {
        checkDatabase.mockRejectedValue(
            new Error('Internal database connection details'),
        );
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const response = await fetch(`${baseUrl}/api/health/db`);

        expect(response.status).toBe(503);
        expect(await response.json()).toEqual({
            status: 'error',
            database: 'unavailable',
        });
        expect(checkDatabase).toHaveBeenCalledTimes(1);
    });

    it('บล็อกคำขอที่เกินลิมิตด้วย 429', async () => {
        for (let i = 0; i < 2; i += 1) {
            const response = await fetch(`${baseUrl}/api/health`);
            expect(response.status).toBe(200);
            await response.json();
        }

        const blocked = await fetch(`${baseUrl}/api/health`);

        expect(blocked.status).toBe(429);
        expect(blocked.headers.get('retry-after')).not.toBeNull();
                const body = await blocked.json();

        expect(body).toEqual({
            timestamp: expect.any(String),
            status: 429,
            error: 'RATE_LIMITED',
            message: 'Too many requests. Please try again later.',
            path: '/api/health',
            requestId: expect.any(String),
            details: [],
        });

        expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);

        expect(body.requestId).toBe(
            blocked.headers.get('x-request-id'),
        );
    });
});