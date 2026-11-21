//ตัวช่วยออกและตรวจ access JWT
//ตรวจเฉพาะตัว JWT ขั้น middleware จะตรวจเพิ่มว่าบัญชียัง ACTIVE และ session ยังไม่หมดอายุหรือถูกเพิกถอน จึงจะอนุญาตให้ใช้ API ได้
import jwt from 'jsonwebtoken';

function isValidDatabaseId(value) {
    return typeof value === 'string'
        && /^[1-9][0-9]{0,18}$/.test(value)
        && BigInt(value) <= 9223372036854775807n;
}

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
            || !isValidDatabaseId(payload.sub)
            || !isValidDatabaseId(payload.sid)
            || !Number.isInteger(payload.exp)
        ) {
            throw new jwt.JsonWebTokenError(
                'Invalid access token payload',
            );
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