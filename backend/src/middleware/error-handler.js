//ทำให้ error ตอบเป็น JSON ตาม Contract พร้อม request ID เพื่อใช้ติดตามว่าปัญหาเกิดจากคำขอไหน
//ไฟล์นี้แยก error ที่เรากำหนดเองออกจากข้อผิดพลาดที่ไม่คาดคิด โดยไม่ส่ง stack trace หรือข้อมูลภายในกลับไปให้ผู้ใช้
import { AppError } from '../utils/app-error.js';

export function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    let appError = error;

    if (error.type === 'entity.parse.failed') {
        appError = new AppError(
            400,
            'INVALID_JSON',
            'Request body contains invalid JSON',
        );
    } else if (error.type === 'entity.too.large') {
        appError = new AppError(
            413,
            'PAYLOAD_TOO_LARGE',
            'Request body exceeds the size limit',
        );
    } else if (
        error.type === 'charset.unsupported'
        || error.type === 'encoding.unsupported'
    ) {
        appError = new AppError(
            415,
            'UNSUPPORTED_MEDIA_TYPE',
            'Unsupported request encoding',
        );
    }

    const isKnownError = appError instanceof AppError;
    const status = isKnownError ? appError.status : 500;

    if (status >= 500) {
        console.error({
            requestId: req.requestId,
            code: isKnownError ? appError.code : 'INTERNAL_SERVER_ERROR',
        });
    }
    // ให้ Frontend รออย่างน้อย 1 วินาที
    // ก่อนลองส่งคำขอเดิมอีกครั้ง
    if (
        appError.code === 'REQUEST_IN_PROGRESS'
    ) {
        res.setHeader('Retry-After', '1');
    }
    res.setHeader('Cache-Control', 'no-store');

    return res.status(status).json({
        timestamp: new Date().toISOString(),
        status,
        error: isKnownError ? appError.code : 'INTERNAL_SERVER_ERROR',
        message: isKnownError
            ? appError.message
            : 'An unexpected error occurred',
        path: req.originalUrl.split('?')[0],
        requestId: req.requestId,
        details: isKnownError ? appError.details : [],
    });
}