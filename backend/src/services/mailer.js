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

    return {
        sendVerificationOtp,
    };
}