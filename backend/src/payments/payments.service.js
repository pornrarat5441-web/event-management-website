import { randomBytes } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { runIdempotent } from '../services/idempotency.service.js';
import { issueTicket } from '../ticket-orders/ticket-issuance.service.js';

function generatePaymentNo(now) {
    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(now.getUTCDate()).padStart(2, '0');
    const suffix = randomBytes(4).toString('hex').toUpperCase();
    return `PAY-${yyyy}${mm}${dd}-${suffix}`;
}

function buildPromptPayPayload(paymentNo, amount) {
    return `PROMPTPAY|EVENTHUB|${paymentNo}|THB|${Number(amount).toFixed(2)}`;
}

function formatRefundDto(refund) {
    return {
        id: String(refund.id),
        paymentId: String(refund.payment_id),
        refundNo: refund.refund_no,
        amount: Number(refund.amount),
        reason: refund.reason,
        status: refund.status,
        requestedAt: refund.requested_at.toISOString(),
        processingAt: refund.processing_at?.toISOString() ?? null,
        completedAt: refund.completed_at?.toISOString() ?? null,
        failedAt: refund.failed_at?.toISOString() ?? null,
    };
}

export function formatPaymentDto(payment, now = new Date(), { hideQr = false } = {}) {
    const isExpired =
        payment.status === 'PENDING' &&
        payment.qr_expires_at &&
        payment.qr_expires_at <= now;

    const effectiveStatus = isExpired ? 'EXPIRED' : payment.status;
    const qrPayload =
        hideQr || effectiveStatus !== 'PENDING'
            ? null
            : (payment.qr_payload ?? null);

    return {
        id: String(payment.id),
        paymentNo: payment.payment_no,
        vendorApplicationId: payment.vendor_application_id != null
            ? String(payment.vendor_application_id)
            : null,
        ticketOrderId: payment.ticket_order_id != null
            ? String(payment.ticket_order_id)
            : null,
        amount: Number(payment.amount),
        currency: 'THB',
        method: payment.method,
        status: effectiveStatus,
        qrPayload,
        qrExpiresAt: payment.qr_expires_at?.toISOString() ?? null,
        paidAt: payment.paid_at?.toISOString() ?? null,
        failedAt: payment.failed_at?.toISOString() ?? null,
        createdAt: payment.created_at.toISOString(),
        updatedAt: payment.updated_at.toISOString(),
        refunds: (payment.refunds_payment_id_back ?? []).map(formatRefundDto),
    };
}

const paymentSelect = {
    id: true,
    payment_no: true,
    vendor_application_id: true,
    ticket_order_id: true,
    payer_user_id: true,
    amount: true,
    method: true,
    status: true,
    qr_payload: true,
    qr_expires_at: true,
    paid_at: true,
    failed_at: true,
    created_at: true,
    updated_at: true,
    refunds_payment_id_back: {
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        select: {
            id: true,
            payment_id: true,
            refund_no: true,
            amount: true,
            reason: true,
            status: true,
            requested_at: true,
            processing_at: true,
            completed_at: true,
            failed_at: true,
        },
    },
};

export function createPaymentsService({ prisma }) {
    async function createPayment({ userId, role, body, idempotencyKey }) {
        return runIdempotent({
            prisma,
            userId,
            method: 'POST',
            path: '/api/payments',
            key: idempotencyKey,
            body,
            execute: async (tx) => {
                const now = new Date();
                const callerId = BigInt(userId);

                if (body.vendorApplicationId) {
                    if (role !== 'VENDOR') {
                        throw new AppError(403, 'FORBIDDEN', 'Only vendors can pay for booth applications');
                    }

                    const appId = BigInt(body.vendorApplicationId);
                    const [locked] = await tx.$queryRaw`
                        SELECT id
                        FROM vendor_applications
                        WHERE id = ${appId}
                        FOR UPDATE
                    `;

                    if (!locked) {
                        throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
                    }

                    const app = await tx.vendor_applications.findUnique({
                        where: { id: appId },
                        select: {
                            id: true,
                            status: true,
                            paid_at: true,
                            vendor_profile_relation: { select: { user_id: true } },
                            booth_relation: {
                                select: {
                                    booth_type_relation: { select: { price: true } },
                                },
                            },
                            booths_held_by_application_id_back: {
                                select: { hold_expires_at: true },
                            },
                        },
                    });

                    if (app.vendor_profile_relation.user_id !== callerId) {
                        throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application not found');
                    }

                    const existingPaid = await tx.payments.findFirst({
                        where: { vendor_application_id: appId, status: 'PAID' },
                        select: { id: true },
                    });

                    if (
                        existingPaid ||
                        app.paid_at ||
                        app.status === 'PAID_PENDING_REVIEW' ||
                        app.status === 'CONFIRMED'
                    ) {
                        throw new AppError(409, 'PAYMENT_ALREADY_PAID', 'Payment already completed');
                    }

                    if (app.status !== 'PENDING_PAYMENT') {
                        throw new AppError(409, 'INVALID_STATE', 'Application is not awaiting payment');
                    }

                    const deadline = app.booths_held_by_application_id_back?.hold_expires_at ?? null;
                    if (!deadline || deadline <= now) {
                        throw new AppError(409, 'RESERVATION_EXPIRED', 'Booth reservation has expired');
                    }

                    const amount = Number(app.booth_relation.booth_type_relation.price);
                    if (amount <= 0) {
                        throw new AppError(409, 'PAYMENT_NOT_REQUIRED', 'No payment required');
                    }

                    // Reuse active PENDING payment if QR is still valid
                    const existingPending = await tx.payments.findFirst({
                        where: {
                            vendor_application_id: appId,
                            status: 'PENDING',
                            qr_expires_at: { gt: now },
                        },
                        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
                        select: paymentSelect,
                    });

                    if (existingPending) {
                        return {
                            status: 200,
                            body: { data: formatPaymentDto(existingPending, now) },
                        };
                    }

                    const paymentNo = generatePaymentNo(now);
                    const qrPayload = buildPromptPayPayload(paymentNo, amount);

                    const created = await tx.payments.create({
                        data: {
                            payment_no: paymentNo,
                            vendor_application_id: appId,
                            payer_user_id: callerId,
                            amount,
                            method: 'PROMPTPAY_QR',
                            status: 'PENDING',
                            qr_payload: qrPayload,
                            qr_expires_at: deadline,
                        },
                        select: paymentSelect,
                    });

                    return {
                        status: 201,
                        location: `/api/payments/${created.id}`,
                        body: { data: formatPaymentDto(created, now) },
                    };
                }

                // Ticket order payment
                if (role !== 'VISITOR') {
                    throw new AppError(403, 'FORBIDDEN', 'Only visitors can pay for ticket orders');
                }

                const orderId = BigInt(body.ticketOrderId);
                const [lockedOrder] = await tx.$queryRaw`
                    SELECT id
                    FROM ticket_orders
                    WHERE id = ${orderId}
                    FOR UPDATE
                `;

                if (!lockedOrder) {
                    throw new AppError(404, 'ORDER_NOT_FOUND', 'Ticket order not found');
                }

                const order = await tx.ticket_orders.findUnique({
                    where: { id: orderId },
                    select: {
                        id: true,
                        user_id: true,
                        status: true,
                        total_amount: true,
                        payment_due_at: true,
                        paid_at: true,
                    },
                });

                if (order.user_id !== callerId) {
                    throw new AppError(404, 'ORDER_NOT_FOUND', 'Ticket order not found');
                }

                const amount = Number(order.total_amount);
                if (amount <= 0) {
                    throw new AppError(409, 'PAYMENT_NOT_REQUIRED', 'Free ticket does not require payment');
                }

                const existingPaid = await tx.payments.findFirst({
                    where: { ticket_order_id: orderId, status: 'PAID' },
                    select: { id: true },
                });

                if (existingPaid || order.paid_at || order.status === 'CONFIRMED') {
                    throw new AppError(409, 'PAYMENT_ALREADY_PAID', 'Order already paid');
                }

                if (order.status !== 'PENDING_PAYMENT') {
                    throw new AppError(409, 'INVALID_STATE', 'Order is not awaiting payment');
                }

                if (!order.payment_due_at || order.payment_due_at <= now) {
                    throw new AppError(409, 'RESERVATION_EXPIRED', 'Ticket order reservation has expired');
                }

                const existingPending = await tx.payments.findFirst({
                    where: {
                        ticket_order_id: orderId,
                        status: 'PENDING',
                        qr_expires_at: { gt: now },
                    },
                    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
                    select: paymentSelect,
                });

                if (existingPending) {
                    return {
                        status: 200,
                        body: { data: formatPaymentDto(existingPending, now) },
                    };
                }

                const paymentNo = generatePaymentNo(now);
                const qrPayload = buildPromptPayPayload(paymentNo, amount);

                const created = await tx.payments.create({
                    data: {
                        payment_no: paymentNo,
                        ticket_order_id: orderId,
                        payer_user_id: callerId,
                        amount,
                        method: 'PROMPTPAY_QR',
                        status: 'PENDING',
                        qr_payload: qrPayload,
                        qr_expires_at: order.payment_due_at,
                    },
                    select: paymentSelect,
                });

                return {
                    status: 201,
                    location: `/api/payments/${created.id}`,
                    body: { data: formatPaymentDto(created, now) },
                };
            },
        });
    }

    async function getPaymentById({ userId, role, paymentId }) {
        const now = new Date();
        const payment = await prisma.payments.findUnique({
            where: { id: BigInt(paymentId) },
            select: {
                ...paymentSelect,
                vendor_application_relation: {
                    select: {
                        event_relation: {
                            select: {
                                organizer_profile_relation: { select: { user_id: true } },
                            },
                        },
                    },
                },
                ticket_order_relation: {
                    select: {
                        event_relation: {
                            select: {
                                organizer_profile_relation: { select: { user_id: true } },
                            },
                        },
                    },
                },
            },
        });

        if (!payment) {
            throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
        }

        const callerId = BigInt(userId);
        const isPayer = payment.payer_user_id === callerId;
        const organizerUserId =
            payment.vendor_application_relation?.event_relation?.organizer_profile_relation?.user_id ??
            payment.ticket_order_relation?.event_relation?.organizer_profile_relation?.user_id ??
            null;
        const isOrganizer = role === 'ORGANIZER' && organizerUserId === callerId;

        if (!isPayer && !isOrganizer) {
            throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
        }

        return {
            data: formatPaymentDto(payment, now, { hideQr: !isPayer }),
        };
    }

    async function handleWebhook(payload) {
        const now = new Date();

        return prisma.$transaction(async (tx) => {
            const where = payload.paymentId
                ? { id: BigInt(payload.paymentId) }
                : { payment_no: payload.paymentNo };

            const found = await tx.payments.findFirst({
                where,
                select: { id: true },
            });

            if (!found) {
                throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
            }

            await tx.$queryRaw`
                SELECT id FROM payments WHERE id = ${found.id} FOR UPDATE
            `;

            const payment = await tx.payments.findUnique({
                where: { id: found.id },
                select: {
                    ...paymentSelect,
                    vendor_application_relation: {
                        select: {
                            id: true,
                            event_id: true,
                            booth_id: true,
                            status: true,
                            booths_held_by_application_id_back: {
                                select: { id: true, hold_expires_at: true },
                            },
                        },
                    },
                    ticket_order_relation: {
                        select: {
                            id: true,
                            event_id: true,
                            user_id: true,
                            status: true,
                            payment_due_at: true,
                        },
                    },
                },
            });

            if (
                payload.amount !== undefined &&
                Math.abs(Number(payment.amount) - payload.amount) > 0.01
            ) {
                throw new AppError(422, 'VALIDATION_ERROR', 'Payment amount mismatch');
            }

            // Idempotent: already PAID
            if (payment.status === 'PAID') {
                return { data: formatPaymentDto(payment, now, { hideQr: true }) };
            }

            if (payload.status === 'FAILED') {
                if (payment.status !== 'PENDING') {
                    return { data: formatPaymentDto(payment, now, { hideQr: true }) };
                }

                const updated = await tx.payments.update({
                    where: { id: payment.id },
                    data: {
                        status: 'FAILED',
                        failed_at: now,
                        qr_payload: null,
                        provider_reference: payload.providerReference ?? payment.provider_reference,
                        updated_at: now,
                    },
                    select: paymentSelect,
                });

                return { data: formatPaymentDto(updated, now, { hideQr: true }) };
            }

            // Confirm PAID
            const updatedPayment = await tx.payments.update({
                where: { id: payment.id },
                data: {
                    status: 'PAID',
                    paid_at: now,
                    qr_payload: null,
                    provider_reference: payload.providerReference ?? payment.provider_reference,
                    updated_at: now,
                },
                select: paymentSelect,
            });

            if (payment.vendor_application_relation) {
                const app = payment.vendor_application_relation;
                const holdValid =
                    app.status === 'PENDING_PAYMENT' &&
                    app.booths_held_by_application_id_back &&
                    app.booths_held_by_application_id_back.hold_expires_at &&
                    app.booths_held_by_application_id_back.hold_expires_at > now;

                if (holdValid) {
                    await tx.vendor_applications.update({
                        where: { id: app.id },
                        data: {
                            status: 'PAID_PENDING_REVIEW',
                            paid_at: now,
                            updated_at: now,
                        },
                    });

                    await tx.booths.update({
                        where: { id: app.booth_id },
                        data: {
                            status: 'RESERVED_PENDING_REVIEW',
                            held_by_application_id: null,
                            hold_expires_at: null,
                            updated_at: now,
                        },
                    });

                    await tx.notifications.create({
                        data: {
                            user_id: payment.payer_user_id,
                            type: 'PAYMENT',
                            title: 'ชำระเงินค่าบูธสำเร็จ',
                            message: `ชำระเงินรายการ ${payment.payment_no} สำเร็จแล้ว ใบสมัครอยู่ระหว่างรอผู้จัดงานตรวจสอบ`,
                            related_event_id: app.event_id,
                            related_vendor_application_id: app.id,
                            related_payment_id: payment.id,
                        },
                    });
                }
            } else if (payment.ticket_order_relation) {
                const order = payment.ticket_order_relation;
                if (
                    order.status === 'PENDING_PAYMENT' &&
                    order.payment_due_at &&
                    order.payment_due_at > now
                ) {
                    await tx.ticket_orders.update({
                        where: { id: order.id },
                        data: {
                            status: 'CONFIRMED',
                            paid_at: now,
                            confirmed_at: now,
                            updated_at: now,
                        },
                    });

                    await issueTicket(tx, order.id, now);
                }
            }

            return { data: formatPaymentDto(updatedPayment, now, { hideQr: true }) };
        });
    }

    return {
        createPayment,
        getPaymentById,
        handleWebhook,
    };
}
