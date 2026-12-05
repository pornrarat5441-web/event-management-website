import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    beforeEach,
    vi,
} from 'vitest';

import express from 'express';
import { randomUUID } from 'node:crypto';

import {
    createTicketOrdersRouter,
} from '../src/ticket-orders/ticket-orders.routes.js';

import {
    errorHandler,
} from '../src/middleware/error-handler.js';

import {
    AppError,
} from '../src/utils/app-error.js';


describe('Ticket Order Cancellation API', () => {

    let server;
    let baseUrl;

    const cancelTicketOrder = vi.fn();

    const order = {
        id: '501',
        userId: '20',
        eventId: '101',
        status: 'CANCELLED',
        totalAmount: 250,
    };


    beforeAll(async () => {

        const authService = {

            authenticateAccessToken: vi.fn(
                async (token) => {

                    const accounts = {

                        visitor: {
                            id: '20',
                            role: 'VISITOR',
                        },

                        vendor: {
                            id: '30',
                            role: 'VENDOR',
                        },

                        organizer: {
                            id: '40',
                            role: 'ORGANIZER',
                        },
                    };

                    return {
                        user: accounts[token],
                    };
                },
            ),
        };

        const ticketOrdersService = {
            cancelTicketOrder,
        };

        const app = express();

        app.use(express.json());

        app.use(
            '/api/ticket-orders',

            createTicketOrdersRouter({
                authService,
                ticketOrdersService,
            }),
        );

        app.use(errorHandler);

        await new Promise((resolve, reject) => {

            server = app.listen(
                0,
                '127.0.0.1',
                resolve,
            );

            server.once('error', reject);
        });

        baseUrl =
            `http://127.0.0.1:${server.address().port}`;
    });


    beforeEach(() => {

        cancelTicketOrder.mockReset();

        cancelTicketOrder.mockResolvedValue({

            status: 200,

            body: {
                data: order,
            },
        });
    });


    afterAll(async () => {

        if (server) {

            await new Promise((resolve) => {
                server.close(resolve);
            });
        }
    });


    function request({

        orderId = '501',

        token = 'visitor',

        key = randomUUID(),

        body = {},

    } = {}) {

        const headers = {

            'Content-Type': 'application/json',

            'Idempotency-Key': key,
        };

        if (token) {

            headers.Authorization =
                `Bearer ${token}`;
        }

        return fetch(

            `${baseUrl}/api/ticket-orders/${orderId}/cancel`,

            {
                method: 'POST',

                headers,

                body: JSON.stringify(body),
            },
        );
    }


    // Test 1
    it('Guest cannot cancel an order', async () => {

        const response = await request({
            token: null,
        });

        expect(response.status).toBe(401);

        expect(cancelTicketOrder)
            .not.toHaveBeenCalled();
    });


    // Tests 2-3
    it.each([
        'vendor',
        'organizer',
    ])('%s cannot cancel a visitor order', async (token) => {

        const response = await request({
            token,
        });

        expect(response.status).toBe(403);

        expect(cancelTicketOrder)
            .not.toHaveBeenCalled();
    });


    // Tests 4-5
    it.each([
        'abc',
        '-1',
    ])('rejects invalid order ID %s', async (orderId) => {

        const response = await request({
            orderId,
        });

        expect(response.status).toBe(422);

        expect(cancelTicketOrder)
            .not.toHaveBeenCalled();
    });


    // Test 6
    it('rejects unexpected fields in the request body', async () => {

        const response = await request({

            body: {
                userId: '99',
            },
        });

        expect(response.status).toBe(422);

        expect(cancelTicketOrder)
            .not.toHaveBeenCalled();
    });


    // Test 7
    it('returns cancelled order and forwards the correct identity and key', async () => {

        const key = randomUUID();

        const response = await request({
            key,
        });

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body.data).toEqual(order);

        expect(cancelTicketOrder)
            .toHaveBeenCalledExactlyOnceWith({

                userId: '20',

                orderId: '501',

                idempotencyKey: key,
            });

        expect(
            response.headers.get('Cache-Control'),
        ).toBe('no-store');
    });


    // Test 8
    it('returns 404 when the service cannot find an owned order', async () => {

        cancelTicketOrder.mockRejectedValue(

            new AppError(
                404,
                'ORDER_NOT_FOUND',
                'Ticket order not found',
            ),
        );

        const response = await request();

        const body = await response.json();

        expect(response.status).toBe(404);

        expect(body.error)
            .toBe('ORDER_NOT_FOUND');
    });


    // Test 9
    it('returns 409 for an invalid order state', async () => {

        cancelTicketOrder.mockRejectedValue(

            new AppError(
                409,
                'INVALID_STATE',
                'This ticket order cannot be cancelled',
            ),
        );

        const response = await request();

        const body = await response.json();

        expect(response.status).toBe(409);

        expect(body.error)
            .toBe('INVALID_STATE');
    });


    // Test 10
    it('returns 409 when the reservation has expired', async () => {

        cancelTicketOrder.mockRejectedValue(

            new AppError(
                409,
                'RESERVATION_EXPIRED',
                'Reservation has expired',
            ),
        );

        const response = await request();

        const body = await response.json();

        expect(response.status).toBe(409);

        expect(body.error)
            .toBe('RESERVATION_EXPIRED');
    });

});