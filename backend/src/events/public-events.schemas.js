import { z } from 'zod';

// ตรวจสอบ ID ให้รองรับ PostgreSQL BigInt
const idSchema = z.string()
    .regex(/^[1-9][0-9]{0,18}$/)
    .refine(
        (value) =>
            /^[1-9][0-9]{0,18}$/.test(value) &&
            BigInt(value) <= 9223372036854775807n,
        { error: 'Invalid ID' },
    );

// Query จาก URL เข้ามาเป็น string จึงต้องแปลงเป็น number
const positiveIntegerQuery = z.string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().positive());

// รองรับ ISO 8601 ทั้ง UTC และ timezone offset
const dateTimeSchema = z.iso.datetime({
    offset: true,
});

// GET /api/events
export const listPublicEventsQuerySchema = z.strictObject({

    page: positiveIntegerQuery
        .optional()
        .default(1),

    pageSize: positiveIntegerQuery
        .pipe(z.number().max(100))
        .optional()
        .default(20),

    q: z.string()
        .trim()
        .max(100)
        .optional(),

    categoryId: idSchema.optional(),

    province: z.string()
        .trim()
        .min(1)
        .max(100)
        .optional(),

    status: z.enum([
        'VENDOR_OPEN',
        'PUBLISHED',
        'ONGOING',
        'COMPLETED',
        'CANCELLED',
    ]).optional(),

    startFrom: dateTimeSchema.optional(),

    startTo: dateTimeSchema.optional(),

    endFrom: dateTimeSchema.optional(),

    bookableForMe: z.enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional()
        .default(false),

}).refine(
    (query) => {
        if (!query.startFrom || !query.startTo) {
            return true;
        }

        return (
            Date.parse(query.startFrom) <=
            Date.parse(query.startTo)
        );
    },
    {
        error: 'startFrom must be before or equal to startTo',
        path: ['startFrom'],
    },
);

// GET /api/events/{eventId}
export const publicEventIdSchema = idSchema;