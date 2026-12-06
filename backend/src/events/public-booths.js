import { AppError } from '../utils/app-error.js';
import { findMalformedBoothIds, findUnsafeHoldIds, vendorBookableBooth, vendorBookingDecision } from './vendor-booking-eligibility.js';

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
        'bookableForMe',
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

    if (query.bookableForMe !== undefined && !['true', 'false'].includes(query.bookableForMe)) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Invalid bookableForMe filter');
    }

    return {
        eventId: positiveInteger(eventId, MAX_BIGINT, 'Invalid eventId'),
        status,
        zoneId,
        boothTypeId,
        bookableForMe: query.bookableForMe === 'true',
        page: Number(
            positiveInteger(query.page ?? '1', BigInt(Number.MAX_SAFE_INTEGER), 'Invalid page'),
        ),
        pageSize: Number(
            positiveInteger(query.pageSize ?? '20', 100n, 'Invalid pageSize'),
        ),
    };
}

function toBoothDto(booth, effectiveStatus) {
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

export async function listEventBooths({ prisma, publicVisibility, input, vendorUserId, organizer = false }) {
    const { eventId, status, zoneId, boothTypeId, page, pageSize, bookableForMe } = input;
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
        const blockedBy = vendorUserId ? await vendorBookingDecision(tx, eventId, vendorUserId, now) : null;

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

        const invalidIds = await findMalformedBoothIds(tx, { id: eventId });
        const where = { event_id: eventId, ...(invalidIds.length && { id: { notIn: invalidIds } }) };

        if (zoneId !== null) {
            where.zone_id = zoneId;
        }
        if (boothTypeId !== null) {
            where.booth_type_id = boothTypeId;
        }
        const unsafeIds = await findUnsafeHoldIds(tx, { id: eventId });
        const available = vendorBookableBooth(now, unsafeIds, { paid: false });
        const bookableFilter = vendorBookableBooth(now, unsafeIds);
        const filters = [];
        if (status === 'AVAILABLE') {
            filters.push(available);
        } else if (status === 'PAYMENT_HOLD') {
            where.status = 'PAYMENT_HOLD';
            filters.push({ NOT: available });
        } else if (status !== null) {
            where.status = status;
        }
        if (bookableForMe) filters.push(blockedBy ? { id: { in: [] } } : bookableFilter);
        if (filters.length) where.AND = filters;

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
                    ...(organizer && { held_by_application_relation: { select: { id: true, event_id: true, booth_id: true } } }),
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
                        where: {
                            status: 'CONFIRMED', event_id: eventId,
                            ...(!organizer && { vendor_profile_relation: { user_relation: { role: 'VENDOR', account_status: 'ACTIVE' } } }),
                        },
                        orderBy: { id: 'desc' },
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

        async function loadMatchingIds(rows, filter) {
            if (!rows.length) return new Set();
            const matches = await tx.booths.findMany({
                where: { AND: [{ id: { in: rows.map(row => row.id) } }, filter] },
                select: { id: true },
            });
            return new Set(matches.map(booth => booth.id));
        }

        const projected = await loadMatchingIds(rows.filter(row => row.status === 'PAYMENT_HOLD'), available);
        const bookable = bookableForMe ? new Set(rows.map(row => row.id))
            : vendorUserId && !blockedBy ? await loadMatchingIds(rows, bookableFilter) : new Set();

        const inventory = {};
        if (organizer || vendorUserId) {
            const zones = await tx.booth_zones.findMany({ where: { event_id: eventId }, orderBy: [{ sort_order: 'asc' }, { id: 'asc' }] });
            inventory.zones = zones.map(zone => ({ id: String(zone.id), name: zone.name, description: zone.description }));
        }
        if (organizer) {
            const types = await tx.booth_types.findMany({ where: { event_id: eventId }, orderBy: { id: 'asc' } });
            inventory.boothTypes = types.map(type => ({
                id: String(type.id), name: type.name, description: type.description, price: Number(type.price),
                widthM: type.width_m == null ? null : Number(type.width_m),
                depthM: type.depth_m == null ? null : Number(type.depth_m),
            }));
        }

        return {
            ...inventory,
            ...(vendorUserId && { vendorBooking: { blockedBy } }),
            data: rows.map(row => {
                const dto = toBoothDto(row, projected.has(row.id) ? 'AVAILABLE' : row.status);
                if (vendorUserId) dto.canBook = bookable.has(row.id);
                if (organizer) {
                    const held = row.held_by_application_relation;
                    dto.storedStatus = row.status;
                    dto.currentApplicationId = held?.event_id === eventId && held.booth_id === row.id ? String(held.id) : null;
                    dto.holdExpiresAt = row.hold_expires_at?.toISOString() ?? null;
                }
                return dto;
            }),
            meta: {
                page,
                pageSize,
                totalItems,
                totalPages,
            },
        };
    }, { isolationLevel: 'RepeatableRead' });
}
