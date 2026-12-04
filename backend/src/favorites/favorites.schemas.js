import { z } from 'zod';

import {
    listPublicEventsQuerySchema,
} from '../events/public-events.schemas.js';

// ตรวจสอบ Pagination ของรายการโปรด
export const listFavoritesQuerySchema = z.object({
    page: z.unknown().optional(),
    pageSize: z.unknown().optional(),
})
    .strict()
    .pipe(listPublicEventsQuerySchema)
    .transform(({ page, pageSize }) => ({
        page,
        pageSize,
    }));

// ตรวจสอบ Event ID ให้อยู่ในช่วงของ PostgreSQL BigInt
export const favoriteEventIdSchema = z.string()
    .refine(
        (value) =>
            /^[1-9][0-9]{0,18}$/.test(value) &&
            BigInt(value) <= 9223372036854775807n,
        {
            message: 'Invalid event ID',
        },
    );

// Body ต้องเป็น Object ว่าง
// ไม่อนุญาตให้ผู้ใช้ส่ง userId หรือ role มาเอง
export const saveFavoriteBodySchema = z.object({})
    .strict();