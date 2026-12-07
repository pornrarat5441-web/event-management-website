//เป็นการส่งอีเมลหลังบันทึกโดยตรง ยังไม่ใช่คิวถาวรตาม Contract
// หากส่งไม่สำเร็จ บัญชียังคงอยู่และตอบ 201 เพราะสร้างบัญชีสำเร็จแล้ว เราจะเติม Resend และระบบ retry/คิวก่อนถือว่า Auth พร้อม deploy
import { hashPassword, verifyPassword } from './password.js';
import { createRefreshToken, hashRefreshToken, } from './refresh-token.js';
import {
    createEmailOtp,
    verifyEmailOtp,
    EMAIL_OTP_TTL_MS,
    EMAIL_OTP_MAX_ATTEMPTS,
    EMAIL_OTP_PURPOSE,
} from './email-otp.js';
import { AppError } from '../utils/app-error.js';
import jwt from 'jsonwebtoken';

import { createHash, randomBytes } from 'node:crypto';
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
function hashPasswordResetToken(token) {
    return createHash('sha256')
        .update(token, 'utf8')
        .digest('hex');
}

export function createAuthService({ prisma, mailer, authConfig, accessTokenService, dummyPasswordHash, }) {

    async function reserveDelivery(tx, email) {
        return !mailer.reserveDelivery || mailer.reserveDelivery(tx, email);
    }

    async function registerVisitor(input) {
        const existingUser = await prisma.users.findUnique({
            where: { email: input.email },
            select: { id: true },
        });

        if (existingUser) {                 //ตรวจล่วงหน้า และจับ unique constraint อีกครั้ง เผื่อคำขอสมัครอีเมลเดียวกันเข้ามาพร้อมกัน
            throw new AppError(
                409,
                'EMAIL_ALREADY_EXISTS',
                'Email is already registered',
            );
        }

        const [passwordHash, { otp, otpHash }] = await Promise.all([
            hashPassword(input.password),
            createEmailOtp(),
        ]);

        const { user, deliver } = await prisma.$transaction(async (tx) => {        //สร้าง user และ OTP ให้สำเร็จด้วยกัน หากสร้าง OTP ไม่สำเร็จจะย้อนการสร้าง user ในรายการนั้นด้วย
            let createdUser;

            try {
                createdUser = await tx.users.create({
                    data: {
                        email: input.email,
                        password_hash: passwordHash,
                        first_name: input.firstName,
                        last_name: input.lastName,
                        phone: input.phone,
                        role: 'VISITOR',
                        account_status: 'PENDING_EMAIL',
                    },
                    select: {
                        id: true,
                        email: true,
                        role: true,
                        account_status: true,
                    },
                });
            } catch (error) {
                if (error.code === 'P2002') {
                    throw new AppError(
                        409,
                        'EMAIL_ALREADY_EXISTS',
                        'Email is already registered',
                    );
                }

                throw error;
            }

            const deliver = await reserveDelivery(tx, createdUser.email);
            if (deliver) await tx.email_otps.create({
                data: {
                    user_id: createdUser.id,
                    email: createdUser.email,
                    otp_hash: otpHash,
                    purpose: EMAIL_OTP_PURPOSE,
                    expires_at: new Date(Date.now() + EMAIL_OTP_TTL_MS),
                },
            });

            return { user: createdUser, deliver };
        }, { isolationLevel: 'ReadCommitted' });

        try {
            const emailResult = deliver ? await mailer.sendVerificationOtp({
                email: user.email,
                otp,
            }) : null;

            if (
                process.env.NODE_ENV !== 'production'
                && emailResult?.previewUrl
            ) {
                console.info(
                    'Verification email preview:',
                    emailResult.previewUrl,
                );
            }
        } catch {
            console.error({
                event: 'VERIFICATION_EMAIL_SEND_FAILED',
                userId: user.id.toString(),
            });
        }

        return {
            userId: user.id.toString(),
            email: user.email,
            role: user.role,
            accountStatus: user.account_status,
        };
    }

    async function registerVendor(input) {
        const existingUser = await prisma.users.findUnique({
            where: { email: input.email },
            select: { id: true },
        });

        if (existingUser) {
            throw new AppError(
                409,
                'EMAIL_ALREADY_EXISTS',
                'Email is already registered',
            );
        }

        const [passwordHash, { otp, otpHash }] = await Promise.all([
            hashPassword(input.password),
            createEmailOtp(),
        ]);

        // Zod ตรวจรูปแบบและจำนวน ID ก่อนเข้า service แล้ว
        const categoryIds = input.categoryIds
            .map((id) => BigInt(id))
            .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

        const { user, deliver } = await prisma.$transaction(async (tx) => {
            // ตรวจและล็อกหมวดหมู่ตามลำดับ ID
            // ป้องกันการปิดใช้งานหรือลบระหว่างสมัคร
            for (const categoryId of categoryIds) {
                const categories = await tx.$queryRaw`
                    SELECT id, is_active
                    FROM vendor_categories
                    WHERE id = ${categoryId}
                    AND parent_id IS NULL
                    AND is_active = true
                    FOR SHARE
                `;     //รับเฉพาะ หมวดหลักที่มีอยู่จริงและเปิดใช้งาน พร้อมล็อกแถวระหว่าง transaction เพื่อไม่ให้สถานะหมวดเปลี่ยนกลางการสมัคร

                if (
                    categories.length !== 1
                    || categories[0].is_active !== true
                ) {
                    const error = new AppError(
                        422,
                        'VALIDATION_ERROR',
                        'One or more vendor categories are unavailable',
                    );

                    error.details = [
                        {
                            field: 'categoryIds',
                            message: 'Categories must exist and be active',
                        },
                    ];

                    throw error;
                }
            }

            let createdUser;

            try {
                createdUser = await tx.users.create({
                    data: {
                        email: input.email,
                        password_hash: passwordHash,
                        first_name: input.firstName,
                        last_name: input.lastName,
                        phone: input.phone,
                        role: 'VENDOR',
                        account_status: 'PENDING_EMAIL',
                    },
                    select: {
                        id: true,
                        email: true,
                        role: true,
                        account_status: true,
                    },
                });
            } catch (error) {
                // จับเฉพาะขั้นสร้าง users
                // ไม่เหมารวม unique error ของตารางอื่น
                if (error.code === 'P2002') {
                    throw new AppError(
                        409,
                        'EMAIL_ALREADY_EXISTS',
                        'Email is already registered',
                    );
                }

                throw error;
            }

            const vendorProfile = await tx.vendor_profiles.create({
                data: {
                    user_id: createdUser.id,
                    shop_name: input.shopName,
                },
                select: { id: true },
            });

            await tx.vendor_profile_categories.createMany({
                data: categoryIds.map((categoryId) => ({
                    vendor_profile_id: vendorProfile.id,
                    vendor_category_id: categoryId,
                })),
            });

            const deliver = await reserveDelivery(tx, createdUser.email);
            if (deliver) await tx.email_otps.create({
                data: {
                    user_id: createdUser.id,
                    email: createdUser.email,
                    otp_hash: otpHash,
                    purpose: EMAIL_OTP_PURPOSE,
                    expires_at: new Date(
                        Date.now() + EMAIL_OTP_TTL_MS,
                    ),
                },
            });

            return { user: createdUser, deliver };
        }, {
            isolationLevel: 'ReadCommitted',
        });

        // ส่งหลัง commit และไม่สร้างบัญชีซ้ำเมื่อส่งอีเมลล้มเหลว
        // ส่งหลัง commit และไม่สร้างบัญชีซ้ำเมื่อส่งอีเมลล้มเหลว
        try {
            const emailResult = deliver ? await mailer.sendVerificationOtp({
                email: user.email,
                otp,
            }) : null;

            if (
                process.env.NODE_ENV !== 'production'
                && emailResult?.previewUrl
            ) {
                console.info(
                    'Verification email preview:',
                    emailResult.previewUrl,
                );
            }
        } catch (error) {
            console.error({
                event: 'VERIFICATION_EMAIL_SEND_FAILED',
                userId: user.id.toString(),
                errorCode: error.code,
                ...(process.env.NODE_ENV !== 'production'
                    ? { errorMessage: error.message }
                    : {}),
            });
        }

        return {
            userId: user.id.toString(),
            email: user.email,
            role: user.role,
            accountStatus: user.account_status,
        };
    }

    async function verifyEmail({ email, otp }) {
        const outcome = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`
                SELECT id
                FROM users
                WHERE email = ${email}
                FOR UPDATE                                 --ล็อกแถวผู้ใช้ระหว่าง transaction เพื่อให้คำขอยืนยันของบัญชีเดียวกันทำทีละรายการ
            `;

            const user = await tx.users.findUnique({
                where: { email },
            });

            if (!user) {
                throw new AppError(422, 'OTP_INVALID', 'Invalid OTP');
            }

            if (
                user.account_status === 'SUSPENDED'
                || user.account_status === 'DISABLED'
            ) {
                throw new AppError(
                    403,
                    'ACCOUNT_NOT_ACTIVE',
                    'Account is not eligible for verification',
                );
            }

            if (user.account_status === 'ACTIVE') {
                throw new AppError(
                    409,
                    'EMAIL_ALREADY_VERIFIED',
                    'Email is already verified',
                );
            }

            const record = await tx.email_otps.findFirst({
                where: {
                    user_id: user.id,
                    email,
                    purpose: EMAIL_OTP_PURPOSE,
                },
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'desc' },
                ],
            });

            if (
                !record
                || record.invalidated_at
                || record.verified_at
            ) {
                throw new AppError(422, 'OTP_INVALID', 'Invalid OTP');
            }

            if (record.attempt_count >= EMAIL_OTP_MAX_ATTEMPTS) {
                throw new AppError(
                    409,
                    'OTP_ATTEMPTS_EXCEEDED',
                    'Please request a new OTP',
                );
            }

            if (record.expires_at.getTime() <= Date.now()) {
                throw new AppError(409, 'OTP_EXPIRED', 'OTP has expired');
            }

            const matches = await verifyEmailOtp(otp, record.otp_hash);
            const now = new Date();

            if (record.expires_at <= now) {
                throw new AppError(409, 'OTP_EXPIRED', 'OTP has expired');
            }

            if (!matches) {                                                 //เมื่อกรอกผิด ต้องบันทึก attempt_count ให้สำเร็จก่อนค่อยโยน error นอก transaction ไม่อย่างนั้นจำนวนครั้งที่ผิดจะถูก rollback ไปด้วย
                const updated = await tx.email_otps.update({
                    where: { id: record.id },
                    data: {
                        attempt_count: { increment: 1 },
                    },
                });

                const exhausted =
                    updated.attempt_count >= EMAIL_OTP_MAX_ATTEMPTS;

                return {
                    error: new AppError(
                        exhausted ? 409 : 422,
                        exhausted ? 'OTP_ATTEMPTS_EXCEEDED' : 'OTP_INVALID',
                        exhausted ? 'Please request a new OTP' : 'Invalid OTP',
                    ),
                };
            }

            await tx.email_otps.update({
                where: { id: record.id },
                data: { verified_at: now },
            });

            await tx.users.update({
                where: { id: user.id },
                data: {
                    account_status: 'ACTIVE',
                    email_verified_at: now,
                    updated_at: now,
                },
            });
                                                            //ยืนยันสำเร็จจะบันทึกทั้งการใช้ OTP และสถานะบัญชีพร้อมกัน โดยยังไม่ออก access token
            return {
                data: {
                    userId: user.id.toString(),
                    email: user.email,
                    role: user.role,
                    accountStatus: 'ACTIVE',
                },
            };
        });

        if (outcome.error) {
            throw outcome.error;
        }

        return outcome.data;
    }

    async function login({ email, password }) {
        const user = await prisma.users.findUnique({
            where: { email },
        });

        const passwordMatches = await verifyPassword(
            password,
            user?.password_hash ?? dummyPasswordHash,
        );

        if (!user || !passwordMatches) {
            throw new AppError(
                401,
                'INVALID_EMAIL_OR_PASSWORD',
                'Invalid email or password',
            );
        }

        const { token, tokenHash } = createRefreshToken();

        return prisma.$transaction(async (tx) => {
            await tx.$queryRaw`
                SELECT id FROM users
                WHERE id = ${user.id}
                FOR UPDATE
            `;

            const currentUser = await tx.users.findUnique({
                where: { id: user.id },
            });

            if (
                !currentUser
                || currentUser.password_hash !== user.password_hash
            ) {
                throw new AppError(
                    401,
                    'INVALID_EMAIL_OR_PASSWORD',
                    'Invalid email or password',
                );
            }

            if (currentUser.account_status !== 'ACTIVE') {
                throw new AppError(
                    403,
                    'ACCOUNT_NOT_ACTIVE',
                    'Account is not active',
                );
            }

            const expiresAt = new Date(
                Date.now() + authConfig.sessionTtlMs,
            );

            const session = await tx.auth_sessions.create({
                data: {
                    user_id: currentUser.id,
                    expires_at: expiresAt,
                },
            });

            await tx.refresh_tokens.create({
                data: {
                    session_id: session.id,
                    token_hash: tokenHash,
                    expires_at: expiresAt,
                },
            });

            const accessToken = accessTokenService.signAccessToken({
                userId: currentUser.id,
                sessionId: session.id,
            });

            return {
                refreshToken: token,
                sessionExpiresAt: expiresAt,
                data: {
                    accessToken,
                    tokenType: 'Bearer',
                    expiresIn: authConfig.accessTokenTtlSeconds,
                    user: {
                        id: currentUser.id.toString(),
                        email: currentUser.email,
                        firstName: currentUser.first_name,
                        lastName: currentUser.last_name,
                        phone: currentUser.phone,
                        role: currentUser.role,
                        accountStatus: currentUser.account_status,
                    },
                },
            };
        });
    }

    //ตรวจฐานข้อมูลหลังตรวจ JWT สำเร็จ และเลือกอ่านเฉพาะข้อมูลที่จำเป็น ไม่อ่าน password hash หากฐานข้อมูลมีปัญหา error จะไปยังตัวจัดการ error เดิม ไม่ถูกแปลงเป็น “token ผิด”
    async function authenticateAccessToken(token) {
        let identity;

        // ตรวจ JWT ก่อน โดยยังไม่แตะฐานข้อมูล
        try {
            identity = accessTokenService.verifyAccessToken(token);
        } catch (error) {
            if (error instanceof jwt.TokenExpiredError) {
                throw new AppError(
                    401,
                    'TOKEN_EXPIRED',
                    'Access token has expired',
                );
            }

            if (
                error instanceof jwt.JsonWebTokenError
                || error instanceof jwt.NotBeforeError
            ) {
                throw new AppError(
                    401,
                    'INVALID_TOKEN',
                    'Invalid access token',
                );
            }

            throw error;
        }

        const userId = BigInt(identity.userId);
        const sessionId = BigInt(identity.sessionId);

        const session = await prisma.auth_sessions.findUnique({
            where: { id: sessionId },
            select: {
                id: true,
                user_id: true,
                expires_at: true,
                revoked_at: true,
            },
        });

        // Session ต้องมีอยู่และเป็นของ user ที่ระบุใน JWT
        if (
            !session
            || session.user_id !== userId
            || session.revoked_at !== null
            || session.expires_at.getTime() <= Date.now()
        ) {
            throw new AppError(
                401,
                'SESSION_EXPIRED',
                'Session is no longer active',
            );
        }

        // อ่านสถานะปัจจุบันจากฐานข้อมูลทุกครั้ง
        const user = await prisma.users.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                first_name: true,
                last_name: true,
                phone: true,
                role: true,
                account_status: true,
            },
        });

        if (!user) {
            throw new AppError(
                401,
                'SESSION_EXPIRED',
                'Session is no longer active',
            );
        }

        if (user.account_status !== 'ACTIVE') {
            throw new AppError(
                403,
                'ACCOUNT_NOT_ACTIVE',
                'Account is not active',
            );
        }

        return {
            sessionId: session.id.toString(),
            user: {
                id: user.id.toString(),
                email: user.email,
                firstName: user.first_name,
                lastName: user.last_name,
                phone: user.phone,
                role: user.role,
                accountStatus: user.account_status,
            },
        };
    }
    //เปลี่ยน refresh token ทุกครั้ง แต่ วันหมดอายุ session ยังคงเดิม คือประมาณ 7 วันนับจาก Login ไม่เลื่อนออกไปทุกครั้งที่ refresh
    async function refresh(token) {
        if (typeof token !== 'string' || token.length === 0) {
            throw new AppError(
                401,
                'AUTH_REQUIRED',
                'Refresh token is required',
            );
        }

        if (!/^[a-f0-9]{64}$/.test(token)) {
            throw new AppError(
                401,
                'INVALID_TOKEN',
                'Invalid refresh token',
            );
        }

        const tokenHash = hashRefreshToken(token);

        const outcome = await prisma.$transaction(async (tx) => {
            const initialToken = await tx.refresh_tokens.findUnique({
                where: { token_hash: tokenHash },
            });

            if (!initialToken) {
                throw new AppError(
                    401,
                    'INVALID_TOKEN',
                    'Invalid refresh token',
                );
            }

            const initialSession = await tx.auth_sessions.findUnique({
                where: { id: initialToken.session_id },
            });

            if (!initialSession) {
                throw new AppError(
                    401,
                    'SESSION_EXPIRED',
                    'Session is no longer active',
                );
            }

            // ล็อก user ก่อน session ให้ใช้ลำดับเดียวกันในงาน Auth
            await tx.$queryRaw`
                SELECT id FROM users
                WHERE id = ${initialSession.user_id}
                FOR UPDATE
            `;

            await tx.$queryRaw`
                SELECT id FROM auth_sessions
                WHERE id = ${initialSession.id}
                FOR UPDATE
            `;

            // อ่านใหม่หลังได้ lock เพราะคำขออื่นอาจแก้ข้อมูลไปแล้ว
            const session = await tx.auth_sessions.findUnique({
                where: { id: initialSession.id },
            });

            const record = await tx.refresh_tokens.findUnique({
                where: { token_hash: tokenHash },
            });

            const now = new Date();

            if (
                !session
                || session.revoked_at !== null
                || session.expires_at <= now
            ) {
                throw new AppError(
                    401,
                    'SESSION_EXPIRED',
                    'Session is no longer active',
                );
            }

            if (!record || record.session_id !== session.id) {
                throw new AppError(
                    401,
                    'INVALID_TOKEN',
                    'Invalid refresh token',
                );
            }

            // Token เก่าถูกใช้ซ้ำ: ยกเลิกทั้ง session
            if (record.used_at !== null) {
                await tx.auth_sessions.update({
                    where: { id: session.id },
                    data: { revoked_at: now },
                });

                // ต้อง commit การเพิกถอนก่อน แล้วค่อย throw นอก transaction
                return {
                    error: new AppError(
                        401,
                        'SESSION_EXPIRED',
                        'Session is no longer active',
                    ),
                };
            }

            if (record.expires_at <= now) {
                throw new AppError(
                    401,
                    'SESSION_EXPIRED',
                    'Refresh token has expired',
                );
            }

            const user = await tx.users.findUnique({
                where: { id: session.user_id },
                select: {
                    id: true,
                    account_status: true,
                },
            });

            if (!user) {
                throw new AppError(
                    401,
                    'SESSION_EXPIRED',
                    'Session is no longer active',
                );
            }

            if (user.account_status !== 'ACTIVE') {
                throw new AppError(
                    403,
                    'ACCOUNT_NOT_ACTIVE',
                    'Account is not active',
                );
            }

            const nextToken = createRefreshToken();

            await tx.refresh_tokens.update({
                where: { id: record.id },
                data: { used_at: now },
            });

            await tx.refresh_tokens.create({
                data: {
                    session_id: session.id,
                    token_hash: nextToken.tokenHash,
                    expires_at: session.expires_at,
                },
            });

            const accessToken = accessTokenService.signAccessToken({
                userId: user.id,
                sessionId: session.id,
            });

            return {
                refreshToken: nextToken.token,
                sessionExpiresAt: session.expires_at,
                data: {
                    accessToken,
                    tokenType: 'Bearer',
                    expiresIn: authConfig.accessTokenTtlSeconds,
                },
            };
        }, {
            isolationLevel: 'ReadCommitted',
        });

        if (outcome.error) {
            throw outcome.error;
        }

        return outcome;
    }

    // ยกเลิก session ที่ตรงกับ refresh cookie
    async function logout(token) {
        // ไม่มี cookie หรือรูปแบบไม่ถูกต้อง ก็ให้ route ล้าง cookie ได้
        if (
            typeof token !== 'string'
            || !/^[a-f0-9]{64}$/.test(token)
        ) {
            return;
        }

        const record = await prisma.refresh_tokens.findUnique({
            where: {
                token_hash: hashRefreshToken(token),
            },
            select: {
                session_id: true,
            },
        });

        if (!record) {
            return;
        }

        // เปลี่ยนเฉพาะ session นี้ที่ยังไม่ถูกเพิกถอน, ใส่ id ของ session จึงแก้ได้ ไม่เกินหนึ่ง session เท่านั้น
        await prisma.auth_sessions.updateMany({
            where: {
                id: record.session_id,
                revoked_at: null,
            },
            data: {
                revoked_at: new Date(),
            },
        });
    }

    //การยกเลิกชุดเก่ากับสร้างชุดใหม่อยู่ใน transaction เดียวกัน ถ้าสร้างไม่สำเร็จ การยกเลิกชุดเก่าจะถูกย้อนกลับด้วย
    async function resendVerificationOtp({ email }) {
        const cooldownMs = 60 * 1000;
        const windowMs = 60 * 60 * 1000;
        const maxPerWindow = 5;

        const message =
            'If the account is eligible, a verification email will be sent.';

        const delivery = await prisma.$transaction(async (tx) => {
            // ใช้ lock เดียวกับ verifyEmail
            // ป้องกันขอรหัสใหม่และยืนยันอีเมลชนกัน
            await tx.$queryRaw`
                SELECT id FROM users
                WHERE email = ${email}
                FOR UPDATE
            `;

            const user = await tx.users.findUnique({
                where: { email },
                select: {
                    id: true,
                    email: true,
                    account_status: true,
                },
            });

            if (!user || user.account_status !== 'PENDING_EMAIL') {
                return null;
            }

            const now = new Date();

            const latestOtp = await tx.email_otps.findFirst({
                where: {
                    user_id: user.id,
                    purpose: EMAIL_OTP_PURPOSE,
                },
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'desc' },
                ],
                select: {
                    created_at: true,
                },
            });

            // ยังไม่ครบเวลารอ: ไม่สร้างและไม่ส่ง OTP เพิ่ม
            if (
                latestOtp
                && now.getTime() - latestOtp.created_at.getTime() < cooldownMs
            ) {
                return null;
            }

            // นับทุกชุด รวมชุดที่หมดอายุหรือถูกยกเลิกแล้ว
            const recentCount = await tx.email_otps.count({
                where: {
                    user_id: user.id,
                    purpose: EMAIL_OTP_PURPOSE,
                    created_at: {
                        gte: new Date(now.getTime() - windowMs),
                    },
                },
            });

            if (recentCount >= maxPerWindow || !(await reserveDelivery(tx, user.email))) {
                return null;
            }

            const { otp, otpHash } = await createEmailOtp();

            const issuedAt = new Date();

            {/* ยกเลิกชุดเก่าที่ยังไม่ถูกใช้หรือยกเลิก */}
            await tx.email_otps.updateMany({
                where: {
                    user_id: user.id,
                    purpose: EMAIL_OTP_PURPOSE,
                    verified_at: null,
                    invalidated_at: null,
                },
                data: {
                    invalidated_at: issuedAt,
                },
            });

            await tx.email_otps.create({
                data: {
                    user_id: user.id,
                    email: user.email,
                    otp_hash: otpHash,
                    purpose: EMAIL_OTP_PURPOSE,
                    attempt_count: 0,
                    created_at: issuedAt,
                    expires_at: new Date(
                        issuedAt.getTime() + EMAIL_OTP_TTL_MS,
                    ),
                },
            });

            return {
                userId: user.id.toString(),
                email: user.email,
                otp,
            };
        }, { isolationLevel: 'ReadCommitted' });

        {/* // ส่งอีเมลหลัง transaction สำเร็จ */}
        if (delivery) {
            try {
                const emailResult = await mailer.sendVerificationOtp({
                    email: delivery.email,
                    otp: delivery.otp,
                });

                if (
                    process.env.NODE_ENV !== 'production'
                    && emailResult?.previewUrl
                ) {
                    console.info(
                        'Verification email preview:',
                        emailResult.previewUrl,
                    );
                }
            } catch {
                console.error({
                    event: 'VERIFICATION_EMAIL_RESEND_FAILED',
                    userId: delivery.userId,
                });
            }
        }

        return { message };
    }
//การเปลี่ยนรหัสผ่าน ใช้ token และยกเลิก session อยู่ใน transaction เดียวกัน หากขั้นใดผิดพลาด ทั้งชุดจะไม่ถูกบันทึกครึ่ง ๆ กลาง ๆ
    async function forgotPassword({ email }) {
        const message =
            'If the account is eligible, a password reset email will be sent.';

        const delivery = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`
                SELECT id FROM users
                WHERE email = ${email}
                FOR UPDATE
            `;

            const user = await tx.users.findUnique({
                where: { email },
                select: {
                    id: true,
                    email: true,
                    account_status: true,
                },
            });

            // รอบนี้อนุญาตเฉพาะบัญชีที่ยืนยันอีเมลและยังใช้งานได้
            if (!user || user.account_status !== 'ACTIVE') {
                return null;
            }

            const now = new Date();

            const latest = await tx.password_reset_tokens.findFirst({
                where: { user_id: user.id },
                orderBy: [
                    { created_at: 'desc' },
                    { id: 'desc' },
                ],
                select: { created_at: true },
            });

            if (
                latest
                && now.getTime() - latest.created_at.getTime() < 60 * 1000
            ) {
                return null;
            }

            const count = await tx.password_reset_tokens.count({
                where: {
                    user_id: user.id,
                    created_at: {
                        gte: new Date(now.getTime() - 60 * 60 * 1000),
                    },
                },
            });

            if (count >= 5 || !(await reserveDelivery(tx, user.email))) {
                return null;
            }

            const token = randomBytes(32).toString('hex');
            const expiresAt = new Date(
                now.getTime() + PASSWORD_RESET_TTL_MS,
            );

            // ยกเลิกลิงก์ก่อนหน้าพร้อมกับสร้างชุดใหม่
            await tx.password_reset_tokens.updateMany({
                where: {
                    user_id: user.id,
                    used_at: null,
                    invalidated_at: null,
                },
                data: { invalidated_at: now },
            });

            await tx.password_reset_tokens.create({
                data: {
                    user_id: user.id,
                    token_hash: hashPasswordResetToken(token),
                    expires_at: expiresAt,
                    created_at: now,
                },
            });

            return {
                userId: user.id.toString(),
                email: user.email,
                token,
                expiresAt,
            };
        }, { isolationLevel: 'ReadCommitted' });

        if (delivery) {

            try {
                await mailer.sendPasswordReset({
                    email: delivery.email,
                    token: delivery.token,
                    expiresAt: delivery.expiresAt,
                });
            } catch {
                console.error({
                    event: 'PASSWORD_RESET_EMAIL_SEND_FAILED',
                    userId: delivery.userId,
                });
            }
        }

        return { message };
    }
    async function resetPassword({ token, newPassword }) {
        const invalidToken = () => new AppError(
            400,
            'RESET_TOKEN_INVALID',
            'Reset link is invalid or has expired',
        );

        if (
            typeof token !== 'string'
            || !/^[a-f0-9]{64}$/.test(token)
        ) {
            throw invalidToken();
        }

        const tokenHash = hashPasswordResetToken(token);

        const initial = await prisma.password_reset_tokens.findUnique({
            where: { token_hash: tokenHash },
        });

        if (
            !initial
            || initial.used_at !== null
            || initial.invalidated_at !== null
            || initial.expires_at.getTime() <= Date.now()
        ) {
            throw invalidToken();
        }

        // ทำ bcrypt นอก transaction เพื่อลดเวลาที่ถือ lock
        const passwordHash = await hashPassword(newPassword);

        await prisma.$transaction(async (tx) => {
            // ล็อก user ก่อน เช่นเดียวกับ login และ refresh
            await tx.$queryRaw`
                SELECT id FROM users
                WHERE id = ${initial.user_id}
                FOR UPDATE
            `;

            // อ่านใหม่หลังได้ lock เพื่อกัน token ถูกใช้พร้อมกัน
            const record = await tx.password_reset_tokens.findUnique({
                where: { token_hash: tokenHash },
            });

            const now = new Date();

            if (
                !record
                || record.user_id !== initial.user_id
                || record.used_at !== null
                || record.invalidated_at !== null
                || record.expires_at <= now
            ) {
                throw invalidToken();
            }

            const user = await tx.users.findUnique({
                where: { id: record.user_id },
                select: {
                    id: true,
                    account_status: true,
                },
            });

            if (!user || user.account_status !== 'ACTIVE') {
                throw invalidToken();
            }

            await tx.users.update({
                where: { id: user.id },
                data: {
                    password_hash: passwordHash,
                    updated_at: now,
                },
            });

            await tx.password_reset_tokens.update({
                where: { id: record.id },
                data: { used_at: now },
            });

            // ยกเลิกลิงก์อื่นทั้งหมดที่ยังไม่ถูกใช้
            await tx.password_reset_tokens.updateMany({
                where: {
                    user_id: user.id,
                    used_at: null,
                    invalidated_at: null,
                },
                data: { invalidated_at: now },
            });

            // ออกจากระบบทุกอุปกรณ์ของบัญชีนี้
            await tx.auth_sessions.updateMany({
                where: {
                    user_id: user.id,
                    revoked_at: null,
                },
                data: { revoked_at: now },
            });
        });

        return {
            message: 'Password has been reset. Please log in again.',
        };
    }

    return {
        registerVisitor,
        registerVendor,
        verifyEmail,
        login,
        authenticateAccessToken,
        refresh,
        logout,
        resendVerificationOtp,
        forgotPassword,
        resetPassword,
    };
}
{/* //อีเมลซ้ำ: ตรวจล่วงหน้า และจับ unique constraint อีกครั้ง เผื่อคำขอสมัครอีเมลเดียวกันเข้ามาพร้อมกัน
//ส่งอีเมลหลังบันทึก: ไม่รอ SMTP อยู่ใน transaction
//Response: ส่งเฉพาะข้อมูลบัญชี ไม่ส่งรหัสผ่าน hash หรือ OTP */}