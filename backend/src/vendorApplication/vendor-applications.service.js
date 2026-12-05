import { AppError } from '../utils/app-error.js';
import { runIdempotent } from '../services/idempotency.service.js';
import { vendorVisibility } from '../events/public-events.service.js';

const HOLD_MINUTES = 15;

function calculateHoldExpiresAt(now, event) {
    const fifteenMinutesLater = new Date(now.getTime() + HOLD_MINUTES * 60 * 1000);
    const candidates = [fifteenMinutesLater, event.start_at];
    if (event.booth_booking_end_at) {
        candidates.push(event.booth_booking_end_at);
    }
    return new Date(Math.min(...candidates.map((d) => d.getTime())));
}

function selectPaymentId(payments = []) {
    if (!payments.length) return null;
    const paid = payments.find((p) => p.status === 'PAID');
    if (paid) return String(paid.id);
    const pending = payments.find((p) => p.status === 'PENDING');
    if (pending) return String(pending.id);
    return String(payments[0].id);
}

function selectRefundId(payments = []) {
    for (const p of payments) {
        if (p.refunds_payment_id_back?.length) {
            return String(p.refunds_payment_id_back[0].id);
        }
    }
    return null;
}

export function formatApplicationDto(app, now = new Date(), { includeOrganizerNote = false } = {}) {
    const heldBooth = app.booths_held_by_application_id_back;
    const isActivelyHeld =
        app.status === 'PENDING_PAYMENT' &&
        heldBooth &&
        heldBooth.hold_expires_at &&
        heldBooth.hold_expires_at > now;

    const effectiveStatus =
        app.status === 'PENDING_PAYMENT' && !isActivelyHeld
            ? 'PAYMENT_EXPIRED'
            : app.status;

    const paymentDueAt = isActivelyHeld
        ? heldBooth.hold_expires_at.toISOString()
        : null;

    const dto = {
        id: String(app.id),
        eventId: String(app.event_id),
        vendorProfileId: String(app.vendor_profile_id),
        boothId: String(app.booth_id),
        boothCode: app.booth_relation.booth_code,
        shopName: app.vendor_profile_relation.shop_name,
        amount: Number(app.booth_relation.booth_type_relation.price),
        status: effectiveStatus,
        applicationMessage: app.application_message ?? null,
        rejectionReason: app.rejection_reason ?? null,
        paymentDueAt,
        paymentId: selectPaymentId(app.payments_vendor_application_id_back),
        refundId: selectRefundId(app.payments_vendor_application_id_back),
        createdAt: app.created_at.toISOString(),
        paidAt: app.paid_at?.toISOString() ?? null,
        reviewedAt: app.reviewed_at?.toISOString() ?? null,
        approvedAt: app.approved_at?.toISOString() ?? null,
        rejectedAt: app.rejected_at?.toISOString() ?? null,
        cancelledAt: app.cancelled_at?.toISOString() ?? null,
        updatedAt: app.updated_at.toISOString(),
    };

    if (includeOrganizerNote) {
        dto.organizerNote = app.organizer_note ?? null;
    }

    return dto;
}

const applicationSelect = {
    id: true,
    event_id: true,
    vendor_profile_id: true,
    booth_id: true,
    status: true,
    application_message: true,
    organizer_note: true,
    rejection_reason: true,
    created_at: true,
    paid_at: true,
    reviewed_at: true,
    approved_at: true,
    rejected_at: true,
    cancelled_at: true,
    updated_at: true,
    booth_relation: {
        select: {
            booth_code: true,
            booth_type_relation: {
                select: { price: true },
            },
        },
    },
    vendor_profile_relation: {
        select: {
            user_id: true,
            shop_name: true,
        },
    },
    booths_held_by_application_id_back: {
        select: {
            id: true,
            hold_expires_at: true,
        },
    },
    payments_vendor_application_id_back: {
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        select: {
            id: true,
            status: true,
            refunds_payment_id_back: {
                orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
                take: 1,
                select: { id: true },
            },
        },
    },
};

export function createVendorApplicationsService({ prisma }) {
    async function listMyApplications(vendorUserId) {
        const applications =
            await prisma.vendor_applications.findMany({
                where: {
                    vendor_profile_relation: {
                        is: {
                            user_id: BigInt(vendorUserId),
                        },
                    },
                },
                select: {
                    id: true,
                    event_id: true,
                    vendor_profile_id: true,
                    booth_id: true,
                    status: true,
                    application_message: true,
                    rejection_reason: true,
                    created_at: true,
                    paid_at: true,
                    reviewed_at: true,
                    approved_at: true,
                    rejected_at: true,
                    cancelled_at: true,
                    updated_at: true,
                    event_relation: {
                        select: {
                            id: true,
                            title: true,
                            slug: true,
                            short_description: true,
                            cover_image_url: true,
                            floor_plan_image_url: true,
                            venue_name: true,
                            province: true,
                            start_at: true,
                            end_at: true,
                        },
                    },
                    booth_relation: {
                        select: {
                            id: true,
                            booth_code: true,
                            booth_name: true,
                            status: true,
                            zone_relation: {
                                select: { name: true },
                            },
                            booth_type_relation: {
                                select: {
                                    width_m: true,
                                    depth_m: true,
                                    price: true,
                                },
                            },
                        },
                    },
                    payments_vendor_application_id_back: {
                        select: {
                            id: true,
                            payment_no: true,
                            amount: true,
                            method: true,
                            status: true,
                            provider_reference: true,
                            qr_expires_at: true,
                            paid_at: true,
                            created_at: true,
                            refunds_payment_id_back: {
                                select: {
                                    id: true,
                                    refund_no: true,
                                    amount: true,
                                    reason: true,
                                    status: true,
                                    requested_at: true,
                                    completed_at: true,
                                },
                            },
                        },
                    },
                },
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'desc' },
                ],
            });

        return applications.map((application) => ({
            id: application.id.toString(),
            eventId: application.event_id.toString(),
            vendorProfileId: application.vendor_profile_id.toString(),
            boothId: application.booth_id.toString(),
            status: application.status,
            applicationMessage: application.application_message,
            rejectionReason: application.rejection_reason,
            createdAt: application.created_at.toISOString(),
            paidAt: application.paid_at?.toISOString() ?? null,
            reviewedAt: application.reviewed_at?.toISOString() ?? null,
            approvedAt: application.approved_at?.toISOString() ?? null,
            rejectedAt: application.rejected_at?.toISOString() ?? null,
            cancelledAt: application.cancelled_at?.toISOString() ?? null,
            updatedAt: application.updated_at.toISOString(),
            boothCode: application.booth_relation.booth_code,
            booth: {
                id: application.booth_relation.id.toString(),
                code: application.booth_relation.booth_code,
                name: application.booth_relation.booth_name,
                status: application.booth_relation.status,
                zone: application.booth_relation.zone_relation?.name ?? null,
                widthM: application.booth_relation.booth_type_relation.width_m?.toString() ?? null,
                depthM: application.booth_relation.booth_type_relation.depth_m?.toString() ?? null,
                price: application.booth_relation.booth_type_relation.price.toString(),
            },
            event: {
                id: application.event_relation.id.toString(),
                title: application.event_relation.title,
                slug: application.event_relation.slug,
                shortDescription: application.event_relation.short_description,
                coverImageUrl: application.event_relation.cover_image_url,
                floorPlanImageUrl: application.event_relation.floor_plan_image_url,
                venueName: application.event_relation.venue_name,
                province: application.event_relation.province,
                startAt: application.event_relation.start_at.toISOString(),
                endAt: application.event_relation.end_at.toISOString(),
            },
            payments: application.payments_vendor_application_id_back.map((payment) => ({
                id: payment.id.toString(),
                paymentNo: payment.payment_no,
                amount: payment.amount.toString(),
                method: payment.method,
                status: payment.status,
                providerReference: payment.provider_reference,
                qrExpiresAt: payment.qr_expires_at?.toISOString() ?? null,
                paidAt: payment.paid_at?.toISOString() ?? null,
                createdAt: payment.created_at.toISOString(),
                refunds: payment.refunds_payment_id_back.map((refund) => ({
                    id: refund.id.toString(),
                    refundNo: refund.refund_no,
                    amount: refund.amount.toString(),
                    reason: refund.reason,
                    status: refund.status,
                    requestedAt: refund.requested_at.toISOString(),
                    completedAt: refund.completed_at?.toISOString() ?? null,
                })),
            })),
        }));
    }

    async function createApplication({ userId, body, idempotencyKey }) {
        return runIdempotent({
            prisma,
            userId,
            method: 'POST',
            path: '/api/vendor-applications',
            key: idempotencyKey,
            body,
            execute: async (tx) => {
                const now = new Date();
                const eventId = BigInt(body.eventId);
                const boothId = BigInt(body.boothId);

                const event = await tx.events.findFirst({
                    where: {
                        id: eventId,
                        ...vendorVisibility,
                    },
                    select: {
                        id: true,
                        status: true,
                        start_at: true,
                        booth_booking_start_at: true,
                        booth_booking_end_at: true,
                        event_allowed_vendor_categories_event_id_back: {
                            select: { vendor_category_id: true },
                        },
                    },
                });

                if (!event) {
                    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
                }

                const isOpenStatus =
                    event.status === 'VENDOR_OPEN' || event.status === 'PUBLISHED';
                const inBookingWindow =
                    now < event.start_at &&
                    (!event.booth_booking_start_at || now >= event.booth_booking_start_at) &&
                    (!event.booth_booking_end_at || now < event.booth_booking_end_at);

                if (!isOpenStatus || !inBookingWindow) {
                    throw new AppError(
                        409,
                        'BOOKING_NOT_OPEN',
                        'Booth booking is not open for this event',
                    );
                }

                const vendorProfile = await tx.vendor_profiles.findUnique({
                    where: { user_id: BigInt(userId) },
                    select: {
                        id: true,
                        shop_name: true,
                        vendor_profile_categories_vendor_profile_id_back: {
                            select: { vendor_category_id: true },
                        },
                    },
                });

                if (!vendorProfile) {
                    throw new AppError(
                        403,
                        'FORBIDDEN',
                        'Vendor profile not found',
                    );
                }

                const allowedIds = new Set(
                    event.event_allowed_vendor_categories_event_id_back.map(
                        (c) => c.vendor_category_id,
                    ),
                );
                const vendorIds =
                    vendorProfile.vendor_profile_categories_vendor_profile_id_back.map(
                        (c) => c.vendor_category_id,
                    );

                const isEligible =
                    allowedIds.size > 0 &&
                    vendorIds.some((id) => allowedIds.has(id));

                if (!isEligible) {
                    throw new AppError(
                        403,
                        'VENDOR_CATEGORY_NOT_ALLOWED',
                        'Your shop category is not eligible for this event',
                    );
                }

                // Lock the booth row in PostgreSQL to prevent concurrent booking races
                const [lockedBooth] = await tx.$queryRaw`
                    SELECT id
                    FROM booths
                    WHERE id = ${boothId} AND event_id = ${eventId}
                    FOR UPDATE
                `;

                if (!lockedBooth) {
                    throw new AppError(404, 'BOOTH_NOT_FOUND', 'Booth not found');
                }

                const booth = await tx.booths.findUnique({
                    where: { id: boothId },
                    select: {
                        id: true,
                        booth_code: true,
                        status: true,
                        held_by_application_id: true,
                        hold_expires_at: true,
                        booth_type_relation: {
                            select: { price: true },
                        },
                    },
                });

                if (Number(booth.booth_type_relation.price) <= 0) {
                    throw new AppError(
                        409,
                        'BOOTH_UNAVAILABLE',
                        'Only paid booths can be booked',
                    );
                }

                const isAvailable =
                    booth.status === 'AVAILABLE' ||
                    (booth.status === 'PAYMENT_HOLD' &&
                        booth.hold_expires_at &&
                        booth.hold_expires_at <= now);

                if (!isAvailable) {
                    throw new AppError(
                        409,
                        'BOOTH_UNAVAILABLE',
                        'Booth is no longer available',
                    );
                }

                // Release expired hold if there was one
                if (
                    booth.status === 'PAYMENT_HOLD' &&
                    booth.held_by_application_id
                ) {
                    await tx.vendor_applications.updateMany({
                        where: {
                            id: booth.held_by_application_id,
                            status: 'PENDING_PAYMENT',
                        },
                        data: {
                            status: 'PAYMENT_EXPIRED',
                            updated_at: now,
                        },
                    });

                    await tx.payments.updateMany({
                        where: {
                            vendor_application_id: booth.held_by_application_id,
                            status: 'PENDING',
                        },
                        data: {
                            status: 'EXPIRED',
                            updated_at: now,
                        },
                    });

                    await tx.booths.update({
                        where: { id: booth.id },
                        data: {
                            held_by_application_id: null,
                            hold_expires_at: null,
                        },
                    });
                }

                const holdExpiresAt = calculateHoldExpiresAt(now, event);
                if (holdExpiresAt <= now) {
                    throw new AppError(
                        409,
                        'BOOKING_NOT_OPEN',
                        'Booth booking window has ended',
                    );
                }

                const created = await tx.vendor_applications.create({
                    data: {
                        event_id: eventId,
                        vendor_profile_id: vendorProfile.id,
                        booth_id: boothId,
                        status: 'PENDING_PAYMENT',
                        application_message: body.applicationMessage ?? null,
                    },
                });

                await tx.booths.update({
                    where: { id: boothId },
                    data: {
                        status: 'PAYMENT_HOLD',
                        held_by_application_id: created.id,
                        hold_expires_at: holdExpiresAt,
                        updated_at: now,
                    },
                });

                const fullApp = await tx.vendor_applications.findUnique({
                    where: { id: created.id },
                    select: applicationSelect,
                });

                return {
                    status: 201,
                    location: `/api/vendor-applications/${created.id}`,
                    body: {
                        data: formatApplicationDto(fullApp, now),
                    },
                };
            },
        });
    }

    async function listMyApplicationsContract({ userId, query }) {
        const now = new Date();
        const { page, pageSize, eventId, status } = query;

        const where = {
            vendor_profile_relation: {
                is: { user_id: BigInt(userId) },
            },
        };

        if (eventId) {
            where.event_id = BigInt(eventId);
        }

        if (status === 'PENDING_PAYMENT') {
            where.status = 'PENDING_PAYMENT';
            where.booths_held_by_application_id_back = {
                is: { hold_expires_at: { gt: now } },
            };
        } else if (status === 'PAYMENT_EXPIRED') {
            where.OR = [
                { status: 'PAYMENT_EXPIRED' },
                {
                    status: 'PENDING_PAYMENT',
                    OR: [
                        { booths_held_by_application_id_back: { is: null } },
                        {
                            booths_held_by_application_id_back: {
                                is: { hold_expires_at: { lte: now } },
                            },
                        },
                    ],
                },
            ];
        } else if (status) {
            where.status = status;
        }

        const totalItems = await prisma.vendor_applications.count({ where });
        const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
        const skip = (page - 1) * pageSize;

        const rows = skip >= totalItems
            ? []
            : await prisma.vendor_applications.findMany({
                where,
                select: applicationSelect,
                orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
                skip,
                take: pageSize,
            });

        return {
            data: rows.map((row) => formatApplicationDto(row, now)),
            meta: {
                page,
                pageSize,
                totalItems,
                totalPages,
            },
        };
    }

    async function getApplicationById({ userId, role, applicationId }) {
        const now = new Date();
        const app = await prisma.vendor_applications.findUnique({
            where: { id: BigInt(applicationId) },
            select: {
                ...applicationSelect,
                event_relation: {
                    select: {
                        organizer_profile_relation: {
                            select: { user_id: true },
                        },
                    },
                },
            },
        });

        if (!app) {
            throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
        }

        const callerId = BigInt(userId);
        const isVendorOwner =
            role === 'VENDOR' && app.vendor_profile_relation.user_id === callerId;
        const isOrganizerOwner =
            role === 'ORGANIZER' &&
            app.event_relation.organizer_profile_relation.user_id === callerId;

        if (!isVendorOwner && !isOrganizerOwner) {
            throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
        }

        return {
            data: formatApplicationDto(app, now, {
                includeOrganizerNote: isOrganizerOwner,
            }),
        };
    }

    async function cancelApplication({ userId, applicationId, idempotencyKey }) {
        return runIdempotent({
            prisma,
            userId,
            method: 'POST',
            path: `/api/vendor-applications/${applicationId}/cancel`,
            key: idempotencyKey,
            body: {},
            execute: async (tx) => {
                const now = new Date();
                const appId = BigInt(applicationId);

                const [lockedApp] = await tx.$queryRaw`
                    SELECT id
                    FROM vendor_applications
                    WHERE id = ${appId}
                    FOR UPDATE
                `;

                if (!lockedApp) {
                    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
                }

                const app = await tx.vendor_applications.findUnique({
                    where: { id: appId },
                    select: applicationSelect,
                });

                if (app.vendor_profile_relation.user_id !== BigInt(userId)) {
                    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
                }

                if (app.status === 'CANCELLED') {
                    return {
                        status: 200,
                        body: { data: formatApplicationDto(app, now) },
                    };
                }

                if (app.status !== 'PENDING_PAYMENT') {
                    throw new AppError(
                        409,
                        'INVALID_STATE',
                        'Application cannot be cancelled in its current state',
                    );
                }

                const paidPayment = await tx.payments.findFirst({
                    where: { vendor_application_id: appId, status: 'PAID' },
                    select: { id: true },
                });

                if (paidPayment) {
                    throw new AppError(
                        409,
                        'INVALID_STATE',
                        'Application has already been paid',
                    );
                }

                const heldBooth = app.booths_held_by_application_id_back;
                if (!heldBooth || !heldBooth.hold_expires_at || heldBooth.hold_expires_at <= now) {
                    throw new AppError(
                        409,
                        'RESERVATION_EXPIRED',
                        'Reservation has already expired',
                    );
                }

                await tx.vendor_applications.update({
                    where: { id: appId },
                    data: {
                        status: 'CANCELLED',
                        cancelled_at: now,
                        updated_at: now,
                    },
                });

                await tx.payments.updateMany({
                    where: {
                        vendor_application_id: appId,
                        status: 'PENDING',
                    },
                    data: {
                        status: 'CANCELLED',
                        updated_at: now,
                    },
                });

                await tx.booths.updateMany({
                    where: {
                        id: app.booth_id,
                        held_by_application_id: appId,
                    },
                    data: {
                        status: 'AVAILABLE',
                        held_by_application_id: null,
                        hold_expires_at: null,
                        updated_at: now,
                    },
                });

                const updated = await tx.vendor_applications.findUnique({
                    where: { id: appId },
                    select: applicationSelect,
                });

                return {
                    status: 200,
                    body: { data: formatApplicationDto(updated, now) },
                };
            },
        });
    }

    return {
        listMyApplications,
        createApplication,
        listMyApplicationsContract,
        getApplicationById,
        cancelApplication,
    };
}
