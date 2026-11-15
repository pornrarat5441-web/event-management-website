//ตัวช่วยสำหรับ refresh token แบบ opaque ซึ่งเป็นข้อความสุ่มที่ไม่มีข้อมูลผู้ใช้ฝังอยู่
import { createHash, randomBytes } from 'node:crypto';    //	randomBytes สร้างค่าสุ่มสำหรับ refresh token

export function hashRefreshToken(token) {    
    return createHash('sha256')
        .update(token, 'utf8')
        .digest('hex');
}

export function createRefreshToken() {
    const token = randomBytes(32).toString('hex');

    return {
        token,                                  //token ค่าจริงที่จะส่งผ่าน HttpOnly cookie
        tokenHash: hashRefreshToken(token),    // tokenHash	== ค่า hash ที่จะเก็บใน refresh_tokens.token_hash
    };                                        //  ตอนรับ cookie กลับมา ให้ hash แล้วค้นหารายการในฐานข้อมูล
}