//ทดสอบว่า requireAuth และ requireRole ทำงานร่วมกันผ่าน HTTP ได้จริง ค่ะ เช่น ไม่มี token ได้ 401, เป็น Visitor เข้าส่วน Organizer ได้ 403 และ Organizer เข้าได้
import express from 'express';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { requireAuth } from '../src/middleware/require-auth.js';
import { requireRole } from '../src/middleware/require-role.js';
import { errorHandler } from '../src/middleware/error-handler.js';
import { AppError } from '../src/utils/app-error.js';

let server;
let baseUrl;
let authService;
let protectedHandler;

beforeEach(async () => {
    authService = {
        authenticateAccessToken: vi.fn(),
    };

    protectedHandler = vi.fn((req, res) => {
        res.status(200).json({
            data: {
                userId: req.auth.user.id,
                role: req.auth.user.role,
            },
        });
    });

    const app = express();

    app.use((req, res, next) => {
        req.requestId = randomUUID();
        res.setHeader('X-Request-Id', req.requestId);
        next();
    });

    app.use(express.json());

    app.post(
        '/test/organizer',
        requireAuth(authService),
        requireRole('ORGANIZER'),
        protectedHandler,
    );

    app.use(errorHandler);

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
    if (server) {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) reject(error);
                else resolve();
            });

            server.closeAllConnections();
        });
    }

    vi.restoreAllMocks();
});

function mockAuthenticatedUser(role) {
    authService.authenticateAccessToken.mockResolvedValue({
        sessionId: '10',
        user: {
            id: '1',
            role,
            accountStatus: 'ACTIVE',
        },
    });
}

async function requestOrganizer(token, body = {}) {
    const headers = {
        'Content-Type': 'application/json',
    };

    if (token !== undefined) {
        headers.Authorization = `Bearer ${token}`;
    }

    return fetch(`${baseUrl}/test/organizer`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
    });
}

describe('Authorization through HTTP', () => {
    it('ไม่มี token ตอบ 401 และไม่เรียก service หรือ handler', async () => {
        const response = await requestOrganizer();

        expect(response.status).toBe(401);
        expect(await response.json()).toMatchObject({
            error: 'AUTH_REQUIRED',
        });

        expect(
            authService.authenticateAccessToken,
        ).not.toHaveBeenCalled();
        expect(protectedHandler).not.toHaveBeenCalled();
    });

    it('Authorization header ผิดรูปแบบ ตอบ 401', async () => {
        const response = await fetch(`${baseUrl}/test/organizer`, {
            method: 'POST',
            headers: {
                Authorization: 'Basic invalid-value',
            },
        });

        expect(response.status).toBe(401);
        expect(await response.json()).toMatchObject({
            error: 'INVALID_TOKEN',
        });

        expect(
            authService.authenticateAccessToken,
        ).not.toHaveBeenCalled();
        expect(protectedHandler).not.toHaveBeenCalled();
    });

    it.each([
        ['TOKEN_EXPIRED', 'Access token has expired'],
        ['SESSION_EXPIRED', 'Session has expired'],
    ])('service ปฏิเสธด้วย %s แล้วไม่เรียก handler', async (code, message) => {
        authService.authenticateAccessToken.mockRejectedValue(
            new AppError(401, code, message),
        );

        const response = await requestOrganizer('rejected-token');

        expect(response.status).toBe(401);
        expect(await response.json()).toMatchObject({
            error: code,
        });
        expect(protectedHandler).not.toHaveBeenCalled();
    });

    it.each(['VISITOR', 'VENDOR'])(
        '%s เข้าส่วน Organizer ไม่ได้ แม้ส่ง role ปลอมใน body',
        async (role) => {
            mockAuthenticatedUser(role);

            const response = await requestOrganizer(
                'valid-token',
                { role: 'ORGANIZER' },
            );

            expect(response.status).toBe(403);
            expect(await response.json()).toMatchObject({
                error: 'FORBIDDEN',
            });
            expect(protectedHandler).not.toHaveBeenCalled();
        },
    );

    it('Organizer ที่ผ่านการตรวจตัวตนเข้าได้', async () => {
        mockAuthenticatedUser('ORGANIZER');

        const response = await requestOrganizer('valid-token');

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            data: {
                userId: '1',
                role: 'ORGANIZER',
            },
        });

        expect(
            authService.authenticateAccessToken,
        ).toHaveBeenCalledExactlyOnceWith('valid-token');
        expect(protectedHandler).toHaveBeenCalledTimes(1);
    });
});
//ชุดนี้ใช้ HTTP, Express และ middleware จริง ส่วน authService จำลองผลการตรวจตัวตน เพื่อเจาะจงตรวจการต่อ middleware และการปิดกั้นก่อนถึง handler การตรวจ JWT และฐานข้อมูลจริงเราแยกทดสอบไปแล้ว