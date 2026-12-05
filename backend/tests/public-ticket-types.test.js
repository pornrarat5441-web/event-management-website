import { describe, expect, it } from 'vitest';

import {
    parseTicketRequest,
    ticketSummary,
    listTicketTypes,
} from '../src/events/public-ticket-types.js';


const now = new Date('2026-12-04T12:00:00Z');

const event = {
    id: 101n,
    status: 'PUBLISHED',
    max_attendees: 1000,
    start_at: new Date('2026-12-18T03:00:00Z'),
    ticket_sale_start_at: null,
    ticket_sale_end_at: null,
};

const ticketType = {
    id: 1n,
    name: 'Standard',
    description: null,
    price: '150.00',
    quantity_total: 100,
    max_per_order: 10,
    sale_start_at: null,
    sale_end_at: null,
    status: 'ON_SALE',
};


describe('Public Ticket Types', () => {

    it('uses default pagination', () => {

        expect(
            parseTicketRequest('101', {}),
        ).toEqual({
            eventId: 101n,
            page: 1,
            pageSize: 20,
        });

    });


    it('rejects invalid event ID and pagination', () => {

        expect(() =>
            parseTicketRequest('abc', {}),
        ).toThrow();

        expect(() =>
            parseTicketRequest('101', {
                pageSize: '101',
            }),
        ).toThrow();

        expect(() =>
            parseTicketRequest('101', {
                page: '0',
            }),
        ).toThrow();

    });


    it('calculates available tickets correctly', () => {

        const result = ticketSummary(
            event,
            ticketType,
            30,
            10,
            960,
            now,
        );

        expect(result.availableQuantity).toBe(60);
        expect(result.canBook).toBe(true);
        expect(result.maxPerOrder).toBe(1);

    });


    it('returns SOLD_OUT when tickets run out', () => {

        const result = ticketSummary(
            event,
            ticketType,
            100,
            0,
            900,
            now,
        );

        expect(result.status).toBe('SOLD_OUT');
        expect(result.canBook).toBe(false);

    });


    it('does not allow booking when event capacity is full', () => {

        const result = ticketSummary(
            event,
            ticketType,
            10,
            0,
            0,
            now,
        );

        expect(result.availableQuantity).toBe(90);
        expect(result.canBook).toBe(false);

    });


    it('does not reopen a ticket type explicitly marked SOLD_OUT', () => {

        const result = ticketSummary(
            event,

            {
                ...ticketType,
                status: 'SOLD_OUT',
            },

            80,
            0,
            920,
            now,
        );

        expect(result.status).toBe('SOLD_OUT');
        expect(result.canBook).toBe(false);

    });


    it('does not reopen closed ticket types', () => {

        const result = ticketSummary(
            event,

            {
                ...ticketType,
                status: 'CLOSED',
            },

            0,
            0,
            1000,
            now,
        );

        expect(result.status).toBe('CLOSED');
        expect(result.canBook).toBe(false);

    });


    it('does not allow booking for completed events', () => {

        const result = ticketSummary(
            {
                ...event,
                status: 'COMPLETED',
            },

            ticketType,
            0,
            0,
            1000,
            now,
        );

        expect(result.canBook).toBe(false);

    });


    it('does not allow booking after the sale ends', () => {

        const result = ticketSummary(
            event,

            {
                ...ticketType,
                sale_end_at: new Date(
                    '2026-12-01T00:00:00Z',
                ),
            },

            0,
            0,
            1000,
            now,
        );

        expect(result.canBook).toBe(false);

    });


    it('returns 404 when event is not visible', async () => {

        const prisma = {
            $transaction: (callback) =>
                callback({
                    events: {
                        findFirst: async () => null,
                    },
                }),
        };

        await expect(
            listTicketTypes(
                prisma,
                {},
                {
                    eventId: 999n,
                    page: 1,
                    pageSize: 20,
                },
            ),
        ).rejects.toMatchObject({
            status: 404,
            code: 'EVENT_NOT_FOUND',
        });

    });

});