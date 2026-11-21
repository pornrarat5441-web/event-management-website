//ระบบความปลอดภัยในการ Login ของ EventHub ที่เรากำลังพัฒนาอยู่ โดยทำหน้าที่ต่างกัน
//Origin Checker = ตรวจสอบว่า Request มาจากเว็บไซต์ที่เราอนุญาตหรือไม่   ช่วยป้องกันการโจมตีประเภท CSRF ซึ่งเป็นการหลอกให้เบราว์เซอร์ของผู้ใช้ส่งคำขอที่ไม่ต้องการไปยังระบบที่ผู้ใช้ Login อยู่

import { AppError } from '../utils/app-error.js';

export function requireOrigin(frontendUrl) {
    const allowedOrigin = new URL(frontendUrl).origin;

    return function requireOriginMiddleware(req, res, next) {
        const origin = req.get('Origin');

        if (origin !== allowedOrigin) {
            return next(
                new AppError(
                    403,
                    'INVALID_ORIGIN',
                    'Request origin is not allowed',
                ),
            );
        }

        next();
    };
}