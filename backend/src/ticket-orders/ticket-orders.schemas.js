import { z } from 'zod';


// ตรวจสอบ ID ให้เป็นจำนวนเต็มบวก
// และอยู่ในช่วงที่ PostgreSQL BigInt รองรับ
const idSchema = z.string()
    .regex(/^[1-9][0-9]{0,18}$/)
    .refine(
        (value) => (
            /^[1-9][0-9]{0,18}$/.test(value) &&
            BigInt(value) <= 9223372036854775807n
        ),
        {
            error: 'Invalid ID',
        },
    );


// ตรวจสอบข้อมูลสำหรับสร้างคำสั่งซื้อตั๋ว
export const createTicketOrderSchema = z.strictObject({

    eventId: idSchema,

    ticketTypeId: idSchema,

});


// ตรวจสอบเลขคำสั่งซื้อใน URL
export const ticketOrderParamsSchema = z.strictObject({

    orderId: idSchema,

});


// ตรวจสอบ Idempotency-Key ที่ส่งมาทาง Header
// ใช้ UUID หนึ่งค่าต่อการทำรายการ
export const idempotencyKeySchema = z.uuid();


// ใช้สำหรับ Endpoint ที่ไม่ต้องรับข้อมูลเพิ่มเติม
export const emptyBodySchema = z.strictObject({});

// ตรวจสอบ Query สำหรับหน้าประวัติคำสั่งซื้อ
export const listMyTicketOrdersQuerySchema = z.strictObject({

    page: z.coerce.number()
        .int()
        .min(1)
        .max(1000000)
        .default(1),

    pageSize: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(20),

    eventId: idSchema.optional(),

    status: z.enum([
        'PENDING_PAYMENT',
        'CONFIRMED',
        'EXPIRED',
        'CANCELLED',
        'REFUNDED',
    ]).optional(),

});