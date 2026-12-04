import {
    describe,
    it,
    expect,
    beforeEach,
    vi,
} from 'vitest';

import {
    createFavoritesService,
} from '../src/favorites/favorites.service.js';

import {
    publicVisibility,
} from '../src/events/public-events.service.js';

describe('Favorites Service', () => {

    let prisma;
    let service;

    beforeEach(() => {

        // จำลอง Prisma โดยไม่เชื่อมฐานข้อมูลจริง
        prisma = {
            events: {
                findFirst: vi.fn(),
            },

            favorites: {
                count: vi.fn(),
                findMany: vi.fn(),
                createMany: vi.fn(),
                deleteMany: vi.fn(),
            },

            $transaction: vi.fn(),
        };

        prisma.$transaction.mockImplementation(
            async (callback) => callback(prisma),
        );

        service = createFavoritesService({
            prisma,
        });
    });


    // TEST 1: ยังไม่มีรายการโปรด
    it('returns an empty favorites list', async () => {

        prisma.favorites.count.mockResolvedValue(0);

        const result = await service.listFavorites(
            {
                page: 1,
                pageSize: 20,
            },
            '10',
        );

        expect(result).toEqual({
            data: [],
            meta: {
                page: 1,
                pageSize: 20,
                totalItems: 0,
                totalPages: 0,
            },
        });

        expect(prisma.favorites.findMany)
            .not.toHaveBeenCalled();
    });


    // TEST 2: ดึงเฉพาะรายการของเจ้าของบัญชี
    // และอีเวนต์ที่ยังมองเห็นแบบ Public
    it('filters favorites by user and public visibility', async () => {

        prisma.favorites.count.mockResolvedValue(1);
        prisma.favorites.findMany.mockResolvedValue([]);

        await service.listFavorites(
            {
                page: 1,
                pageSize: 20,
            },
            '10',
        );

        const expectedWhere = {
            user_id: 10n,
            event_relation: {
                is: publicVisibility,
            },
        };

        expect(prisma.favorites.count)
            .toHaveBeenCalledWith({
                where: expectedWhere,
            });

        expect(prisma.favorites.findMany)
            .toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expectedWhere,
                }),
            );
    });


    // TEST 3: ตรวจสอบ Pagination และการเรียงลำดับ
    it('applies pagination and favorite ordering', async () => {

        prisma.favorites.count.mockResolvedValue(5);
        prisma.favorites.findMany.mockResolvedValue([]);

        const result = await service.listFavorites(
            {
                page: 2,
                pageSize: 2,
            },
            '10',
        );

        expect(prisma.favorites.findMany)
            .toHaveBeenCalledWith(
                expect.objectContaining({
                    skip: 2,
                    take: 2,
                    orderBy: [
                        { created_at: 'desc' },
                        { event_id: 'desc' },
                    ],
                }),
            );

        expect(result.meta).toEqual({
            page: 2,
            pageSize: 2,
            totalItems: 5,
            totalPages: 3,
        });
    });


    // TEST 4: บันทึกอีเวนต์สำเร็จ
    it('saves a public event as favorite', async () => {

        prisma.events.findFirst.mockResolvedValue({
            id: 1n,
        });

        prisma.favorites.createMany.mockResolvedValue({
            count: 1,
        });

        const result = await service.saveFavorite(
            '10',
            '1',
        );

        expect(prisma.events.findFirst)
            .toHaveBeenCalledWith({
                where: {
                    AND: [
                        publicVisibility,
                        { id: 1n },
                    ],
                },
                select: {
                    id: true,
                },
            });

        expect(prisma.favorites.createMany)
            .toHaveBeenCalledWith({
                data: [
                    {
                        user_id: 10n,
                        event_id: 1n,
                    },
                ],
                skipDuplicates: true,
            });

        expect(result).toEqual({
            data: {
                eventId: '1',
                isFavorite: true,
            },
        });
    });


    // TEST 5: บันทึกอีเวนต์เดิมซ้ำ
    it('returns success when favorite already exists', async () => {

        prisma.events.findFirst.mockResolvedValue({
            id: 1n,
        });

        // จำลองกรณี Prisma ไม่ได้เพิ่ม Record ใหม่
        // เนื่องจากมีรายการนี้อยู่แล้ว
        prisma.favorites.createMany.mockResolvedValue({
            count: 0,
        });

        const result = await service.saveFavorite(
            '10',
            '1',
        );

        expect(result).toEqual({
            data: {
                eventId: '1',
                isFavorite: true,
            },
        });

        expect(prisma.favorites.createMany)
            .toHaveBeenCalledWith(
                expect.objectContaining({
                    skipDuplicates: true,
                }),
            );
    });


    // TEST 6: ไม่อนุญาตให้บันทึกงานที่ไม่มีอยู่
    // หรืองานที่ไม่สามารถมองเห็นแบบ Public
    it('rejects unavailable or non-public events', async () => {

        prisma.events.findFirst.mockResolvedValue(null);

        await expect(
            service.saveFavorite('10', '12'),
        ).rejects.toThrow('Event not found');

        expect(prisma.favorites.createMany)
            .not.toHaveBeenCalled();
    });


    // TEST 7: ลบเฉพาะรายการของเจ้าของบัญชี
    it('removes a favorite belonging to the user', async () => {

        prisma.favorites.deleteMany.mockResolvedValue({
            count: 1,
        });

        await service.removeFavorite(
            '10',
            '1',
        );

        expect(prisma.favorites.deleteMany)
            .toHaveBeenCalledWith({
                where: {
                    user_id: 10n,
                    event_id: 1n,
                },
            });
    });


    // TEST 8: ลบรายการที่ไม่มีอยู่แล้วได้
    it('allows removing a non-existing favorite', async () => {

        prisma.favorites.deleteMany.mockResolvedValue({
            count: 0,
        });

        await expect(
            service.removeFavorite('10', '1'),
        ).resolves.toBeUndefined();
    });
});