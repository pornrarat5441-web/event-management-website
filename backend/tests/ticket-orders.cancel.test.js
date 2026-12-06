import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';
import { Prisma } from '../src/generated/prisma/index.js';

import {
    createTicketOrdersCancelService,
} from '../src/ticket-orders/ticket-orders.cancel.service.js';

import {
    runIdempotent,
} from '../src/services/idempotency.service.js';

import {
    createTicketOrdersReadService,
} from '../src/ticket-orders/ticket-orders.read.service.js';


// ========================================
// Mock Shared Services
// ========================================

vi.mock('../src/services/idempotency.service.js', () => ({
    runIdempotent: vi.fn(),
}));

vi.mock(
    '../src/ticket-orders/ticket-orders.read.service.js',
    () => ({
        createTicketOrdersReadService: vi.fn(),
    }),
);


// ========================================
// Mock Data
// ========================================

const userId = '20';

const orderId = '501';

const idempotencyKey =
    '550e8400-e29b-41d4-a716-446655440000';


function createMockOrder(overrides = {}) {

    return {

        id: 501n,
        event_id: 10n,

        user_id: 20n,

        status: 'PENDING_PAYMENT',

        paid_at: null,

        confirmed_at: null,

        payment_due_at: new Date(
            Date.now() + 600000,
        ),

        ...overrides,
    };
}


// ========================================
// Cancellation Tests
// ========================================

describe('Ticket Orders Cancellation Service', () => {

    let prisma;

    let tx;

    let service;

    let getMyTicketOrder;

    let cancelledOrder;


    beforeEach(() => {

        vi.resetAllMocks();

        cancelledOrder = {

            data: {

                id: '501',

                userId: '20',

                status: 'CANCELLED',

                totalAmount: 250,

                cancelledAt: new Date().toISOString(),
            },
        };


        getMyTicketOrder = vi.fn()
            .mockResolvedValue(cancelledOrder);


        tx = {

            $queryRaw: vi.fn()
                .mockResolvedValue([
                    { id: 501n },
                ]),

            ticket_orders: {

                findFirst: vi.fn()
                    .mockResolvedValue(
                        createMockOrder(),
                    ),

                updateMany: vi.fn()
                    .mockResolvedValue({
                        count: 1,
                    }),
            },

            payments: {

                findFirst: vi.fn()
                    .mockResolvedValue(null),

                updateMany: vi.fn()
                    .mockResolvedValue({
                        count: 1,
                    }),
            },
            tickets: { findFirst: vi.fn().mockResolvedValue(null) },
        };


        prisma = {};


        // จำลอง Idempotency Service
        // ให้เรียก Business Logic ด้วย Transaction Client

        runIdempotent.mockImplementation(
            async ({ execute }) => execute(tx),
        );


        createTicketOrdersReadService
            .mockReturnValue({
                getMyTicketOrder,
            });


        service = createTicketOrdersCancelService({
            prisma,
        });
    });


    function cancel(overrides = {}) {

        return service.cancelTicketOrder({

            userId,

            orderId,

            idempotencyKey,

            ...overrides,
        });
    }


    // Test 1
    it('cancels an unpaid ticket order successfully', async () => {

        const result = await cancel();

        expect(result).toEqual({

            status: 200,

            body: cancelledOrder,
        });

        expect(
            tx.ticket_orders.updateMany,
        ).toHaveBeenCalledTimes(1);
    });


    // Test 2
    it('uses the shared idempotency service', async () => {

        await cancel();

        expect(runIdempotent)
            .toHaveBeenCalledWith({

                prisma,

                userId: '20',

                method: 'POST',

                path: '/api/ticket-orders/501/cancel',

                key: idempotencyKey,

                body: {},
                authorizeReplay: expect.any(Function),

                execute: expect.any(Function),
            });
    });


    // Test 3
    it('locks the order using order ID and owner ID', async () => {

        await cancel();

        const [event, order] = tx.$queryRaw.mock.calls.map(([strings, ...values]) => Prisma.sql(strings, ...values));
        expect(event.text).toMatch(/FROM events.*FOR UPDATE/s);
        expect(event.values).toEqual([10n]);
        expect(order.text).toMatch(/FROM ticket_orders.*AND user_id.*FOR UPDATE/s);
        expect(order.values).toEqual([501n, 10n, 20n]);
    });


    // Test 4
    it('locks related payments before checking payment status', async () => {

        await cancel();

        const [strings, ...values] = tx.$queryRaw.mock.calls[2];
        const query = Prisma.sql(strings, ...values);

        expect(query.text)
            .toContain('FROM payments');

        expect(query.text)
            .toContain('FOR UPDATE');

        expect(query.values)
            .toEqual([501n]);

        expect(
            tx.$queryRaw.mock.invocationCallOrder[2],
        ).toBeLessThan(
            tx.payments.findFirst.mock
                .invocationCallOrder[0],
        );
    });


    // Test 5
    it('rejects orders that do not belong to the current user', async () => {

        tx.$queryRaw.mockResolvedValueOnce([]);

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'ORDER_NOT_FOUND',
            });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();

        expect(
            tx.payments.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 6
    it('rejects an order that cannot be found after locking', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(null);

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'ORDER_NOT_FOUND',
            });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 7
    it('returns the existing result when already cancelled', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({

                    status: 'CANCELLED',
                }),
            );

        const result = await cancel();

        expect(result).toEqual({

            status: 200,

            body: cancelledOrder,
        });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();

        expect(
            tx.payments.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 8
    it('rejects an expired order', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({

                    status: 'EXPIRED',
                }),
            );

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'RESERVATION_EXPIRED',
            });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Tests 9-10
    it.each([

        'CONFIRMED',

        'REFUNDED',

    ])('rejects an order with status %s', async (status) => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({
                    status,
                }),
            );

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'INVALID_STATE',
            });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 11
    it('rejects an order that has a paid timestamp', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({

                    paid_at: new Date(),
                }),
            );

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'INVALID_STATE',
            });

        expect(
            tx.payments.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 12
    it('rejects an order that has a confirmed timestamp', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({

                    confirmed_at: new Date(),
                }),
            );

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'INVALID_STATE',
            });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 13
    it('rejects an order with a successful payment', async () => {

        tx.payments.findFirst
            .mockResolvedValue({

                id: 801n,
            });

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'INVALID_STATE',
            });

        expect(
            tx.payments.updateMany,
        ).not.toHaveBeenCalled();

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 14
    it('rejects an order past its payment deadline', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({

                    payment_due_at: new Date(
                        Date.now() - 60000,
                    ),
                }),
            );

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'RESERVATION_EXPIRED',
            });

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 15
    it('does not cancel an order without a valid payment deadline', async () => {

        tx.ticket_orders.findFirst
            .mockResolvedValue(

                createMockOrder({

                    payment_due_at: null,
                }),
            );

        await expect(cancel()).rejects.toThrow();

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();
    });


    // Test 16
    it('updates only unpaid pending orders owned by the current user', async () => {

        await cancel();

        expect(
            tx.ticket_orders.updateMany,
        ).toHaveBeenCalledWith({

            where: {

                id: 501n,

                user_id: 20n,

                status: 'PENDING_PAYMENT',

                paid_at: null,

                confirmed_at: null,

                payment_due_at: {

                    gt: expect.any(Date),
                },
            },

            data: {

                status: 'CANCELLED',

                cancelled_at: expect.any(Date),
            },
        });
    });


    // Test 17
    it('cancels only pending ticket payments', async () => {

        await cancel();

        expect(
            tx.payments.updateMany,
        ).toHaveBeenCalledWith({

            where: {

                ticket_order_id: 501n,

                status: 'PENDING',

                vendor_application_id: null,
                paid_at: null,
            },

            data: {

                status: 'CANCELLED',

                updated_at: expect.any(Date),
            },
        });
    });


    // Test 18
    it('rejects when the order changes before cancellation completes', async () => {

        tx.ticket_orders.updateMany
            .mockResolvedValue({

                count: 0,
            });

        await expect(cancel())
            .rejects.toMatchObject({

                code: 'INVALID_STATE',
            });

        expect(getMyTicketOrder)
            .not.toHaveBeenCalled();
    });


    // Test 19
    it('reads the updated order using the same transaction client', async () => {

        await cancel();

        expect(
            createTicketOrdersReadService,
        ).toHaveBeenCalledWith({

            prisma: tx,
        });

        expect(getMyTicketOrder)
            .toHaveBeenCalledWith({

                userId: 20n,

                orderId: 501n,
            });
    });


    // Test 20
    it('propagates payment update errors without updating the order', async () => {

        tx.payments.updateMany
            .mockRejectedValue(

                new Error(
                    'Payment update failed',
                ),
            );

        await expect(cancel())
            .rejects.toThrow(
                'Payment update failed',
            );

        expect(
            tx.ticket_orders.updateMany,
        ).not.toHaveBeenCalled();

        expect(getMyTicketOrder)
            .not.toHaveBeenCalled();
    });

});
