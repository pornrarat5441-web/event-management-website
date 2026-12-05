import { AppError } from '../utils/app-error.js';

const BOOTH_STATUSES = [
    'AVAILABLE',
    'PAYMENT_HOLD',
    'RESERVED_PENDING_REVIEW',
    'RESERVED',
    'REFUND_HOLD',
    'UNAVAILABLE',
];

const MAX_BIGINT = 9223372036854775807n;

function positiveInteger(value, max, message = 'Invalid integer parameter') {
    if (
        typeof value !== 'string' ||
        !/^[1-9][0-9]{0,18}$/.test(value) ||
        BigInt(value) > max
    ) {
        throw new AppError(422, 'VALIDATION_ERROR', message);
    }
    return BigInt(value);
}

export function parseBoothRequest(eventId, query = {}) {
    const allowedQueries = [
        'page',
        'pageSize',
        'status',
        'zoneId',
        'boothTypeId',
    ];

    if (Object.keys(query).some((key) => !allowedQueries.includes(key))) {
        throw new AppError(
            422,
            'VALIDATION_ERROR',
            'Unexpected query parameter',
        );
    }

    for (const key of allowedQueries) {
        if (Array.isArray(query[key])) {
            throw new AppError(
                422,
                'VALIDATION_ERROR',
                'Duplicate query parameter',
            );
        }
    }

    let status = null;
    if (query.status !== undefined) {
        if (!BOOTH_STATUSES.includes(query.status)) {
            throw new AppError(
                422,
                'VALIDATION_ERROR',
                'Invalid booth status',
                [{ field: 'status', code: 'INVALID_ENUM', message: 'Invalid booth status' }],
            );
        }
        status = query.status;
    }

    const zoneId = query.zoneId !== undefined
        ? positiveInteger(query.zoneId, MAX_BIGINT, 'Invalid zoneId')
        : null;

    const boothTypeId = query.boothTypeId !== undefined
        ? positiveInteger(query.boothTypeId, MAX_BIGINT, 'Invalid boothTypeId')
        : null;

    return {
        eventId: positiveInteger(eventId, MAX_BIGINT, 'Invalid eventId'),
        status,
        zoneId,
        boothTypeId,
        page: Number(
            positiveInteger(query.page ?? '1', BigInt(Number.MAX_SAFE_INTEGER), 'Invalid page'),
        ),
        pageSize: Number(
            positiveInteger(query.pageSize ?? '20', 100n, 'Invalid pageSize'),
        ),
    };
}

function toBoothDto(booth, now) {
    const effectiveStatus =
        booth.status === 'PAYMENT_HOLD' &&
        booth.hold_expires_at &&
        booth.hold_expires_at <= now
            ? 'AVAILABLE'
            : booth.status;

    const confirmedApp = booth.vendor_applications_booth_id_back?.[0] ?? null;
    const confirmedVendor = confirmedApp?.vendor_profile_relation
        ? {
            id: String(confirmedApp.vendor_profile_relation.id),
            shopName: confirmedApp.vendor_profile_relation.shop_name,
            logoUrl: confirmedApp.vendor_profile_relation.logo_url ?? null,
        }
        : null;

    return {
        id: String(booth.id),
        eventId: String(booth.event_id),
        boothCode: booth.booth_code,
        boothName: booth.booth_name ?? null,
        status: effectiveStatus,
        zone: booth.zone_relation
            ? {
                id: String(booth.zone_relation.id),
                name: booth.zone_relation.name,
                description: booth.zone_relation.description ?? null,
                sortOrder: booth.zone_relation.sort_order,
            }
            : null,
        boothType: {
            id: String(booth.booth_type_relation.id),
            name: booth.booth_type_relation.name,
            description: booth.booth_type_relation.description ?? null,
            widthM: booth.booth_type_relation.width_m != null
                ? Number(booth.booth_type_relation.width_m)
                : null,
            depthM: booth.booth_type_relation.depth_m != null
                ? Number(booth.booth_type_relation.depth_m)
                : null,
            price: Number(booth.booth_type_relation.price),
        },
        vendor: confirmedVendor,
    };
}

export async function listEventBooths({ prisma, publicVisibility, input }) {
    const { eventId, status, zoneId, boothTypeId, page, pageSize } = input;
    const now = new Date();

    return prisma.$transaction(async (tx) => {
        const event = await tx.events.findFirst({
            where: {
                AND: [publicVisibility, { id: eventId }],
            },
            select: { id: true },
        });

        if (!event) {
            throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
        }

        if (zoneId !== null) {
            const zone = await tx.booth_zones.findFirst({
                where: { id: zoneId, event_id: eventId },
                select: { id: true },
            });
            if (!zone) {
                throw new AppError(
                    422,
                    'VALIDATION_ERROR',
                    'Zone does not belong to this event',
                    [{ field: 'zoneId', code: 'INVALID_REFERENCE', message: 'Zone not found in this event' }],
                );
            }
        }

        if (boothTypeId !== null) {
            const boothType = await tx.booth_types.findFirst({
                where: { id: boothTypeId, event_id: eventId },
                select: { id: true },
            });
            if (!boothType) {
                throw new AppError(
                    422,
                    'VALIDATION_ERROR',
                    'Booth type does not belong to this event',
                    [{ field: 'boothTypeId', code: 'INVALID_REFERENCE', message: 'Booth type not found in this event' }],
                );
            }
        }

        const where = { event_id: eventId };

        if (zoneId !== null) {
            where.zone_id = zoneId;
        }
        if (boothTypeId !== null) {
            where.booth_type_id = boothTypeId;
        }
        if (status === 'AVAILABLE') {
            where.OR = [
                { status: 'AVAILABLE' },
                { status: 'PAYMENT_HOLD', hold_expires_at: { lte: now } },
            ];
        } else if (status === 'PAYMENT_HOLD') {
            where.status = 'PAYMENT_HOLD';
            where.hold_expires_at = { gt: now };
        } else if (status !== null) {
            where.status = status;
        }

        const totalItems = await tx.booths.count({ where });
        const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
        const skip = (page - 1) * pageSize;

        const rows = skip >= totalItems
            ? []
            : await tx.booths.findMany({
                where,
                orderBy: [{ booth_code: 'asc' }, { id: 'asc' }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    event_id: true,
                    booth_code: true,
                    booth_name: true,
                    status: true,
                    hold_expires_at: true,
                    zone_relation: {
                        select: {
                            id: true,
                            name: true,
                            description: true,
                            sort_order: true,
                        },
                    },
                    booth_type_relation: {
                        select: {
                            id: true,
                            name: true,
                            description: true,
                            width_m: true,
                            depth_m: true,
                            price: true,
                        },
                    },
                    vendor_applications_booth_id_back: {
                        where: { status: 'CONFIRMED' },
                        take: 1,
                        select: {
                            vendor_profile_relation: {
                                select: {
                                    id: true,
                                    shop_name: true,
                                    logo_url: true,
                                },
                            },
                        },
                    },
                },
            });

        return {
            data: rows.map((row) => toBoothDto(row, now)),
            meta: {
                page,
                pageSize,
                totalItems,
                totalPages,
            },
        };
    });
}
