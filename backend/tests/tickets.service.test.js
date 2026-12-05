import {
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import {
    createTicketsService,
} from '../src/tickets/tickets.service.js';


// ========================================
// Mock Ticket
// ========================================

function createTicket(overrides = {}) {

    return {

        id: 1n,

        ticket_code: 'TK-TEST-001',

        event_id: 3n,

        owner_user_id: 10n,

        attendee_name: 'Test Visitor',

        attendee_email: 'visitor@example.com',

        status: 'ACTIVE',

        issued_at: new Date(
            '2026-12-05T07:00:00.000Z',
        ),

        checked_in_at: null,

        qr_token: 'test-qr-token',

        event_relation: {

            title: 'Paws & Friends Expo',

            status: 'PUBLISHED',

            end_at: new Date(
                Date.now() + 86400000,
            ),
        },

        order_item_relation: {

            order_id: 2n,

            ticket_type_id: 808n,

            ticket_type_relation: {
                name: 'Free Admission',
            },

            order_relation: {
                status: 'CONFIRMED',
            },
        },

        ...overrides,
    };
}


// ========================================
// Mock Prisma
// ========================================

function createSetup() {

    const prisma = {

        tickets: {

            count: vi.fn(),

            findMany: vi.fn(),

            findFirst: vi.fn(),
        },

        $transaction: vi.fn(),
    };

    prisma.$transaction.mockImplementation(
        async (callback) => callback(prisma),
    );

    const service = createTicketsService({
        prisma,
    });

    return {
        prisma,
        service,
    };
}


// ========================================
// GET /api/me/tickets
// ========================================

describe('Tickets Service - listMyTickets', () => {


    // Test 1
    it('returns only tickets belonging to the current user', async () => {

        const { prisma, service } = createSetup();

        prisma.tickets.count
            .mockResolvedValue(1);

        prisma.tickets.findMany
            .mockResolvedValue([
                createTicket(),
            ]);

        const result =
            await service.listMyTickets({

                userId: '10',

                page: 1,

                pageSize: 20,
            });

        expect(
            prisma.tickets.count,
        ).toHaveBeenCalledWith({

            where: {
                owner_user_id: 10n,
            },
        });

        expect(
            prisma.tickets.findMany,
        ).toHaveBeenCalledWith(

            expect.objectContaining({

                where: {
                    owner_user_id: 10n,
                },

                orderBy: [
                    { issued_at: 'desc' },
                    { id: 'desc' },
                ],

                skip: 0,

                take: 20,
            }),
        );

        expect(
            prisma.$transaction,
        ).toHaveBeenCalledWith(

            expect.any(Function),

            {
                isolationLevel: 'RepeatableRead',
            },
        );

        expect(result.data).toHaveLength(1);

        expect(result.data[0]).toMatchObject({

            id: '1',

            eventId: '3',

            orderId: '2',

            ticketTypeId: '808',

            ticketTypeName: 'Free Admission',

            status: 'ACTIVE',
        });

        expect(result.meta).toEqual({

            page: 1,

            pageSize: 20,

            totalItems: 1,

            totalPages: 1,
        });

        // หน้ารวมต้องไม่มี QR Token

        expect(result.data[0])
            .not.toHaveProperty('qrToken');

        expect(result.data[0])
            .not.toHaveProperty('qr_token');

        const query =
            prisma.tickets.findMany.mock.calls[0][0];

        expect(query.select)
            .not.toHaveProperty('qr_token');
    });


    // Test 2
    it('filters tickets by event and status', async () => {

        const { prisma, service } = createSetup();

        prisma.tickets.count
            .mockResolvedValue(1);

        prisma.tickets.findMany
            .mockResolvedValue([
                createTicket(),
            ]);

        await service.listMyTickets({

            userId: '10',

            page: 1,

            pageSize: 20,

            eventId: '3',

            status: 'ACTIVE',
        });

        const expectedWhere = {

            owner_user_id: 10n,

            event_id: 3n,

            status: 'ACTIVE',
        };

        expect(
            prisma.tickets.count,
        ).toHaveBeenCalledWith({

            where: expectedWhere,
        });

        expect(
            prisma.tickets.findMany,
        ).toHaveBeenCalledWith(

            expect.objectContaining({

                where: expectedWhere,
            }),
        );
    });


    // Test 3
    it('returns an empty list when the user has no tickets', async () => {

        const { prisma, service } = createSetup();

        prisma.tickets.count
            .mockResolvedValue(0);

        const result =
            await service.listMyTickets({

                userId: '10',

                page: 1,

                pageSize: 20,
            });

        expect(result).toEqual({

            data: [],

            meta: {

                page: 1,

                pageSize: 20,

                totalItems: 0,

                totalPages: 0,
            },
        });

        expect(
            prisma.tickets.findMany,
        ).not.toHaveBeenCalled();
    });

});


// ========================================
// GET /api/tickets/:ticketId
// ========================================

describe('Tickets Service - getMyTicket', () => {


    // Test 4
    it('returns ticket details and QR token to the owner', async () => {

        const { prisma, service } = createSetup();

        prisma.tickets.findFirst
            .mockResolvedValue(
                createTicket(),
            );

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(
            prisma.tickets.findFirst,
        ).toHaveBeenCalledWith(

            expect.objectContaining({

                where: {

                    id: 1n,

                    owner_user_id: 10n,
                },

                select: expect.objectContaining({

                    qr_token: true,
                }),
            }),
        );

        expect(result.data.id).toBe('1');

        expect(result.data.ticketCode)
            .toBe('TK-TEST-001');

        expect(result.data.qrToken)
            .toBe('test-qr-token');
    });


    // Test 5
    it('rejects missing tickets or tickets owned by another user', async () => {

        const { prisma, service } = createSetup();

        prisma.tickets.findFirst
            .mockResolvedValue(null);

        await expect(

            service.getMyTicket({

                userId: '99',

                ticketId: '1',
            }),

        ).rejects.toMatchObject({

            code: 'TICKET_NOT_FOUND',
        });

        expect(
            prisma.tickets.findFirst,
        ).toHaveBeenCalledWith(

            expect.objectContaining({

                where: {

                    id: 1n,

                    owner_user_id: 99n,
                },
            }),
        );
    });


    // Tests 6-9
    it.each([

        'USED',

        'CANCELLED',

        'EXPIRED',

        'REFUNDED',

    ])('hides QR token when ticket status is %s', async (status) => {

        const { prisma, service } = createSetup();

        prisma.tickets.findFirst
            .mockResolvedValue(

                createTicket({
                    status,
                }),
            );

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(result.data.status)
            .toBe(status);

        expect(result.data.qrToken)
            .toBeNull();
    });


    // Tests 10-11
    it.each([

        'COMPLETED',

        'CANCELLED',

    ])('hides QR token when event status is %s', async (status) => {

        const { prisma, service } = createSetup();

        const ticket = createTicket();

        ticket.event_relation.status = status;

        prisma.tickets.findFirst
            .mockResolvedValue(ticket);

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(result.data.qrToken)
            .toBeNull();
    });


    // Test 12
    it('hides QR token when the event has ended', async () => {

        const { prisma, service } = createSetup();

        const ticket = createTicket();

        ticket.event_relation.end_at =
            new Date(
                Date.now() - 86400000,
            );

        prisma.tickets.findFirst
            .mockResolvedValue(ticket);

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(result.data.qrToken)
            .toBeNull();
    });


    // Test 13
    it('hides QR token when the ticket has already been checked in', async () => {

        const { prisma, service } = createSetup();

        prisma.tickets.findFirst
            .mockResolvedValue(

                createTicket({

                    checked_in_at: new Date(),
                }),
            );

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(result.data.qrToken)
            .toBeNull();
    });


    // Test 14
    it('hides QR token when the order is not confirmed', async () => {

        const { prisma, service } = createSetup();

        const ticket = createTicket();

        ticket.order_item_relation
            .order_relation.status = 'CANCELLED';

        prisma.tickets.findFirst
            .mockResolvedValue(ticket);

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(result.data.qrToken)
            .toBeNull();
    });


    // Test 15
    it('returns QR token while the event is ongoing', async () => {

        const { prisma, service } = createSetup();

        const ticket = createTicket();

        ticket.event_relation.status = 'ONGOING';

        prisma.tickets.findFirst
            .mockResolvedValue(ticket);

        const result =
            await service.getMyTicket({

                userId: '10',

                ticketId: '1',
            });

        expect(result.data.qrToken)
            .toBe('test-qr-token');
    });

});