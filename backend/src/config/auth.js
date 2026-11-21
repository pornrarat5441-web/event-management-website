// ไฟล์ตั้งค่า Auth กลาง เพื่อให้ Login และ Refresh ใช้ค่าเดียวกัน และตรวจว่าตั้ง secret ครบก่อนเปิดระบบ
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;     //900 วินาที
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;    //กำหนดอายุ session เป็น 7 วัน หน่วยมิลลิวินาที
export const REFRESH_COOKIE_NAME = 'eventhub_refresh';

export function loadAuthConfig(env = process.env) {      //อ่านและตรวจค่าจาก .env หากไม่ครบจะหยุดพร้อมแจ้งชื่อค่าที่ผิด
    const accessSecret = env.JWT_ACCESS_SECRET;
    const issuer = env.JWT_ISSUER?.trim();
    const audience = env.JWT_AUDIENCE?.trim();

    if (!accessSecret || !/^[a-f0-9]{64}$/i.test(accessSecret)) {
        throw new Error(
            'JWT_ACCESS_SECRET must be a 64-character hexadecimal string',
        );
    }

    if (!issuer) {
        throw new Error('JWT_ISSUER is required');
    }

    if (!audience) {
        throw new Error('JWT_AUDIENCE is required');
    }

    return Object.freeze({       //ตั้ง refresh cookie ให้ตรง Contract  
        accessSecret,
        issuer,
        audience,
        algorithm: 'HS256',      //อัลกอริทึมที่เราจะใช้ทั้งตอนเซ็นและตรวจ JWT
        accessTokenTtlSeconds: ACCESS_TOKEN_TTL_SECONDS,
        sessionTtlMs: SESSION_TTL_MS,
        refreshCookieName: REFRESH_COOKIE_NAME,
        cookieOptions: Object.freeze({              //ป้องกันการแก้ค่าตั้งต้นของ object โดยไม่ตั้งใจ
            httpOnly: true,
            secure: env.NODE_ENV === 'production',      //	ป้องกันเผลอใช้กล่องทดสอบตอนเปิดเว็บจริง
            sameSite: 'lax',
            path: '/api/auth',
        }),
    });
}

//เชื่อมไฟล์นี้ใน backend/src/server.js