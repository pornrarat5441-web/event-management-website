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

export const createPaymentSchema = z.strictObject({
    vendorApplicationId: idSchema.optional(),
    ticketOrderId: idSchema.optional(),
}).refine(
    (data) => Boolean(data.vendorApplicationId) !== Boolean(data.ticketOrderId),
    {
        message: 'Provide exactly one of vendorApplicationId or ticketOrderId',
    },
);

export const paymentParamsSchema = z.strictObject({
    paymentId: idSchema,
});

export const paymentWebhookSchema = z.strictObject({
    paymentId: idSchema.optional(),
    paymentNo: z.string().trim().min(1).max(60).optional(),
    status: z.enum(['PAID', 'FAILED']),
    providerReference: z.string().trim().max(255).optional(),
    amount: z.number().nonnegative().optional(),
    currency: z.literal('THB').optional(),
}).refine(
    (data) => Boolean(data.paymentId) || Boolean(data.paymentNo),
    { message: 'Provide paymentId or paymentNo' },
);
