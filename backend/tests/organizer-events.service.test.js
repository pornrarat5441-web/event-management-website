import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createOrganizerEventsService,
} from '../src/events/organizer-events.service.js';

let prisma;
let service;

function makeEvent(id) {
    return {
        id,
        title: `Event ${id}`,
        slug: `event-${id}`,
        short_description: null,
        cover_image_url: null,
        venue_name: 'Bangkok',
        province: 'กรุงเทพมหานคร',
        start_at: new Date('2027-01-10T03:00:00.000Z'),
        end_at: new Date('2027-01-10T12:00:00.000Z'),
        status: 'DRAFT',
    };
}

beforeEach(() => {
    prisma = {
        events: {
            findMany: vi.fn().mockResolvedValue([]),
        },
    };

    service = createOrganizerEventsService({ prisma });
});

describe('Organizer events service', () => {
    it('กรองเจ้าของด้วย user ID ผ่าน organizer profile', async () => {
        await service.listMyEvents({
            userId: '42',
            page: 1,
            limit: 20,
        });

        expect(prisma.events.findMany).toHaveBeenCalledTimes(1);
        expect(prisma.events.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    organizer_profile_relation: {
                        is: {
                            user_id: 42n,
                        },
                    },
                },
                skip: 0,
                take: 21,
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'desc' },
                ],
            }),
        );
    });

    it('แปลง bigint และวันที่เป็นข้อมูลที่ส่ง JSON ได้', async () => {
        prisma.events.findMany.mockResolvedValue([
            makeEvent(9007199254740993n),
        ]);

        const result = await service.listMyEvents({
            userId: '42',
            page: 1,
            limit: 20,
        });

        expect(result).toEqual({
            data: [{
                id: '9007199254740993',
                title: 'Event 9007199254740993',
                slug: 'event-9007199254740993',
                shortDescription: null,
                coverImageUrl: null,
                venueName: 'Bangkok',
                province: 'กรุงเทพมหานคร',
                startAt: '2027-01-10T03:00:00.000Z',
                endAt: '2027-01-10T12:00:00.000Z',
                status: 'DRAFT',
            }],
            pagination: {
                page: 1,
                limit: 20,
                hasNextPage: false,
            },
        });

        expect(() => JSON.stringify(result)).not.toThrow();
    });

    it('คืนรายการว่างเมื่อไม่พบงาน', async () => {
        const result = await service.listMyEvents({
            userId: '42',
            page: 1,
            limit: 20,
        });

        expect(result).toEqual({
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                hasNextPage: false,
            },
        });
    });

    it('แบ่งหน้าและไม่ส่งรายการส่วนเกินกลับไป', async () => {
        prisma.events.findMany.mockResolvedValue([
            makeEvent(3n),
            makeEvent(4n),
            makeEvent(5n),
        ]);

        const result = await service.listMyEvents({
            userId: '42',
            page: 2,
            limit: 2,
        });

        expect(prisma.events.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                skip: 2,
                take: 3,
            }),
        );

        expect(result.data.map((event) => event.id)).toEqual([
            '3',
            '4',
        ]);
        expect(result.pagination).toEqual({
            page: 2,
            limit: 2,
            hasNextPage: true,
        });
    });

    it('รายการครบ limit พอดีและไม่มีส่วนเกินถือว่าไม่มีหน้าถัดไป', async () => {
        prisma.events.findMany.mockResolvedValue([
            makeEvent(1n),
            makeEvent(2n),
        ]);

        const result = await service.listMyEvents({
            userId: '42',
            page: 1,
            limit: 2,
        });

        expect(result.data).toHaveLength(2);
        expect(result.pagination.hasNextPage).toBe(false);
    });

    it('ส่งต่อข้อผิดพลาดฐานข้อมูล ไม่ตอบเป็นรายการว่าง', async () => {
        const error = new Error('Database unavailable');
        prisma.events.findMany.mockRejectedValue(error);

        await expect(service.listMyEvents({
            userId: '42',
            page: 1,
            limit: 20,
        })).rejects.toBe(error);
    });
});