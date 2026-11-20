//requireAuth ตรวจตัวตนแล้วเก็บผู้ใช้ไว้ใน req.auth.user 
//เพิ่ม requireRole เพื่อตรวจว่าบทบาทของผู้ใช้นั้นได้รับอนุญาตหรือไม่ โดยใช้ข้อมูลที่ service ตรวจแล้ว
import { AppError } from '../utils/app-error.js';

const validRoles = new Set(['VISITOR', 'VENDOR', 'ORGANIZER']);

export function requireRole(...allowedRoles) {
    // ตรวจการตั้งค่า route ตั้งแต่เริ่มระบบ
    if (
        allowedRoles.length === 0
        || allowedRoles.some((role) => !validRoles.has(role))
    ) {
        throw new TypeError('requireRole requires valid roles');
    }

    const permittedRoles = new Set(allowedRoles);

    return function authorizeRequest(req, res, next) {
        // ต้องผ่าน requireAuth ก่อน
        if (!req.auth?.user) {
            throw new AppError(
                401,
                'AUTH_REQUIRED',     //ยังไม่ผ่านการตรวจตัวตน
                'Authentication is required',
            );
        }

        if (!permittedRoles.has(req.auth.user.role)) {
            throw new AppError(
                403,
                'FORBIDDEN',     //ผ่านการตรวจตัวตน แต่บทบาทไม่อนุญาต
                'You do not have permission to access this resource',
            );
        }

        next();    //ผ่านการตรวจตัวตนและบทบาทตรง
    };
}