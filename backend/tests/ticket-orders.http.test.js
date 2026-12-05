import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi,
} from 'vitest';

import express from 'express';

import { once } from 'node:events';

import {
    createTicketOrdersRouter,
} from '../src/ticket-orders/ticket-orders.routes.js';

import {
    errorHandler,
} from '../src/middleware/error-handler.js';

import {
    AppError,
} from '../src/utils/app-error.js';


describe('Ticket Orders HTTP API', () => {

    let server;

    let baseUrl;

    let authService;

    let ticketOrdersService;


    const key =
        '550e8400-e29b-41d4-a716-446655440000';


    const validBody = {
        eventId: '101',
        ticketTypeId: '802',
    };


    beforeEach(async () => {

        // จำลองบัญชีผู้ใช้แต่ละ Role
        authService = {

            authenticateAccessToken: vi.fn(
                async (token) => {

                    const users = {

                        visitor: {
                            id: '10',
                            role: 'VISITOR',
                        },

                        vendor: {
                            id: '20',
                            role: 'VENDOR',
                        },

                        organizer: {
                            id: '30',
                            role: 'ORGANIZER',
                        },
                    };

                    if (!Object.hasOwn(users, token)) {

                        throw new AppError(
                            401,
                            'INVALID_TOKEN',
                            'Invalid token',
                        );
                    }

                    return {
                        user: users[token],
                    };
                },
            ),
        };


        // จำลองผลลัพธ์จาก Ticket Orders Service
        ticketOrdersService = {

            createTicketOrder: vi.fn(
                async () => ({

                    status: 201,

                    location:
                        '/api/ticket-orders/501',

                    body: {

                        data: {

                            id: '501',

                            eventId: '101',

                            userId: '10',

                            status: 'PENDING_PAYMENT',

                            totalAmount: 250,
                        },
                    },

                    replayed: false,
                }),
            ),
        };


        const app = express();

        app.use(express.json());

        app.use((req, res, next) => {

            req.requestId = 'ticket-order-test';

            next();
        });

        app.use(
            '/api/ticket-orders',

            createTicketOrdersRouter({
                authService,
                ticketOrdersService,
            }),
        );

        app.use(errorHandler);


        server = app.listen(0, '127.0.0.1');

        await once(server, 'listening');

        const address = server.address();

        baseUrl =
            `http://127.0.0.1:${address.port}/api/ticket-orders`;
    });


    afterEach(async () => {

        await new Promise((resolve, reject) => {

            server.close((error) => {

                if (error) {
                    reject(error);
                } else {
                    resolve();
                }
            });
        });
    });


    // ฟังก์ชันช่วยส่ง Request สำหรับทดสอบ
    function sendOrder({
        token = 'visitor',
        idempotencyKey = key,
        body = validBody,
    } = {}) {

        const headers = {

            'Content-Type': 'application/json',
        };

        if (token) {

            headers.Authorization =
                `Bearer ${token}`;
        }

        if (idempotencyKey) {

            headers['Idempotency-Key'] =
                idempotencyKey;
        }

        return fetch(baseUrl, {

            method: 'POST',

            headers,

            body: JSON.stringify(body),
        });
    }


    it('creates an order for a Visitor', async () => {

        const response = await sendOrder();

        const result = await response.json();

        expect(response.status).toBe(201);

        expect(result.data.id).toBe('501');

        expect(result.data.totalAmount).toBe(250);

        expect(
            ticketOrdersService.createTicketOrder,
        ).toHaveBeenCalledWith({

            userId: '10',

            body: validBody,

            idempotencyKey: key,
        });
    });


    it('returns the Location header', async () => {

        const response = await sendOrder();

        expect(
            response.headers.get('Location'),
        ).toBe('/api/ticket-orders/501');

    });


    it('disables response caching', async () => {

        const response = await sendOrder();

        expect(
            response.headers.get('Cache-Control'),
        ).toBe('no-store');

    });


    it('requires authentication', async () => {

        const response = await sendOrder({
            token: null,
        });

        expect(response.status).toBe(401);

        expect(
            ticketOrdersService.createTicketOrder,
        ).not.toHaveBeenCalled();

    });


    it('does not allow Vendor accounts', async () => {

        const response = await sendOrder({
            token: 'vendor',
        });

        expect(response.status).toBe(403);

        expect(
            ticketOrdersService.createTicketOrder,
        ).not.toHaveBeenCalled();

    });


    it('does not allow Organizer accounts', async () => {

        const response = await sendOrder({
            token: 'organizer',
        });

        expect(response.status).toBe(403);

        expect(
            ticketOrdersService.createTicketOrder,
        ).not.toHaveBeenCalled();

    });


    it('requires an Idempotency-Key', async () => {

        const response = await sendOrder({
            idempotencyKey: null,
        });

        expect(response.status).toBe(422);

        expect(
            ticketOrdersService.createTicketOrder,
        ).not.toHaveBeenCalled();

    });


    it('rejects an invalid event ID', async () => {

        const response = await sendOrder({

            body: {
                eventId: 'abc',
                ticketTypeId: '802',
            },
        });

        expect(response.status).toBe(422);

    });


    it('requires a ticket type ID', async () => {

        const response = await sendOrder({

            body: {
                eventId: '101',
            },
        });

        expect(response.status).toBe(422);

    });


    it('rejects unsupported request fields', async () => {

        const response = await sendOrder({

            body: {
                ...validBody,
                quantity: 2,
            },
        });

        expect(response.status).toBe(422);

        expect(
            ticketOrdersService.createTicketOrder,
        ).not.toHaveBeenCalled();

    });


    it('returns sold out errors from the service', async () => {

        ticketOrdersService.createTicketOrder
            .mockRejectedValueOnce(

                new AppError(
                    409,
                    'TICKET_SOLD_OUT',
                    'No tickets available',
                ),
            );

        const response = await sendOrder();

        const result = await response.json();

        expect(response.status).toBe(409);

        expect(result.error).toBe('TICKET_SOLD_OUT');

    });


    it('returns Retry-After for requests in progress', async () => {

        ticketOrdersService.createTicketOrder
            .mockRejectedValueOnce(

                new AppError(
                    409,
                    'REQUEST_IN_PROGRESS',
                    'Request in progress',
                ),
            );

        const response = await sendOrder();

        expect(response.status).toBe(409);

        expect(
            response.headers.get('Retry-After'),
        ).toBe('1');

    });
});