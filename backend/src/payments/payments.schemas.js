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

export const refundParamsSchema = z.strictObject({ refundId: idSchema });
