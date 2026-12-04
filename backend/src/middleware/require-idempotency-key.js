import { z } from 'zod';
//ทำหน้าที่ตรวจ Header ก่อนส่งคำขอไปยัง Service
import { AppError } from '../utils/app-error.js';

const keySchema = z.uuid();


// ตรวจสอบ Idempotency-Key ที่ Frontend ส่งมา
export function requireIdempotencyKey(req, res, next) {

    const parsed = keySchema.safeParse(
        req.get('Idempotency-Key'),
    );

    if (!parsed.success) {

        throw new AppError(
            422,
            'VALIDATION_ERROR',
            'A valid Idempotency-Key is required',

            [
                {
                    field: 'Idempotency-Key',
                    message: 'Expected a valid UUID',
                },
            ],
        );
    }

    req.idempotencyKey =
        parsed.data.toLowerCase();

    next();
}