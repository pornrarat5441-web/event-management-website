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
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null));

export const updateMyVendorProfileSchema = z.strictObject({
    shopName: z.string().trim().min(1).max(200).optional(),
    shopDescription: optionalNullableText(5000),
    logoUrl: optionalNullableUrl,
    coverImageUrl: optionalNullableUrl,
    contactEmail: z.string()
        .trim()
        .max(255)
        .email()
        .transform((v) => v.toLowerCase())
        .nullable()
        .optional()
        .or(z.literal('').transform(() => null)),
    contactPhone: optionalNullableText(30),
    addressLine: optionalNullableText(5000),
    province: optionalNullableText(100),
    businessRegistrationNo: optionalNullableText(100),
    taxId: optionalNullableText(30),
    categoryIds: z.array(idSchema).min(1).max(20).optional(),
}).refine(
    (data) => Object.keys(data).length > 0,
    { message: 'At least one field must be provided' },
);
