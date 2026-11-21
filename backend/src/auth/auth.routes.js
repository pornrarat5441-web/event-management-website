// จำกัดการสมัคร 5 ครั้งต่อชั่วโมงต่อ IP
// ใช้ Zod ตรวจข้อมูลก่อนส่งเข้า service
// /api/auth/me ใช้ตรวจข้อมูลผู้ใช้ที่ Login แล้ว
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { registerVisitorSchema,registerVendorSchema, verifyEmailSchema, loginSchema, emptyBodySchema,resendVerificationOtpSchema,forgotPasswordSchema,resetPasswordSchema,} 
    from './auth.schemas.js';
import { validateBody } from '../middleware/validate-body.js';
import { AppError } from '../utils/app-error.js';
import { requireAuth } from '../middleware/require-auth.js';

import { createHash } from 'node:crypto';
import { requireOrigin } from '../middleware/require-origin.js';
import { setRefreshCookie, clearRefreshCookie, } from './auth.cookies.js';

export function createAuthRouter({ authService, authConfig, frontendUrl, }) {
    const router = Router();

    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    const registerLimiter = rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 5,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(
                new AppError(
                    429,
                    'RATE_LIMITED',
                    'Too many registration requests',
                ),
            );
        },
    });


    // เอาไว้ยิง post register สมาชิก
    router.post('/register/visitor',registerLimiter,validateBody(registerVisitorSchema),
        async (req, res) => {
            const user = await authService.registerVisitor(req.body);

            res.location('/api/auth/me');
            res.status(201).json({ data: user });
        },
    );

    router.post('/register/vendor',
        registerLimiter,
        validateBody(registerVendorSchema),
        async (req, res) => {
            const user = await authService.registerVendor(req.body);

            res.location('/api/auth/me');
            res.status(201).json({ data: user });
        },
    );

    //ตัวจำกัด 30 ครั้ง/15 นาที/IP เป็นข้อเสนอเพิ่มสำหรับ endpoint นี้ ส่วนข้อจำกัด กรอกผิด 5 ครั้งต่อ OTP บังคับแยกในฐานข้อมูลตาม Contract
    const verifyLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 30,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(
                new AppError(
                    429,
                    'RATE_LIMITED',
                    'Too many verification requests',
                ),
            );
        },
    });

    router.post('/verify-email',verifyLimiter, validateBody(verifyEmailSchema),
        async (req, res) => {
            const user = await authService.verifyEmail(req.body);
            res.status(200).json({ data: user });
        },
    );

    //เลือกส่งเฉพาะ result.data ใน JSON จึง ไม่ส่ง refresh token ซ้ำใน response body
    //ตัวจำกัดแยกเป็น 30 ครั้ง/IP และ 5 ครั้ง/email ต่อ 15 นาที โดยไม่นับคำขอสำเร็จ ตัวเก็บจำนวนเริ่มต้นอยู่ใน memory ของ process; ตอน deploy หลาย instance ต้องเปลี่ยนให้ใช้ที่เก็บร่วมกัน
    const loginLimitOptions = {
        windowMs: 15 * 60 * 1000,
        skipSuccessfulRequests: true,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(
                new AppError(
                    429,
                    'RATE_LIMITED',
                    'Too many failed login attempts',
                ),
            );
        },
    };

    const loginIpLimiter = rateLimit({ ...loginLimitOptions,
        limit: 30,
        requestPropertyName: 'loginIpRateLimit',
    });

    const loginEmailLimiter = rateLimit({...loginLimitOptions,
        limit: 5,
        requestPropertyName: 'loginEmailRateLimit',
        keyGenerator: (req) => createHash('sha256')
            .update(req.body.email)
            .digest('hex'),
    });

    router.post('/login',requireOrigin(frontendUrl),loginIpLimiter,validateBody(loginSchema),loginEmailLimiter,
        async (req, res) => {
            const result = await authService.login(req.body);

            setRefreshCookie(
                res,
                result.refreshToken,
                result.sessionExpiresAt,
                authConfig,
            );

            res.status(200).json({ data: result.data });
        },
    );

    router.get('/me',requireAuth(authService),
        (req, res) => {
            res.status(200).json({
                data: req.auth.user,
            });
        },
    );
    //ต้องใช้ขอ access token ใหม่ได้ แม้ access token เดิมหมดอายุแล้ว โดยใช้ refresh cookie ตรวจสิทธิ์แทน
    router.post('/refresh',requireOrigin(frontendUrl),validateBody(emptyBodySchema),
        async (req, res) => {
            try {
                const token = req.cookies?.[authConfig.refreshCookieName];

                const result = await authService.refresh(token);

                setRefreshCookie(
                    res,
                    result.refreshToken,
                    result.sessionExpiresAt,
                    authConfig,
                );

                res.status(200).json({ data: result.data });
            } catch (error) {
                if (
                    error instanceof AppError
                    && (
                        error.status === 401
                        || error.code === 'ACCOUNT_NOT_ACTIVE'
                    )
                ) {
                    clearRefreshCookie(res, authConfig);
                }

                throw error;
            }
        },
    );

    // ใช้ refresh cookie ระบุ session จึงไม่ต้องใช้ access token
    router.post('/logout',requireOrigin(frontendUrl),validateBody(emptyBodySchema),
        async (req, res) => {
            const token = req.cookies?.[authConfig.refreshCookieName];
            //เพิกถอน session ในฐานข้อมูลให้สำเร็จ
            await authService.logout(token);
            //ล้าง cookie
            clearRefreshCookie(res, authConfig);
            //ตอบ 204 โดยไม่มี Body
            res.status(204).end();
        },
    );

    // จำกัดคำขอโดยรวมต่อ IP , ส่วน cooldown และจำนวน OTP ต่อบัญชีตรวจในฐานข้อมูล
    //เมื่ออยู่ในช่วงรอ 60 วินาทีหรือครบ 5 ชุด ระบบจะตอบข้อความกลางเหมือนเดิม แต่ไม่ส่งอีเมลเพิ่ม
    const resendOtpLimiter = rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 30,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(
                new AppError(
                    429,
                    'RATE_LIMITED',
                    'Too many verification email requests',
                ),
            );
        },
    });

    //รอบนี้ยังส่งอีเมลโดยตรงเหมือนตอนสมัคร หาก SMTP ล้มเหลวจะบันทึก error และผู้ใช้ขอใหม่ได้หลังพ้นช่วงรอ ยังไม่มีคิวส่งซ้ำอัตโนมัติ และ 200 ไม่ได้ยืนยันว่าอีเมลถึงกล่องจดหมายแล้ว
    router.post('/resend-verification-otp',requireOrigin(frontendUrl),resendOtpLimiter,validateBody(resendVerificationOtpSchema),
        async (req, res) => {
            const result = await authService.resendVerificationOtp(
                req.body,
            );

            res.status(200).json({ data: result });
        },
    );

    const forgotPasswordLimiter = rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 30,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(new AppError(
                429,
                'RATE_LIMITED',
                'Too many password reset requests',
            ));
        },
    });

    const resetPasswordLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 30,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res, next) => {
            next(new AppError(
                429,
                'RATE_LIMITED',
                'Too many password reset attempts',
            ));
        },
    });

    router.post('/forgot-password',requireOrigin(frontendUrl),forgotPasswordLimiter,validateBody(forgotPasswordSchema),
        async (req, res) => {
            const result = await authService.forgotPassword(req.body);
            res.status(200).json({ data: result });
        },
    );

    //Reset ไม่ต้องใช้ requireAuth() เพราะผู้ที่ลืมรหัสผ่านอาจยังไม่ได้ Login ส่วน cookie เดิมของบัญชีที่ reset แม้ยังอยู่ ก็ใช้ต่อไม่ได้เพราะ session ถูกเพิกถอนแล้ว
    router.post('/reset-password',requireOrigin(frontendUrl),resetPasswordLimiter,validateBody(resetPasswordSchema),
        async (req, res) => {
            const result = await authService.resetPassword(req.body);
            res.status(200).json({ data: result });
        },
    );

    return router;
}