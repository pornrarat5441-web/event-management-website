import { z } from 'zod';

const idSchema = z.string()
    .regex(/^[1-9][0-9]{0,18}$/)
    .refine(
        (value) => (
            /^[1-9][0-9]{0,18}$/.test(value) &&
            BigInt(value) <= 9223372036854775807n
        ),
        { error: 'Invalid ID' },
    );

export const createVendorApplicationSchema = z.strictObject({
    eventId: idSchema,
    boothId: idSchema,
    applicationMessage: z.string()
        .trim()
        .max(5000)
        .nullable()
        .optional()
        .transform((v) => (v === '' ? null : v ?? null)),
});

export const applicationParamsSchema = z.strictObject({
    applicationId: idSchema,
});

export const listMyApplicationsQuerySchema = z.strictObject({
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    eventId: idSchema.optional(),
    status: z.enum([
        'PENDING_PAYMENT',
        'PAYMENT_EXPIRED',
        'PAID_PENDING_REVIEW',
        'CONFIRMED',
        'REJECTED',
        'CANCELLED',
    ]).optional(),
});

export const emptyBodySchema = z.strictObject({});

export const rejectionSchema = z.strictObject({ rejectionReason: z.string().trim().min(1).max(1000) });
