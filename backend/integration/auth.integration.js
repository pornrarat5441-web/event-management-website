import { readFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { parse } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
} from 'vitest';

import { PrismaClient } from '../src/generated/prisma/index.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { hashPassword } from '../src/auth/password.js';

// อ่านเฉพาะ URL สำหรับทดสอบ
const testEnv = parse(
    readFileSync(new URL('../.env.test', import.meta.url)),
);

const connectionString = testEnv.TEST_DATABASE_URL?.trim();

if (!connectionString) {
    throw new Error('TEST_DATABASE_URL is missing');
}

let databaseUrl;

try {
    databaseUrl = new URL(connectionString);
} catch {
    throw new Error('Invalid TEST_DATABASE_URL');
}

if (
    !['postgresql:', 'postgres:'].includes(databaseUrl.protocol)
    || databaseUrl.pathname !== '/eventhub_test'
    || databaseUrl.searchParams.has('dbname')
    || databaseUrl.searchParams.has('database')
) {
    throw new Error('Integration tests require eventhub_test');
}

const prisma = new PrismaClient({
    adapter: new PrismaPg({
        connectionString,
        connectionTimeoutMillis: 10_000,
    }),
    transactionOptions: {
        maxWait: 10_000,
        timeout: 20_000,
    },
});

// ใช้ secret ใหม่สำหรับการรันทดสอบครั้งนี้
const authConfig = loadAuthConfig({
    NODE_ENV: 'test',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_ISSUER: 'eventhub-integration',
    JWT_AUDIENCE: 'eventhub-integration-client',
});

const accessTokenService = createAccessTokenService(authConfig);

const verificationEmails = new Map();
const resetEmails = new Map();
const createdEmails = [];
const createdCategoryIds = [];

const mailer = {
    async sendVerificationOtp(delivery) {
        verificationEmails.set(delivery.email, delivery);
        return {};
    },
    async sendPasswordReset(delivery) {
        resetEmails.set(delivery.email, delivery);
        return {};
    },
};

let authService;
let databaseVerified = false;

beforeAll(async () => {
    const [identity] = await prisma.$queryRaw`
        SELECT current_database() AS database
    `;

    if (identity.database !== 'eventhub_test') {
        throw new Error('Connected database is not eventhub_test');
    }

    databaseVerified = true;

    const dummyPasswordHash = await hashPassword(
        randomBytes(32).toString('hex'),
    );

    authService = createAuthService({
        prisma,
        mailer,
        authConfig,
        accessTokenService,
        dummyPasswordHash,
    });
});

afterEach(async () => {
    if (!databaseVerified) {
        return;
    }

    if (createdEmails.length === 0 && createdCategoryIds.length === 0) {
        return;
    }

    const emails = [...createdEmails];

    await prisma.$transaction(async (tx) => {
        const users = await tx.users.findMany({
            where: { email: { in: emails } },
            select: { id: true },
        });

        const userIds = users.map((user) => user.id);

        const sessions = await tx.auth_sessions.findMany({
            where: { user_id: { in: userIds } },
            select: { id: true },
        });

        await tx.refresh_tokens.deleteMany({
            where: {
                session_id: {
                    in: sessions.map((session) => session.id),
                },
            },
        });

        await tx.auth_sessions.deleteMany({
            where: { user_id: { in: userIds } },
        });

        await tx.password_reset_tokens.deleteMany({
            where: { user_id: { in: userIds } },
        });

        await tx.email_otps.deleteMany({
            where: { email: { in: emails } },
        });

        const profiles = await tx.vendor_profiles.findMany({
            where: { user_id: { in: userIds } },
            select: { id: true },
        });

        await tx.vendor_profile_categories.deleteMany({
            where: {
                vendor_profile_id: {
                    in: profiles.map((profile) => profile.id),
                },
            },
        });

        await tx.vendor_profiles.deleteMany({
            where: { user_id: { in: userIds } },
        });

        await tx.users.deleteMany({
            where: { id: { in: userIds } },
        });

        await tx.vendor_categories.deleteMany({
            where: { id: { in: [...createdCategoryIds] } },
        });
    });

    createdEmails.length = 0;
    createdCategoryIds.length = 0;
    verificationEmails.clear();
    resetEmails.clear();
});

afterAll(async () => {
    await prisma.$disconnect();
});

async function createActiveAccount() {
    const email = `auth-it-${randomUUID()}@example.com`;
    const password = 'StrongPassword123!';

    // เก็บไว้ก่อนสมัคร เพื่อ cleanup ได้แม้ขั้นตอนถัดไปล้มเหลว
    createdEmails.push(email);

    const registered = await authService.registerVisitor({
        email,
        password,
        firstName: 'Integration',
        lastName: 'Test',
        phone: null,
    });

    const delivery = verificationEmails.get(email);

    expect(delivery?.otp).toMatch(/^[0-9]{6}$/);

    await authService.verifyEmail({
        email,
        otp: delivery.otp,
    });

    return {
        email,
        password,
        userId: BigInt(registered.userId),
    };
}

async function createVendorInput() {
    const category = await prisma.vendor_categories.create({
        data: {
            name: `Integration ${randomUUID()}`,
            parent_id: null,
            is_active: true,
        },
    });

    createdCategoryIds.push(category.id);

    const email = `vendor-it-${randomUUID()}@example.com`;
    createdEmails.push(email);

    return {
        email,
        password: 'StrongPassword123!',
        firstName: 'Vendor',
        lastName: 'Integration',
        phone: null,
        shopName: 'Integration Shop',
        categoryIds: [String(category.id)],
    };
}

describe('Auth with real PostgreSQL', () => {
    it('Refresh หมุน token และการใช้ตัวเก่าซ้ำเพิกถอน session จริง', async () => {
        const account = await createActiveAccount();

        const login = await authService.login(account);
        const refreshed = await authService.refresh(login.refreshToken);

        expect(refreshed.refreshToken).not.toBe(login.refreshToken);
        expect(refreshed.sessionExpiresAt).toEqual(login.sessionExpiresAt);

        const identity = await authService.authenticateAccessToken(
            refreshed.data.accessToken,
        );

        await expect(
            authService.refresh(login.refreshToken),
        ).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        // อ่านฐานข้อมูลหลังคำขอ error เพื่อยืนยันว่าการ revoke ถูกบันทึก
        const session = await prisma.auth_sessions.findUnique({
            where: { id: BigInt(identity.sessionId) },
        });

        expect(session.revoked_at).toBeInstanceOf(Date);

        await expect(
            authService.refresh(refreshed.refreshToken),
        ).rejects.toMatchObject({
            code: 'SESSION_EXPIRED',
        });

        await expect(
            authService.authenticateAccessToken(refreshed.data.accessToken),
        ).rejects.toMatchObject({
            code: 'SESSION_EXPIRED',
        });
    });

    it('Logout ทำให้ token ของ session นั้นใช้ไม่ได้ แต่ session อื่นยังใช้ได้', async () => {
        const account = await createActiveAccount();

        const firstLogin = await authService.login(account);
        const secondLogin = await authService.login(account);

        await authService.logout(firstLogin.refreshToken);

        await expect(
            authService.authenticateAccessToken(firstLogin.data.accessToken),
        ).rejects.toMatchObject({
            code: 'SESSION_EXPIRED',
        });

        await expect(
            authService.refresh(firstLogin.refreshToken),
        ).rejects.toMatchObject({
            code: 'SESSION_EXPIRED',
        });

        await expect(
            authService.authenticateAccessToken(secondLogin.data.accessToken),
        ).resolves.toMatchObject({
            user: { id: String(account.userId) },
        });

        await expect(
            authService.refresh(secondLogin.refreshToken),
        ).resolves.toHaveProperty('refreshToken');
    });

    it('Reset Password เปลี่ยนรหัสจริงและเพิกถอน session เก่าทั้งหมด', async () => {
        const account = await createActiveAccount();

        const firstLogin = await authService.login(account);
        const secondLogin = await authService.login(account);

        await authService.forgotPassword({ email: account.email });

        const delivery = resetEmails.get(account.email);

        expect(delivery?.token).toMatch(/^[a-f0-9]{64}$/);

        const newPassword = 'NewStrongPassword456!';

        await authService.resetPassword({
            token: delivery.token,
            newPassword,
        });

        await expect(
            authService.login(account),
        ).rejects.toMatchObject({
            code: 'INVALID_EMAIL_OR_PASSWORD',
        });

        const newLogin = await authService.login({
            email: account.email,
            password: newPassword,
        });

        await expect(
            authService.authenticateAccessToken(newLogin.data.accessToken),
        ).resolves.toMatchObject({
            user: { id: String(account.userId) },
        });

        for (const oldLogin of [firstLogin, secondLogin]) {
            await expect(
                authService.authenticateAccessToken(oldLogin.data.accessToken),
            ).rejects.toMatchObject({
                code: 'SESSION_EXPIRED',
            });

            await expect(
                authService.refresh(oldLogin.refreshToken),
            ).rejects.toMatchObject({
                code: 'SESSION_EXPIRED',
            });
        }

        // ลิงก์ reset ใช้ซ้ำไม่ได้
        await expect(
            authService.resetPassword({
                token: delivery.token,
                newPassword,
            }),
        ).rejects.toMatchObject({
            code: 'RESET_TOKEN_INVALID',
        });
    });

    it('JWT ที่หมดอายุจริงถูกปฏิเสธ แม้ session ยังใช้งานได้', async () => {
        const account = await createActiveAccount();
        const login = await authService.login(account);

        const identity = accessTokenService.verifyAccessToken(
            login.data.accessToken,
        );

        // ออก token ด้วย signer จริง แต่กำหนดให้หมดอายุไปแล้ว
        const expiredTokenService = createAccessTokenService({
            ...authConfig,
            accessTokenTtlSeconds: -1,
        });

        const expiredToken = expiredTokenService.signAccessToken({
            userId: identity.userId,
            sessionId: identity.sessionId,
        });

        await expect(
            authService.authenticateAccessToken(expiredToken),
        ).rejects.toMatchObject({
            status: 401,
            code: 'TOKEN_EXPIRED',
        });

        // token ปกติของ session เดียวกันยังผ่าน
        await expect(
            authService.authenticateAccessToken(login.data.accessToken),
        ).resolves.toMatchObject({
            sessionId: identity.sessionId,
        });
    });

    it('สมัคร Vendor แล้วบันทึกบัญชี ร้าน หมวด และ OTP ครบ', async () => {
        const input = await createVendorInput();
        const result = await authService.registerVendor(input);

        const userId = BigInt(result.userId);

        const user = await prisma.users.findUnique({
            where: { id: userId },
        });

        expect(user).toMatchObject({
            email: input.email,
            role: 'VENDOR',
            account_status: 'PENDING_EMAIL',
        });

        const profile = await prisma.vendor_profiles.findUnique({
            where: { user_id: userId },
        });

        expect(profile).not.toBeNull();
        expect(profile.shop_name).toBe(input.shopName);

        const links = await prisma.vendor_profile_categories.findMany({
            where: { vendor_profile_id: profile.id },
        });

        expect(links).toHaveLength(1);
        expect(links[0].vendor_category_id).toBe(
            BigInt(input.categoryIds[0]),
        );

        expect(await prisma.email_otps.count({
            where: { user_id: userId },
        })).toBe(1);

        const delivery = verificationEmails.get(input.email);
        expect(delivery?.otp).toMatch(/^[0-9]{6}$/);

        await authService.verifyEmail({
            email: input.email,
            otp: delivery.otp,
        });

        const login = await authService.login({
            email: input.email,
            password: input.password,
        });

        await expect(
            authService.authenticateAccessToken(login.data.accessToken),
        ).resolves.toMatchObject({
            user: {
                id: result.userId,
                role: 'VENDOR',
                accountStatus: 'ACTIVE',
            },
        });
    });

    it('สมัคร Vendor ล้มเหลวหลังบันทึก OTP: rollback ข้อมูลทั้งชุดจริง', async () => {
        const input = await createVendorInput();
        const injectedError = new Error('Injected failure after OTP insert');

        let insertedUserId;
        let insertedProfileId;
        let reachedFailurePoint = false;

        // ใช้ transaction จริง แต่แทรก error หลัง INSERT OTP สำเร็จ
        const failingPrisma = {
            users: prisma.users,
            $transaction: (callback, options) => prisma.$transaction(
                async (tx) => callback({
                    $queryRaw: tx.$queryRaw.bind(tx),
                    users: tx.users,
                    vendor_profiles: tx.vendor_profiles,
                    vendor_profile_categories: tx.vendor_profile_categories,
                    email_otps: {
                        async create(args) {
                            await tx.email_otps.create(args);

                            insertedUserId = args.data.user_id;

                            const profile = await tx.vendor_profiles.findUnique({
                                where: { user_id: insertedUserId },
                            });

                            insertedProfileId = profile.id;

                            // ยืนยันว่ามีข้อมูลจริงภายใน transaction ก่อนล้มเหลว
                            expect(
                                await tx.vendor_profile_categories.count({
                                    where: {
                                        vendor_profile_id: insertedProfileId,
                                    },
                                }),
                            ).toBe(1);

                            reachedFailurePoint = true;
                            throw injectedError;
                        },
                    },
                }),
                options,
            ),
        };

        const failingService = createAuthService({
            prisma: failingPrisma,
            mailer,
            authConfig,
            accessTokenService,
            dummyPasswordHash: 'unused-for-registration',
        });

        await expect(
            failingService.registerVendor(input),
        ).rejects.toBe(injectedError);

        expect(reachedFailurePoint).toBe(true);

        // อ่านนอก transaction หลัง rollback แล้ว
        expect(await prisma.users.findUnique({
            where: { id: insertedUserId },
        })).toBeNull();

        expect(await prisma.vendor_profiles.findUnique({
            where: { id: insertedProfileId },
        })).toBeNull();

        expect(await prisma.vendor_profile_categories.count({
            where: { vendor_profile_id: insertedProfileId },
        })).toBe(0);

        expect(await prisma.email_otps.count({
            where: { email: input.email },
        })).toBe(0);

        expect(verificationEmails.has(input.email)).toBe(false);
    });

    it('Refresh พร้อมกันด้วย token เดียว: สำเร็จหนึ่งคำขอและเพิกถอน session เมื่อพบ reuse', async () => {
        const account = await createActiveAccount();
        const login = await authService.login(account);

        const identity = accessTokenService.verifyAccessToken(
            login.data.accessToken,
        );

        // รอทั้งสองคำขอจบก่อนตรวจผลและ cleanup
        const results = await Promise.allSettled([
            authService.refresh(login.refreshToken),
            authService.refresh(login.refreshToken),
        ]);

        const succeeded = results.filter(
            (result) => result.status === 'fulfilled',
        );

        const rejected = results.filter(
            (result) => result.status === 'rejected',
        );

        expect(succeeded).toHaveLength(1);
        expect(rejected).toHaveLength(1);

        expect(rejected[0].reason).toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        const sessionId = BigInt(identity.sessionId);

        const session = await prisma.auth_sessions.findUnique({
            where: { id: sessionId },
        });

        expect(session.revoked_at).toBeInstanceOf(Date);

        // มี token จาก Login หนึ่งตัว และจาก rotation หนึ่งตัวเท่านั้น
        expect(await prisma.refresh_tokens.count({
            where: { session_id: sessionId },
        })).toBe(2);

        const rotated = succeeded[0].value;

        await expect(
            authService.refresh(rotated.refreshToken),
        ).rejects.toMatchObject({
            code: 'SESSION_EXPIRED',
        });

        await expect(
            authService.authenticateAccessToken(rotated.data.accessToken),
        ).rejects.toMatchObject({
            code: 'SESSION_EXPIRED',
        });
    });
});