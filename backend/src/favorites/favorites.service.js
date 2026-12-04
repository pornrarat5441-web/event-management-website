import { AppError } from '../utils/app-error.js';

import {
    publicVisibility,
    summarySelect,
    toSummary,
} from '../events/public-events.service.js';

export function createFavoritesService({ prisma }) {

    // ดึงรายการโปรดของผู้ใช้
    async function listFavorites(query, userId) {

        const { page, pageSize } = query;

        const now = new Date();

        const availableBooth = {
            OR: [
                {
                    status: 'AVAILABLE',
                },
                {
                    status: 'PAYMENT_HOLD',
                    hold_expires_at: {
                        lte: now,
                    },
                },
            ],
        };

        const where = {
            user_id: BigInt(userId),

            event_relation: {
                is: publicVisibility,
            },
        };

        const skip = (page - 1) * pageSize;

        return prisma.$transaction(async (tx) => {

            const totalItems = await tx.favorites.count({
                where,
            });

            const rows = skip >= totalItems
                ? []
                : await tx.favorites.findMany({
                    where,

                    select: {
                        event_relation: {
                            select: summarySelect(
                                availableBooth,
                            ),
                        },
                    },

                    orderBy: [
                        { created_at: 'desc' },
                        { event_id: 'desc' },
                    ],

                    skip,
                    take: pageSize,
                });

            return {
                data: rows.map(
                    (row) => toSummary(
                        row.event_relation,
                    ),
                ),

                meta: {
                    page,
                    pageSize,
                    totalItems,

                    totalPages: Math.ceil(
                        totalItems / pageSize,
                    ),
                },
            };

        }, {
            isolationLevel: 'RepeatableRead',
        });
    }


    // บันทึกอีเวนต์ลงรายการโปรด
    async function saveFavorite(userId, eventId) {

        const userKey = BigInt(userId);
        const eventKey = BigInt(eventId);

        return prisma.$transaction(async (tx) => {

            const event = await tx.events.findFirst({
                where: {
                    AND: [
                        publicVisibility,
                        {
                            id: eventKey,
                        },
                    ],
                },

                select: {
                    id: true,
                },
            });

            if (!event) {

                throw new AppError(
                    404,
                    'EVENT_NOT_FOUND',
                    'Event not found',
                );
            }

            // ป้องกันการบันทึกอีเวนต์ซ้ำ
            await tx.favorites.createMany({
                data: [
                    {
                        user_id: userKey,
                        event_id: eventKey,
                    },
                ],

                skipDuplicates: true,
            });

            return {
                data: {
                    eventId: String(eventKey),
                    isFavorite: true,
                },
            };

        });
    }


    // ลบอีเวนต์ออกจากรายการโปรด
    async function removeFavorite(userId, eventId) {

        await prisma.favorites.deleteMany({
            where: {
                user_id: BigInt(userId),
                event_id: BigInt(eventId),
            },
        });
    }


    return {
        listFavorites,
        saveFavorite,
        removeFavorite,
    };
}