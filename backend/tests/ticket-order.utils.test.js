import { describe, expect, it } from 'vitest';

import {
    generateOrderNo,
    calculatePaymentDueAt,
} from '../src/ticket-orders/ticket-order.utils.js';


const now = new Date('2026-12-10T07:00:00Z');

const event = {
    start_at: new Date('2026-12-18T03:00:00Z'),
    ticket_sale_end_at: null,
};

const ticketType = {
    sale_end_at: null,
};


describe('Ticket Order Utilities', () => {

    it('generates different order numbers', () => {

        const first = generateOrderNo();
        const second = generateOrderNo();

        expect(first).not.toBe(second);

        expect(first.startsWith('TO-')).toBe(true);

    });


    it('allows 15 minutes for payment', () => {

        const result = calculatePaymentDueAt(
            now,
            event,
            ticketType,
        );

        expect(result.toISOString()).toBe(
            '2026-12-10T07:15:00.000Z',
        );

    });


    it('limits payment time by event sale deadline', () => {

        const result = calculatePaymentDueAt(
            now,

            {
                ...event,
                ticket_sale_end_at:
                    new Date('2026-12-10T07:10:00Z'),
            },

            ticketType,
        );

        expect(result.toISOString()).toBe(
            '2026-12-10T07:10:00.000Z',
        );

    });


    it('limits payment time by ticket type deadline', () => {

        const result = calculatePaymentDueAt(
            now,

            event,

            {
                sale_end_at:
                    new Date('2026-12-10T07:05:00Z'),
            },
        );

        expect(result.toISOString()).toBe(
            '2026-12-10T07:05:00.000Z',
        );

    });


    it('does not allow payment after event starts', () => {

        const result = calculatePaymentDueAt(
            now,

            {
                ...event,
                start_at:
                    new Date('2026-12-10T07:03:00Z'),
            },

            ticketType,
        );

        expect(result.toISOString()).toBe(
            '2026-12-10T07:03:00.000Z',
        );

    });


    it('rejects expired payment deadlines', () => {

        expect(() =>
            calculatePaymentDueAt(
                now,

                {
                    ...event,
                    ticket_sale_end_at:
                        new Date('2026-12-10T06:00:00Z'),
                },

                ticketType,
            ),
        ).toThrow();

    });

});