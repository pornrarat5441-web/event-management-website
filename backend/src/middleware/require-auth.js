//middleware นี้ทำหน้าที่หยิบ token จาก header แล้วส่งให้ service ตรวจ ก่อนอนุญาตให้ไปยัง route:
import { AppError } from '../utils/app-error.js';

export function requireAuth(authService) {
    return async function authenticateRequest(req, res, next) {
        const authorization = req.get('Authorization');

        if (!authorization) {
            throw new AppError(
                401,
                'AUTH_REQUIRED',
                'Authentication is required',
            );
        }

        const match = /^Bearer ([^\s]+)$/i.exec(authorization);

        if (!match) {
            throw new AppError(
                401,
                'INVALID_TOKEN',
                'Invalid Authorization header',
            );
        }
//sessionId เก็บไว้ภายใน req.auth สำหรับใช้งานฝั่ง Backend
        req.auth = await authService.authenticateAccessToken(match[1]);
//req.auth คือข้อมูลผู้ใช้และ session ที่ผ่านการตรวจแล้ว เก็บไว้ใช้เฉพาะ request ครั้งนั้น ส่วน Express 5 จะส่ง error ที่เกิดใน async middleware ไปยัง error handler ให้อัตโนมัติ
        next();
    };
}