//ตัวส่งอีเมลที่ Register และ Resend OTP เรียกใช้ร่วมกัน
import nodemailer from 'nodemailer';

export function createMailer(env = process.env) {       //ตรวจค่า SMTP แล้วสร้างตัวส่งอีเมลไว้ใช้งาน
    const required = [
        'SMTP_HOST',
        'SMTP_PORT',
        'SMTP_USER',
        'SMTP_PASS',
        'MAIL_FROM',
    ];

    for (const key of required) {
        if (!env[key]?.trim()) {
            throw new Error(`${key} is required`);
        }
    }

    const port = Number(env.SMTP_PORT);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('SMTP_PORT must be a valid port number');
    }

    if (!['true', 'false'].includes(env.SMTP_SECURE)) {
        throw new Error('SMTP_SECURE must be true or false');
    }

    const isEthereal = env.SMTP_HOST === 'smtp.ethereal.email';

    if (env.NODE_ENV === 'production' && isEthereal) {
        throw new Error('Ethereal must not be used in production');
    }

    const resetPasswordUrl = new URL(env.PASSWORD_RESET_URL);

    if (
        !['http:', 'https:'].includes(resetPasswordUrl.protocol)
        || resetPasswordUrl.username
        || resetPasswordUrl.password
        || resetPasswordUrl.search
        || resetPasswordUrl.hash
    ) {
        throw new Error('PASSWORD_RESET_URL must be a clean HTTP(S) URL');
    }

    if (
        env.NODE_ENV === 'production'
        && resetPasswordUrl.protocol !== 'https:'
    ) {
        throw new Error('PASSWORD_RESET_URL must use HTTPS in production');
    }

    const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port,
        secure: env.SMTP_SECURE === 'true',
        requireTLS: true,                                   //	กำหนดให้การส่งผ่าน SMTP ใช้การเชื่อมต่อที่เข้ารหัส
        auth: {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        disableFileAccess: true,
        disableUrlAccess: true,
    });

    async function sendVerificationOtp({ email, otp }) {          //รับอีเมลและ OTP แล้วส่งข้อความยืนยัน
        const info = await transporter.sendMail({
            from: env.MAIL_FROM,
            to: email,
            subject: 'EventHub: รหัสยืนยันอีเมล',
            text: [
                'รหัสยืนยันอีเมลสำหรับ EventHub ของคุณคือ',
                '',
                otp,
                '',
                'รหัสนี้มีอายุ 5 นาที และใช้ได้เพียงครั้งเดียว',
                'หากคุณไม่ได้ขอรหัสนี้ สามารถละเว้นอีเมลนี้ได้',
            ].join('\n'),
        });

        if (info.rejected?.length > 0 || !info.accepted?.length) {
            throw new Error('SMTP did not accept the verification email');
        }

        return {
            messageId: info.messageId,
            previewUrl: isEthereal                                  //ลิงก์อ่านอีเมลเมื่อใช้ Ethereal สำหรับทดสอบ
                ? nodemailer.getTestMessageUrl(info)
                : null,
        };
    }

    async function sendPasswordReset({ email, token, expiresAt }) {
        const url = new URL(resetPasswordUrl.href);

        // เก็บ token ใน fragment เพื่อไม่ให้ติดไปกับ HTTP request
        // ตอนเปิดหน้า Frontend ภายหลังจะอ่านจาก location.hash
        url.hash = new URLSearchParams({ token }).toString();

        const info = await transporter.sendMail({
            from: env.MAIL_FROM,
            to: email,
            subject: 'EventHub: ตั้งรหัสผ่านใหม่',
            text: [
                'คุณได้ขอตั้งรหัสผ่านใหม่สำหรับ EventHub',
                '',
                'เปิดลิงก์นี้เพื่อตั้งรหัสผ่านใหม่:',
                url.href,
                '',
                `ลิงก์หมดอายุเวลา ${expiresAt.toISOString()} (UTC)`,
                'ลิงก์นี้ใช้ได้เพียงครั้งเดียว',
                'หากคุณไม่ได้เป็นผู้ขอ สามารถละเว้นอีเมลนี้ได้',
            ].join('\n'),
        });

        if (info.rejected?.length > 0 || !info.accepted?.length) {
            throw new Error('SMTP did not accept the password reset email');
        }

        return {
            messageId: info.messageId,
            previewUrl: isEthereal
                ? nodemailer.getTestMessageUrl(info)
                : null,
        };
    }

    return {
        verifyTransport: () => transporter.verify(),
        sendVerificationOtp,
        sendPasswordReset,   //  ลิงก์ถูกสร้างจากค่า config ที่เรากำหนดเอง ไม่รับ URL ปลายทางจากผู้ขอ reset
    };
}