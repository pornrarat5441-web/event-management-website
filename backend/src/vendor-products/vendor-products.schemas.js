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

const optionalNullableText = (max) => z.string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

const optionalNullableUrl = z.string()
    .trim()
    .max(2048)
    .url()
    .startsWith('https://', { message: 'Image URL must use HTTPS' })
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null));

const optionalNullablePrice = z.number()
    .nonnegative()
    .max(9_999_999_999.99)
    .refine(
        (n) => Number(n.toFixed(2)) === n,
        { message: 'Price must have at most 2 decimal places' },
    )
    .nullable()
    .optional();

export const createVendorProductSchema = z.strictObject({
    name: z.string().trim().min(1).max(200),
    description: optionalNullableText(5000),
    price: optionalNullablePrice,
    imageUrl: optionalNullableUrl,
    isActive: z.boolean().optional().default(true),
});

export const updateVendorProductSchema = z.strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    description: optionalNullableText(5000),
    price: optionalNullablePrice,
    imageUrl: optionalNullableUrl,
    isActive: z.boolean().optional(),
}).refine(
    (data) => Object.keys(data).length > 0,
    { message: 'At least one field must be provided' },
);

export const productParamsSchema = z.strictObject({
    productId: idSchema,
});

const productPagination = {
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
};

export const listPublicProductsQuerySchema = z.strictObject(productPagination);

export const listMyProductsQuerySchema = z.strictObject({
    ...productPagination,
    isActive: z.enum(['true', 'false']).optional(),
});
