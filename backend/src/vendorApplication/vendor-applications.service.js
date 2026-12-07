import { writeNotification } from '../notifications/notifications.service.js';
import { AppError } from '../utils/app-error.js';
import { runIdempotent } from '../services/idempotency.service.js';
import { vendorVisibility } from '../events/public-events.service.js';
import { findUnsafeHoldIds, vendorBookableBooth, vendorBookingDecision } from '../events/vendor-booking-eligibility.js';

import { lockApplication, lockBooth, lockEvent, lockVendorParent } from '../reservations/reservation-locks.js';
import { matchingDeadline, reservationDeadline } from '../reservations/reservation-state.js';
import { finishVendorHold } from '../reservations/reservation-transitions.js';
import { lockOwnedEvent } from '../events/organizer-ownership.js';
import { lockPaymentParent, satang } from '../payments/payment-parent.js';
import { createEntitlementRefund, findFulfillmentCapture, hasEntitlementConflict } from '../payments/entitlement-refunds.service.js';
import { formatRefundDto } from '../payments/payments.service.js';
import { readSandboxEvidence, sandboxEvidence, summarizePayments } from '../payments/payment-summary.js';

function unavailableBooth() {
    return new AppError(409, 'BOOTH_UNAVAILABLE', 'Booth is no longer available');
}

function applicationNotFound() {
    return new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
}

async function verifyApplicationOwner(tx, userId, applicationId) {
    const owner = await tx.vendor_applications.findFirst({
        where: { id: BigInt(applicationId), vendor_profile_relation: { user_id: BigInt(userId) } },
        select: { id: true },
    });
    if (!owner) throw applicationNotFound();
}

const eventSelect = {
    id: true, title: true, slug: true, short_description: true, cover_image_url: true,
    floor_plan_image_url: true, venue_name: true, province: true, start_at: true, end_at: true, status: true,
};

function formatEvent(event) {
    return {
        id: String(event.id), title: event.title, slug: event.slug, shortDescription: event.short_description,
        coverImageUrl: event.cover_image_url, floorPlanImageUrl: event.floor_plan_image_url,
        venueName: event.venue_name, province: event.province,
        startAt: event.start_at.toISOString(), endAt: event.end_at.toISOString(), status: event.status,
    };
}

const holdSelect = { id: true, event_id: true, status: true, held_by_application_id: true, hold_expires_at: true };

function effectiveApplication(app, now) {
    const deadline = matchingDeadline(app, app.booths_held_by_application_id_back);
    const live = app.status === 'PENDING_PAYMENT' && deadline && deadline > now;
    return {
        status: app.status === 'PENDING_PAYMENT' && !live ? 'PAYMENT_EXPIRED' : app.status,
        storedStatus: app.status,
        paymentDueAt: live ? deadline.toISOString() : null,
        reservationExpiresAt: (app.reservation_expires_at ?? deadline)?.toISOString() ?? null,
    };
}

function paymentStatus(payment, now) {
    if (payment.status === 'PENDING' && !payment.paid_at && !payment.provider_reference && payment.qr_expires_at <= now
        && payment.qr_expires_at !== null) return 'EXPIRED';
    return payment.status;
}

export function formatApplicationDto(app, now = new Date(), { includeOrganizerNote = false } = {}) {
    const attempts = app.payments_vendor_application_id_back;
    const owned = attempts.filter(row => row.payer_user_id === app.vendor_profile_relation.user_id && row.ticket_order_id === null);
    const { payment, paymentId, paymentStatus, compensationPaymentIds } = summarizePayments(owned, now);
    const entitlementRefund = payment?.refunds_payment_id_back.find(row => row.effect === 'RELEASE_BOOTH');
    const refund = entitlementRefund ?? payment?.refunds_payment_id_back[0];
    const hasBooth = app.booth_relation.event_id === app.event_id;
    const effective = effectiveApplication(app, now);
    const unsafePayment = owned.length !== attempts.length || owned.some(row => sandboxEvidence(row)
        || (!row.sandbox && (row.status === 'PAID' || row.paid_at || row.provider_reference || row.refunds_payment_id_back.length))
        || row.payout_items_payment_id_back
        || (app.amount_snapshot && !app.amount_snapshot.equals(row.amount)))
        || (app.amount_snapshot === null && new Set(owned.map(row => row.amount.toString())).size > 1);

    return {
        id: String(app.id), eventId: String(app.event_id), vendorProfileId: String(app.vendor_profile_id),
        boothId: String(app.booth_id), boothCode: hasBooth ? app.booth_relation.booth_code : null,
        boothName: hasBooth ? app.booth_relation.booth_name : null,
        shopName: app.vendor_profile_relation.shop_name,
        event: formatEvent(app.event_relation),
        amount: app.amount_snapshot == null ? null : Number(app.amount_snapshot),
        ...effective,
        canCancel: Boolean(effective.paymentDueAt && !app.paid_at && !app.reviewed_at && !app.approved_at && !app.rejected_at && !unsafePayment),
        applicationMessage: app.application_message ?? null,
        rejectionReason: app.rejection_reason ?? null,
        paymentId, paymentStatus, compensationPaymentIds,
        refundId: refund ? String(refund.id) : null,
        refundStatus: refund?.status ?? null,
        entitlementRefundId: entitlementRefund ? String(entitlementRefund.id) : null,
        entitlementRefundStatus: entitlementRefund?.status ?? null,
        entitlementState: hasBooth && app.booths_held_by_application_id_back?.id === app.booth_id
            ? app.booths_held_by_application_id_back.status : null,
        createdAt: app.created_at.toISOString(),
        paidAt: app.paid_at?.toISOString() ?? null,
        reviewedAt: app.reviewed_at?.toISOString() ?? null,
        approvedAt: app.approved_at?.toISOString() ?? null,
        rejectedAt: app.rejected_at?.toISOString() ?? null,
        cancelledAt: app.cancelled_at?.toISOString() ?? null,
        updatedAt: app.updated_at.toISOString(),
        ...(includeOrganizerNote && { organizerNote: app.organizer_note ?? null }),
    };
}

const applicationSelect = {
    id: true,
    amount_snapshot: true,
    reservation_expires_at: true,
    event_relation: { select: eventSelect },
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
            booth_name: true,
            event_id: true,
        },
    },
    vendor_profile_relation: {
        select: {
            user_id: true,
            shop_name: true,
        },
    },
    booths_held_by_application_id_back: { select: holdSelect },
    payments_vendor_application_id_back: {
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        select: {
            id: true,
            status: true,
            amount: true,
            payer_user_id: true,
            ticket_order_id: true,
            qr_expires_at: true,
            paid_at: true,
            provider_reference: true,
            ...readSandboxEvidence,
            payout_items_payment_id_back: { select: { id: true } },
            refunds_payment_id_back: {
                orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
                select: { id: true, status: true, effect: true },
            },
        },
    },
};

function reviewWindow(event, now) {
    return ['VENDOR_OPEN', 'PUBLISHED'].includes(event.status) && now < event.start_at;
}

function reviewAssignment(app, booth) {
    return app.status === 'PAID_PENDING_REVIEW' && app.paid_at && !app.reviewed_at && !app.approved_at && !app.rejected_at
        && booth?.event_id === app.event_id && booth.id === app.booth_id
        && booth.status === 'RESERVED_PENDING_REVIEW' && booth.held_by_application_id === app.id
        && booth.hold_expires_at === null;
}

async function reviewCapture(db, parent) {
    if (!reviewAssignment(parent.row, parent.booth)) return null;
    const capture = await findFulfillmentCapture(db, parent);
    if (!capture || capture.refund || await hasEntitlementConflict(db, parent)) return null;
    return capture;
}

async function formatOrganizerApplication(db, app, now) {
    const parent = {
        ticket: false, row: app, booth: app.booths_held_by_application_id_back,
        payer: app.vendor_profile_relation.user_id, amount: satang(app.amount_snapshot),
        where: { vendor_application_id: app.id },
    };
    const capture = app.paid_at ? await findFulfillmentCapture(db, parent) : null;
    const canReview = Boolean(capture && !capture.refund && reviewAssignment(app, parent.booth)
        && reviewWindow(app.event_relation, now) && !await hasEntitlementConflict(db, parent));
    return {
        ...formatApplicationDto(app, now, { includeOrganizerNote: true }),
        canReview,
        verifiedFulfillmentAmount: capture ? Number(capture.amount_satang) / 100 : null,
    };
}

async function listApplications(prisma, where, { page, pageSize, status }, now, includeOrganizerNote = false) {
    const invalidHolds = ['PENDING_PAYMENT', 'PAYMENT_EXPIRED'].includes(status)
        ? await findUnsafeHoldIds(prisma, { id: where.event_id, checkPayment: false })
        : [];
    const liveHold = {
        OR: [{ reservation_expires_at: null }, { reservation_expires_at: { gt: now } }],
        booths_held_by_application_id_back: { is: { status: 'PAYMENT_HOLD', hold_expires_at: { gt: now }, id: { notIn: invalidHolds } } },
    };
    if (status === 'PENDING_PAYMENT') {
        Object.assign(where, { status: 'PENDING_PAYMENT', ...liveHold });
    } else if (status === 'PAYMENT_EXPIRED') {
        where.OR = [
            { status: 'PAYMENT_EXPIRED' },
            { status: 'PENDING_PAYMENT', NOT: liveHold },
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

    const data = [];
    for (const row of rows) {
        data.push(includeOrganizerNote ? await formatOrganizerApplication(prisma, row, now) : formatApplicationDto(row, now));
    }
    return {
        data,
        meta: {
            page,
            pageSize,
            totalItems,
            totalPages,
        },
    };
}

export async function listOrganizerApplications(prisma, eventId, owner, query) {
    return prisma.$transaction(async tx => {
        const event = await tx.events.findFirst({ where: { id: eventId, ...owner }, select: { id: true } });
        if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
        return listApplications(
            tx,
            { event_id: eventId, booth_relation: { event_id: eventId } },
            query,
            new Date(),
            true,
        );
    }, { isolationLevel: 'RepeatableRead' });
}

export function createVendorApplicationsService({ prisma, hostedFinanceGuard }) {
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
                    amount_snapshot: true,
                    reservation_expires_at: true,
                    booths_held_by_application_id_back: { select: holdSelect },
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
                    event_relation: { select: eventSelect },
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
                                },
                            },
                        },
                    },
                    payments_vendor_application_id_back: {
                        where: { payer_user_id: BigInt(vendorUserId), ticket_order_id: null },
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

        const now = new Date();
        return applications.map((application) => ({
            id: application.id.toString(),
            eventId: application.event_id.toString(),
            vendorProfileId: application.vendor_profile_id.toString(),
            boothId: application.booth_id.toString(),
            ...effectiveApplication(application, now),
            amount: application.amount_snapshot == null ? null : Number(application.amount_snapshot),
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
                price: application.amount_snapshot?.toString() ?? null,
            },
            event: formatEvent(application.event_relation),
            payments: application.payments_vendor_application_id_back.map((payment) => ({
                id: payment.id.toString(),
                paymentNo: payment.payment_no,
                amount: payment.amount.toString(),
                method: payment.method,
                status: paymentStatus(payment, now),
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
            authorizeReplay: (tx, response) => verifyApplicationOwner(tx, userId, response.data.id),
            execute: async (tx) => {
                const eventId = BigInt(body.eventId);
                const boothId = BigInt(body.boothId);
                const actorId = BigInt(userId);

                await lockEvent(tx, eventId, { shared: true });
                const event = await tx.events.findFirst({
                    where: { id: eventId, ...vendorVisibility },
                    select: { start_at: true, booth_booking_end_at: true },
                });
                if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');

                const [vendor] = await tx.$queryRaw`
                    SELECT vp.id FROM vendor_profiles vp JOIN users u ON u.id = vp.user_id
                    WHERE u.id = ${actorId} AND u.role = 'VENDOR' AND u.account_status = 'ACTIVE'
                    FOR SHARE OF vp
                `;
                if (!vendor) throw new AppError(403, 'FORBIDDEN', 'Vendor profile not found');

                // Match exact active categories and lock both sides of the eligibility mapping.
                const categories = await tx.$queryRaw`
                    SELECT vc.id FROM vendor_categories vc
                    JOIN vendor_profile_categories m ON m.vendor_category_id = vc.id
                    JOIN event_allowed_vendor_categories a ON a.vendor_category_id = vc.id
                    WHERE vc.is_active AND m.vendor_profile_id = ${vendor.id} AND a.event_id = ${eventId}
                    ORDER BY vc.id FOR SHARE OF vc, m, a
                `;

                const booth = await lockBooth(tx, eventId, boothId);
                if (!booth) throw new AppError(404, 'BOOTH_NOT_FOUND', 'Booth not found');

                const [type] = await tx.$queryRaw`
                    SELECT price FROM booth_types WHERE id = ${booth.booth_type_id} AND event_id = ${eventId}
                    FOR SHARE
                `;
                const zone = booth.zone_id && await tx.booth_zones.findFirst({
                    where: { id: booth.zone_id, event_id: eventId }, select: { id: true },
                });

                async function recheckBooking(now) {
                    const decision = await vendorBookingDecision(tx, eventId, actorId, now);
                    if (decision === 'BOOKING_NOT_OPEN') {
                        throw new AppError(409, decision, 'Booth booking is not open for this event');
                    }
                    if (decision || categories.length === 0) {
                        throw new AppError(403, 'VENDOR_CATEGORY_NOT_ALLOWED', 'Your shop category is not eligible for this event');
                    }
                }

                let now = new Date();
                await recheckBooking(now);
                if (!type || !type.price.gt(0) || (booth.zone_id && !zone)) throw unavailableBooth();

                const bookable = await tx.booths.findFirst({
                    where: { id: boothId, ...vendorBookableBooth(now) },
                    select: { id: true },
                });
                if (!bookable) throw unavailableBooth();

                if (booth.status === 'PAYMENT_HOLD') {
                    const previous = await lockApplication(tx, booth.held_by_application_id);
                    if (!previous || (await finishVendorHold(tx, previous, booth)).outcome !== 'EXPIRED') {
                        throw unavailableBooth();
                    }
                    now = new Date();
                    await recheckBooking(now);
                }

                const holdExpiresAt = reservationDeadline(now, event.booth_booking_end_at, event.start_at);
                if (holdExpiresAt <= now) throw new AppError(409, 'BOOKING_NOT_OPEN', 'Booth booking window has ended');

                const created = await tx.vendor_applications.create({
                    data: {
                        event_id: eventId,
                        vendor_profile_id: vendor.id,
                        booth_id: boothId,
                        status: 'PENDING_PAYMENT',
                        amount_snapshot: type.price,
                        reservation_expires_at: holdExpiresAt,
                        created_at: now,
                        updated_at: now,
                        application_message: body.applicationMessage ?? null,
                    },
                });

                const held = await tx.booths.updateMany({
                    where: { id: boothId, event_id: eventId, status: 'AVAILABLE', held_by_application_id: null },
                    data: {
                        status: 'PAYMENT_HOLD',
                        held_by_application_id: created.id,
                        hold_expires_at: holdExpiresAt,
                        updated_at: now,
                    },
                });
                if (held.count !== 1) throw unavailableBooth();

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

        return prisma.$transaction(
            tx => listApplications(tx, where, { page, pageSize, status }, now),
            { isolationLevel: 'RepeatableRead' },
        );
    }

    async function getApplicationById({ userId, role, applicationId }) {
        if (role !== 'VENDOR' && role !== 'ORGANIZER') {
            throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
        }
        const now = new Date();
        const isOrganizer = role === 'ORGANIZER';
        const owner = isOrganizer
            ? { event_relation: { organizer_profile_relation: { user_id: BigInt(userId) } } }
            : { vendor_profile_relation: { user_id: BigInt(userId) } };
        const app = await prisma.vendor_applications.findFirst({
            where: { id: BigInt(applicationId), ...owner },
            select: applicationSelect,
        });
        if (!app || app.booth_relation.event_id !== app.event_id) {
            throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
        }

        return { data: isOrganizer ? await formatOrganizerApplication(prisma, app, now) : formatApplicationDto(app, now) };
    }

    function reviewApplication({ userId, applicationId, idempotencyKey, body, action }) {
        const id = BigInt(applicationId);
        const reject = action === 'reject';
        async function ownedEvent(tx) {
            const initial = await tx.vendor_applications.findUnique({ where: { id }, select: { event_id: true } });
            if (!initial) throw applicationNotFound();
            return lockOwnedEvent(tx, initial.event_id, userId, applicationNotFound);
        }
        return runIdempotent({
            prisma, userId, method: 'POST', path: `/api/vendor-applications/${id}/${action}`,
            key: idempotencyKey, body, authorizeReplay: ownedEvent,
            execute: async tx => {
                if (reject) await hostedFinanceGuard?.(tx);
                const event = await ownedEvent(tx);
                const parent = await lockPaymentParent(tx, { vendor_application_id: id });
                if (!parent || parent.row.event_id !== event.id) throw applicationNotFound();
                const capture = await reviewCapture(tx, parent);
                const now = new Date();
                if (!reviewWindow(event, now)) {
                    throw new AppError(409, 'EVENT_NOT_REVIEWABLE', 'The event is closed for Organizer review');
                }
                if (!capture) throw new AppError(409, 'INVALID_STATE', 'Application cannot be safely reviewed');
                await tx.vendor_applications.update({
                    where: { id }, data: {
                        status: reject ? 'REJECTED' : 'CONFIRMED', reviewed_at: now,
                        reviewed_by_user_id: BigInt(userId), updated_at: now,
                        ...(reject ? { rejected_at: now, rejection_reason: body.rejectionReason } : { approved_at: now }),
                    },
                });
                const booth = await tx.booths.updateMany({ where: {
                    id: parent.row.booth_id, event_id: event.id, status: 'RESERVED_PENDING_REVIEW',
                    held_by_application_id: id, hold_expires_at: null,
                }, data: { status: reject ? 'REFUND_HOLD' : 'RESERVED', updated_at: now } });
                if (booth.count !== 1) throw new AppError(409, 'INVALID_STATE', 'Application booth has changed');
                const refund = reject ? await createEntitlementRefund(tx, parent, capture, 'ORGANIZER_REJECTION') : null;
                await writeNotification(tx, `application:${id}:review`, {
                    user_id: parent.payer, type: 'VENDOR_APPLICATION', related_event_id: event.id,
                    related_vendor_application_id: id, related_payment_id: capture.payment_id,
                    title: reject ? 'ใบสมัครไม่ได้รับอนุมัติ' : 'ใบสมัครได้รับอนุมัติ',
                    message: reject ? body.rejectionReason : 'ระบบยืนยันสิทธิ์การใช้บูธของคุณแล้ว',
                });
                const app = await tx.vendor_applications.findUniqueOrThrow({ where: { id }, select: applicationSelect });
                const application = await formatOrganizerApplication(tx, app, now);
                return reject
                    ? { status: 202, body: { data: { application, refund: formatRefundDto(refund) } } }
                    : { status: 200, body: { data: application } };
            },
        });
    }

    async function cancelApplication({ userId, applicationId, idempotencyKey }) {
        return runIdempotent({
            prisma,
            userId,
            method: 'POST',
            path: `/api/vendor-applications/${applicationId}/cancel`,
            key: idempotencyKey,
            body: {},
            authorizeReplay: tx => verifyApplicationOwner(tx, userId, applicationId),
            execute: async tx => {
                const state = await lockVendorParent(tx, BigInt(applicationId), BigInt(userId));
                if (!state) throw applicationNotFound();
                const { app, booth } = state;

                if (app.status === 'PAYMENT_EXPIRED') {
                    throw new AppError(409, 'RESERVATION_EXPIRED', 'Reservation has already expired');
                }
                if (app.status !== 'CANCELLED') {
                    const result = await finishVendorHold(tx, app, booth, { cancel: true });
                    if (result.outcome === 'DEADLINE_PASSED') {
                        throw new AppError(409, 'RESERVATION_EXPIRED', 'Reservation has already expired');
                    }
                    if (result.outcome !== 'CANCELLED') {
                        throw new AppError(409, 'INVALID_STATE', 'Application cannot be safely cancelled');
                    }
                }

                const result = await tx.vendor_applications.findUnique({ where: { id: app.id }, select: applicationSelect });
                return { status: 200, body: { data: formatApplicationDto(result) } };
            },
        });
    }

    return {
        listMyApplications,
        createApplication,
        listMyApplicationsContract,
        getApplicationById,
        cancelApplication,
        reviewApplication,
    };
}
