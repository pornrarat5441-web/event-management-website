// ตอนผูกกับ Auth routes จะตรวจตามลำดับนี้:
// - ส่งชนิดข้อมูลผิด → 415 UNSUPPORTED_MEDIA_TYPE
// - ส่ง JSON ถูกชนิด แต่ข้อมูลไม่ผ่าน schema → 422 VALIDATION_ERROR
// - ข้อมูลผ่าน → ส่งต่อไปทำงานใน service
import { AppError } from '../utils/app-error.js';

export function validateBody(schema) {
    return function validateBodyMiddleware(req, res, next) {
        if (!req.is('application/json')) {
            return next(
                new AppError(
                    415,
                    'UNSUPPORTED_MEDIA_TYPE',
                    'Content-Type must be application/json',
                ),
            );
        }

        const result = schema.safeParse(req.body);

        if (!result.success) {
            const details = result.error.issues.map((issue) => ({
                field: issue.path.join('.') || 'body',
                code: issue.code,
                message: issue.message,
            }));

            return next(
                new AppError(
                    422,
                    'VALIDATION_ERROR',
                    'Request validation failed',
                    details,
                ),
            );
        }

        req.body = result.data;
        next();
    };
}