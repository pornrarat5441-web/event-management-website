//ตัวช่วยออกและตรวจ access JWT
//ตรวจเฉพาะตัว JWT ขั้น middleware จะตรวจเพิ่มว่าบัญชียัง ACTIVE และ session ยังไม่หมดอายุหรือถูกเพิกถอน จึงจะอนุญาตให้ใช้ API ได้
import jwt from 'jsonwebtoken';

export function createAccessTokenService(config) {
    function signAccessToken({ userId, sessionId }) {     //	ออก JWT ที่มี user ID และ session ID อายุ 15 นาที
        return jwt.sign(
            {
                sid: String(sessionId),
            },
            config.accessSecret,
            {
                algorithm: config.algorithm,
                subject: String(userId),
                issuer: config.issuer,
                audience: config.audience,
                expiresIn: config.accessTokenTtlSeconds,
            },
        );
    }

    function verifyAccessToken(token) {       //ตรวจลายเซ็น อัลกอริทึม issuer, audience วันหมดอายุ และรูปแบบข้อมูล
        const payload = jwt.verify(token, config.accessSecret, {
            algorithms: [config.algorithm],
            issuer: config.issuer,
            audience: config.audience,
        });      //ถ้า service ทำงานถูกต้อง verifyAccessToken() ต้อง throw error แล้วกระโดดเข้า catch

        if (
            typeof payload !== 'object'
            || payload === null
            || typeof payload.sub !== 'string'            //sub == user ID ซึ่ง subject ในคำสั่งสร้าง token จะกำหนดให้อัตโนมัติ
            || !/^[1-9][0-9]*$/.test(payload.sub)
            || typeof payload.sid !== 'string'             //sid == session ID สำหรับนำไปตรวจ session ในฐานข้อมูลต่อ
            || !/^[1-9][0-9]*$/.test(payload.sid)
            || !Number.isInteger(payload.exp)
        ) {
            throw new Error('Invalid access token payload');
        }

        return {
            userId: payload.sub,
            sessionId: payload.sid,
        };
    }

    return {
        signAccessToken,
        verifyAccessToken,
    };
}