import { once } from 'node:events';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { createApp } from '../src/app.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { AppError } from '../src/utils/app-error.js';

let server;
let baseUrl;
let authService;
let organizerEventsService;

beforeEach(async () => {
    authService = {
        authenticateAccessToken: vi.fn().mockResolvedValue({
            sessionId: '10',
            user: {
                id: '42',
                role: 'ORGANIZER',
                accountStatus: 'ACTIVE',
            },
        }),
    };

    organizerEventsService = {
        listMyEvents: vi.fn().mockResolvedValue({
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                hasNextPage: false,
            },
        }),
        getMyEvent: vi.fn().mockResolvedValue({
            id: '101',
            title: 'Organizer Event',
            status: 'DRAFT',
        }),
    };

    const authConfig = loadAuthConfig({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: 'a'.repeat(64),
        JWT_ISSUER: 'eventhub-test',
        JWT_AUDIENCE: 'eventhub-test-client',
    });

    const app = createApp({
        checkDatabase: vi.fn().mockResolvedValue(undefined),
        authService,
        authConfig,
        organizerEventsService,
    });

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

function requestEvents(query = '', authenticated = true) {
    return fetch(`${baseUrl}/api/organizer/events${query}`, {
        headers: authenticated
            ? { Authorization: 'Bearer test-token' }
            : {},
    });
}

describe('GET /api/organizer/events', () => {
    it('ไม่มี token ตอบ 401 และไม่อ่านรายการงาน', async () => {
        const response = await requestEvents('', false);

        expect(response.status).toBe(401);
        expect(await response.json()).toMatchObject({
            error: 'AUTH_REQUIRED',
        });
        expect(
            organizerEventsService.listMyEvents,
        ).not.toHaveBeenCalled();
    });

    it.each(['VISITOR', 'VENDOR'])(
        '%s ถูกปฏิเสธด้วย 403',
        async (role) => {
            authService.authenticateAccessToken.mockResolvedValue({
                sessionId: '10',
                user: {
                    id: '42',
                    role,
                    accountStatus: 'ACTIVE',
                },
            });

            const response = await requestEvents();

            expect(response.status).toBe(403);
            expect(await response.json()).toMatchObject({
                error: 'FORBIDDEN',
            });
            expect(
                organizerEventsService.listMyEvents,
            ).not.toHaveBeenCalled();
        },
    );

    it('session ถูกเพิกถอนแล้วไม่อ่านรายการงาน', async () => {
        authService.authenticateAccessToken.mockRejectedValue(
            new AppError(
                401,
                'SESSION_EXPIRED',
                'Session has expired',
            ),
        );

        const response = await requestEvents();

        expect(response.status).toBe(401);
        expect(await response.json()).toMatchObject({
            error: 'SESSION_EXPIRED',
        });
        expect(
            organizerEventsService.listMyEvents,
        ).not.toHaveBeenCalled();
    });

    it('Organizer เรียกได้ โดยใช้ ID จากข้อมูลที่ตรวจตัวตนแล้ว', async () => {
        const response = await requestEvents();

        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe('no-store');

        expect(await response.json()).toEqual({
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                hasNextPage: false,
            },
        });

        expect(
            authService.authenticateAccessToken,
        ).toHaveBeenCalledExactlyOnceWith('test-token');

        expect(
            organizerEventsService.listMyEvents,
        ).toHaveBeenCalledExactlyOnceWith({
            userId: '42',
            page: 1,
            limit: 20,
        });
    });

    it('แปลง page และ limit เป็นตัวเลขก่อนส่งให้ service', async () => {
        organizerEventsService.listMyEvents.mockResolvedValue({
            data: [],
            pagination: {
                page: 2,
                limit: 10,
                hasNextPage: false,
            },
        });

        const response = await requestEvents('?page=2&limit=10');

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            pagination: {
                page: 2,
                limit: 10,
            },
        });

        expect(
            organizerEventsService.listMyEvents,
        ).toHaveBeenCalledExactlyOnceWith({
            userId: '42',
            page: 2,
            limit: 10,
        });
    });

    it.each([
        '?page=0',
        '?page=-1',
        '?page=1.5',
        '?page=abc',
        '?page=10001',
        '?limit=0',
        '?limit=51',
        '?page=1&page=2',
        '?userId=999',
        '?organizerProfileId=999',
    ])('ปฏิเสธ query ที่ไม่อนุญาต: %s', async (query) => {
        const response = await requestEvents(query);

        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({
            error: 'VALIDATION_ERROR',
        });
        expect(
            organizerEventsService.listMyEvents,
        ).not.toHaveBeenCalled();
    });

    it('service ล้มเหลว ตอบ 500 โดยไม่เปิดเผยรายละเอียดภายใน', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        organizerEventsService.listMyEvents.mockRejectedValue(
            new Error('PRIVATE_DATABASE_DETAIL'),
        );

        const response = await requestEvents();
        const body = await response.json();

        expect(response.status).toBe(500);
        expect(body).toMatchObject({
            error: 'INTERNAL_SERVER_ERROR',
        });
        expect(JSON.stringify(body)).not.toContain(
            'PRIVATE_DATABASE_DETAIL',
        );
    });
});
//เพิ่ม 11 tests การพิสูจน์เรื่องเจ้าของจริงอยู่ใน Integration ที่เพิ่มรอบก่อน ส่วน HTTP ชุดนี้ตรวจการรับ request และส่ง response
describe('GET /api/organizer/events/:eventId', () => {
    function requestDetail(eventId, authenticated = true) {
        return fetch(`${baseUrl}/api/organizer/events/${eventId}`, {
            headers: authenticated
                ? { Authorization: 'Bearer test-token' }
                : {},
        });
    }

    it('ไม่มี token ตอบ 401', async () => {
        const response = await requestDetail('101', false);

        expect(response.status).toBe(401);
        expect(await response.json()).toMatchObject({
            error: 'AUTH_REQUIRED',
        });
        expect(
            organizerEventsService.getMyEvent,
        ).not.toHaveBeenCalled();
    });

    it.each(['VISITOR', 'VENDOR'])(
        '%s อ่านรายละเอียดส่วน Organizer ไม่ได้',
        async (role) => {
            authService.authenticateAccessToken.mockResolvedValue({
                sessionId: '10',
                user: {
                    id: '42',
                    role,
                    accountStatus: 'ACTIVE',
                },
            });

            const response = await requestDetail('101');

            expect(response.status).toBe(403);
            expect(await response.json()).toMatchObject({
                error: 'FORBIDDEN',
            });
            expect(
                organizerEventsService.getMyEvent,
            ).not.toHaveBeenCalled();
        },
    );

    it.each([
        '0',
        '-1',
        '1.5',
        'abc',
        '9223372036854775808',
    ])('ID ไม่ถูกต้องตอบ 400: %s', async (eventId) => {
        const response = await requestDetail(eventId);

        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({
            error: 'VALIDATION_ERROR',
        });
        expect(
            organizerEventsService.getMyEvent,
        ).not.toHaveBeenCalled();
    });

    it('ส่ง event ID และ user ID ที่ตรวจตัวตนแล้วให้ service', async () => {
        const response = await requestDetail('101');

        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(await response.json()).toEqual({
            data: {
                id: '101',
                title: 'Organizer Event',
                status: 'DRAFT',
            },
        });

        expect(
            organizerEventsService.getMyEvent,
        ).toHaveBeenCalledExactlyOnceWith({
            userId: '42',
            eventId: '101',
        });
    });

    it('รับ bigint ID โดยไม่เสียความแม่นยำ', async () => {
        const eventId = '9223372036854775807';

        organizerEventsService.getMyEvent.mockResolvedValue({
            id: eventId,
            title: 'Large ID Event',
            status: 'DRAFT',
        });

        const response = await requestDetail(eventId);

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            data: { id: eventId },
        });
        expect(
            organizerEventsService.getMyEvent,
        ).toHaveBeenCalledExactlyOnceWith({
            userId: '42',
            eventId,
        });
    });

    it('service ไม่พบงานหรือไม่ใช่เจ้าของ ส่งกลับ 404', async () => {
        organizerEventsService.getMyEvent.mockRejectedValue(
            new AppError(
                404,
                'EVENT_NOT_FOUND',
                'Event not found',
            ),
        );

        const response = await requestDetail('101');

        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({
            error: 'EVENT_NOT_FOUND',
        });
    });
});