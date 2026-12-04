import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi,
} from 'vitest';

import express from 'express';

import {
    createFavoritesRouter,
} from '../src/favorites/favorites.routes.js';

import {
    errorHandler,
} from '../src/middleware/error-handler.js';

import {
    AppError,
} from '../src/utils/app-error.js';


describe('Favorites HTTP API', () => {

    let server;
    let baseUrl;
    let authService;
    let favoritesService;


    beforeEach(async () => {

        // จำลอง Authentication
        authService = {
            authenticateAccessToken: vi.fn(
                async (token) => {

                    const users = {
                        'visitor-token': {
                            id: '10',
                            role: 'VISITOR',
                        },

                        'vendor-token': {
                            id: '20',
                            role: 'VENDOR',
                        },

                        'organizer-token': {
                            id: '30',
                            role: 'ORGANIZER',
                        },

                        'visitor-b-token': {
                            id: '11',
                            role: 'VISITOR',
                        },
                    };

                    if (!Object.hasOwn(users, token)) {

                        throw new AppError(
                            401,
                            'INVALID_TOKEN',
                            'Invalid access token',
                        );
                    }

                    return {
                        user: users[token],
                    };
                },
            ),
        };


        // จำลอง Favorites Service
        favoritesService = {

            listFavorites: vi.fn(
                async ({ page, pageSize }) => ({
                    data: [],

                    meta: {
                        page,
                        pageSize,
                        totalItems: 0,
                        totalPages: 0,
                    },
                }),
            ),

            saveFavorite: vi.fn(
                async (userId, eventId) => ({
                    data: {
                        eventId,
                        isFavorite: true,
                    },
                }),
            ),

            removeFavorite: vi.fn(
                async () => undefined,
            ),
        };


        const app = express();

        app.use(express.json());

        app.use((req, res, next) => {

            req.requestId = 'favorites-test';

            next();
        });

        app.use(
            '/api/me/favorites',
            createFavoritesRouter({
                authService,
                favoritesService,
            }),
        );

        app.use(errorHandler);


        // เปิด Test Server ด้วย Port ชั่วคราว
        await new Promise((resolve) => {

            server = app.listen(
                0,
                '127.0.0.1',
                resolve,
            );
        });

        const { port } = server.address();

        baseUrl = `http://127.0.0.1:${port}/api/me/favorites`;
    });


    afterEach(async () => {

        if (server) {

            await new Promise((resolve, reject) => {

                server.close((error) => {

                    if (error) {
                        reject(error);
                    } else {
                        resolve();
                    }
                });
            });
        }
    });


    // Helper สำหรับส่ง HTTP Request
    function request(
        path = '',
        {
            method = 'GET',
            token,
            body,
        } = {},
    ) {

        const headers = {};

        if (token) {

            headers.Authorization =
                `Bearer ${token}`;
        }

        if (body !== undefined) {

            headers['Content-Type'] =
                'application/json';
        }

        return fetch(`${baseUrl}${path}`, {
            method,
            headers,

            body: body === undefined
                ? undefined
                : JSON.stringify(body),
        });
    }


    // TEST 1: Guest ไม่สามารถใช้งานได้
    it('rejects unauthenticated requests', async () => {

        const response = await request();
        const body = await response.json();

        expect(response.status).toBe(401);

        expect(body.error).toBe('AUTH_REQUIRED');

        expect(favoritesService.listFavorites)
            .not.toHaveBeenCalled();
    });


    // TEST 2: Token ไม่ถูกต้อง
    it('rejects invalid access tokens', async () => {

        const response = await request('', {
            token: 'invalid-token',
        });

        const body = await response.json();

        expect(response.status).toBe(401);

        expect(body.error).toBe('INVALID_TOKEN');

        expect(favoritesService.listFavorites)
            .not.toHaveBeenCalled();
    });


    // TEST 3–8: Vendor และ Organizer
    // ไม่มีสิทธิ์ใช้งานทั้งสาม Endpoint
    it.each([
        ['vendor-token', 'GET', ''],
        ['vendor-token', 'PUT', '/1'],
        ['vendor-token', 'DELETE', '/1'],

        ['organizer-token', 'GET', ''],
        ['organizer-token', 'PUT', '/1'],
        ['organizer-token', 'DELETE', '/1'],
    ])(
        'rejects %s using %s %s',
        async (token, method, path) => {

            const response = await request(path, {
                method,
                token,

                body: method === 'PUT'
                    ? {}
                    : undefined,
            });

            const body = await response.json();

            expect(response.status).toBe(403);

            expect(body.error).toBe('FORBIDDEN');

            expect(favoritesService.listFavorites)
                .not.toHaveBeenCalled();

            expect(favoritesService.saveFavorite)
                .not.toHaveBeenCalled();

            expect(favoritesService.removeFavorite)
                .not.toHaveBeenCalled();
        },
    );


    // TEST 9: Visitor ดึงรายการโปรดได้
    it('allows visitors to list favorites', async () => {

        const response = await request('', {
            token: 'visitor-token',
        });

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body).toEqual({
            data: [],

            meta: {
                page: 1,
                pageSize: 20,
                totalItems: 0,
                totalPages: 0,
            },
        });

        expect(favoritesService.listFavorites)
            .toHaveBeenCalledWith(
                {
                    page: 1,
                    pageSize: 20,
                },
                '10',
            );

        expect(response.headers.get('cache-control'))
            .toBe('no-store');
    });


    // TEST 10: Pagination
    it('accepts valid pagination parameters', async () => {

        const response = await request(
            '?page=2&pageSize=5',
            {
                token: 'visitor-token',
            },
        );

        expect(response.status).toBe(200);

        expect(favoritesService.listFavorites)
            .toHaveBeenCalledWith(
                {
                    page: 2,
                    pageSize: 5,
                },
                '10',
            );
    });


    // TEST 11–14: Query ไม่ถูกต้อง
    it.each([
        '?page=0',
        '?pageSize=101',
        '?page=abc',
        '?userId=20',
    ])(
        'rejects invalid query %s',
        async (query) => {

            const response = await request(query, {
                token: 'visitor-token',
            });

            const body = await response.json();

            expect(response.status).toBe(422);

            expect(body.error)
                .toBe('VALIDATION_ERROR');

            expect(favoritesService.listFavorites)
                .not.toHaveBeenCalled();
        },
    );


    // TEST 15: Visitor บันทึกอีเวนต์ได้
    it('allows visitors to save an event', async () => {

        const response = await request('/1', {
            method: 'PUT',
            token: 'visitor-token',
            body: {},
        });

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body).toEqual({
            data: {
                eventId: '1',
                isFavorite: true,
            },
        });

        expect(favoritesService.saveFavorite)
            .toHaveBeenCalledWith('10', '1');
    });


    // TEST 16–19: Event ID ไม่ถูกต้อง
    it.each([
        'abc',
        '0',
        '-1',
        '9223372036854775808',
    ])(
        'rejects invalid event ID %s',
        async (eventId) => {

            const response = await request(
                `/${eventId}`,
                {
                    method: 'PUT',
                    token: 'visitor-token',
                    body: {},
                },
            );

            const body = await response.json();

            expect(response.status).toBe(422);

            expect(body.error)
                .toBe('VALIDATION_ERROR');

            expect(favoritesService.saveFavorite)
                .not.toHaveBeenCalled();
        },
    );


    // TEST 20: ป้องกันการส่ง User ID ของคนอื่น
    it('rejects unexpected user IDs in request body', async () => {

        const response = await request('/1', {
            method: 'PUT',
            token: 'visitor-token',

            body: {
                userId: '20',
            },
        });

        const body = await response.json();

        expect(response.status).toBe(422);

        expect(body.error)
            .toBe('VALIDATION_ERROR');

        expect(favoritesService.saveFavorite)
            .not.toHaveBeenCalled();
    });


    // TEST 21: Event ไม่มีอยู่หรือไม่เป็น Public
    it('returns 404 for unavailable events', async () => {

        favoritesService.saveFavorite
            .mockRejectedValueOnce(
                new AppError(
                    404,
                    'EVENT_NOT_FOUND',
                    'Event not found',
                ),
            );

        const response = await request('/12', {
            method: 'PUT',
            token: 'visitor-token',
            body: {},
        });

        const body = await response.json();

        expect(response.status).toBe(404);

        expect(body.error)
            .toBe('EVENT_NOT_FOUND');
    });


    // TEST 22: ลบรายการโปรด
    it('allows visitors to remove favorites', async () => {

        const response = await request('/1', {
            method: 'DELETE',
            token: 'visitor-token',
        });

        expect(response.status).toBe(204);

        expect(await response.text()).toBe('');

        expect(favoritesService.removeFavorite)
            .toHaveBeenCalledWith('10', '1');
    });


    // TEST 23: Event ID ของ DELETE ไม่ถูกต้อง
    it('rejects invalid delete event IDs', async () => {

        const response = await request('/abc', {
            method: 'DELETE',
            token: 'visitor-token',
        });

        expect(response.status).toBe(422);

        expect(favoritesService.removeFavorite)
            .not.toHaveBeenCalled();
    });


    // TEST 24: แยก User ID ตามบัญชี
    it('uses the authenticated user ID for each account', async () => {

        const responseA = await request('/1', {
            method: 'PUT',
            token: 'visitor-token',
            body: {},
        });

        const responseB = await request('/1', {
            method: 'DELETE',
            token: 'visitor-b-token',
        });

        expect(responseA.status).toBe(200);
        expect(responseB.status).toBe(204);

        expect(favoritesService.saveFavorite)
            .toHaveBeenCalledWith('10', '1');

        expect(favoritesService.removeFavorite)
            .toHaveBeenCalledWith('11', '1');
    });
});