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
                                select: {
                                    name: true,
                                },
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
            payments:
                application.payments_vendor_application_id_back.map(
                    (payment) => ({
                        id: payment.id.toString(),
                        paymentNo: payment.payment_no,
                        amount: payment.amount.toString(),
                        method: payment.method,
                        status: payment.status,
                        providerReference: payment.provider_reference,
                        qrExpiresAt: payment.qr_expires_at?.toISOString() ?? null,
                        paidAt: payment.paid_at?.toISOString() ?? null,
                        createdAt: payment.created_at.toISOString(),
                        refunds: payment.refunds_payment_id_back.map(
                            (refund) => ({
                                id: refund.id.toString(),
                                refundNo: refund.refund_no,
                                amount: refund.amount.toString(),
                                reason: refund.reason,
                                status: refund.status,
                                requestedAt: refund.requested_at.toISOString(),
                                completedAt: refund.completed_at?.toISOString() ?? null,
                            }),
                        ),
                    }),
                ),
        }));
    }

    return { listMyApplications };
}