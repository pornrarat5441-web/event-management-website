//ตรวจการตัดสินใจ
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthService } from '../src/auth/auth.service.js';
import { verifyPassword } from '../src/auth/password.js';

// จำลองผลตรวจรหัสผ่าน เพื่อทดสอบเงื่อนไขของ login โดยตรง
vi.mock('../src/auth/password.js', () => ({
    hashPassword: vi.fn(),
    verifyPassword: vi.fn(),
}));

describe('Auth service: login', () => {
    let user;
    let prisma;
    let tx;
    let accessTokenService;
    let authService;

    const input = {
        email: 'vendor@example.com',
        password: 'StrongPassword123!',
    };

    const authConfig = {
        sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
        accessTokenTtlSeconds: 15 * 60,
    };

    beforeEach(() => {
        vi.resetAllMocks();

        user = {
            id: 10n,
            email: input.email,
            password_hash: 'stored-password-hash',
            first_name: 'Amy',
            last_name: 'Test',
            phone: null,
            role: 'VENDOR',
            account_status: 'ACTIVE',
        };

        tx = {
            $queryRaw: vi.fn().mockResolvedValue([{ id: user.id }]),
            users: {
                findUnique: vi.fn().mockResolvedValue({ ...user }),
            },
            auth_sessions: {
                create: vi.fn().mockResolvedValue({ id: 100n }),
            },
            refresh_tokens: {
                create: vi.fn().mockResolvedValue({ id: 200n }),
            },
        };

        prisma = {
            users: {
                findUnique: vi.fn().mockResolvedValue({ ...user }),
            },
            $transaction: vi.fn(async (callback) => callback(tx)),
        };

        accessTokenService = {
            signAccessToken: vi.fn().mockReturnValue('test-access-token'),
        };

        vi.mocked(verifyPassword).mockResolvedValue(true);

        authService = createAuthService({
            prisma,
            mailer: {},
            authConfig,
            accessTokenService,
            dummyPasswordHash: 'dummy-password-hash',
        });
    });

    function expectNoSessionIssued() {
        expect(tx.auth_sessions.create).not.toHaveBeenCalled();
        expect(tx.refresh_tokens.create).not.toHaveBeenCalled();
        expect(accessTokenService.signAccessToken).not.toHaveBeenCalled();
    }

    it('บัญชี ACTIVE เข้าสู่ระบบได้ และเก็บเฉพาะ hash ของ refresh token', async () => {
        const startedAt = Date.now();

        const result = await authService.login(input);

        const finishedAt = Date.now();

        expect(verifyPassword).toHaveBeenCalledWith(
            input.password,
            user.password_hash,
        );

        expect(result.data).toEqual({
            accessToken: 'test-access-token',
            tokenType: 'Bearer',
            expiresIn: 900,
            user: {
                id: '10',
                email: user.email,
                firstName: 'Amy',
                lastName: 'Test',
                phone: null,
                role: 'VENDOR',
                accountStatus: 'ACTIVE',
            },
        });

        expect(result.refreshToken).toMatch(/^[a-f0-9]{64}$/);
        expect(result.data).not.toHaveProperty('refreshToken');
        expect(result.data.user).not.toHaveProperty('password_hash');

        expect(result.sessionExpiresAt.getTime()).toBeGreaterThanOrEqual(
            startedAt + authConfig.sessionTtlMs,
        );
        expect(result.sessionExpiresAt.getTime()).toBeLessThanOrEqual(
            finishedAt + authConfig.sessionTtlMs,
        );

        expect(tx.auth_sessions.create).toHaveBeenCalledTimes(1);
        expect(tx.auth_sessions.create).toHaveBeenCalledWith({
            data: {
                user_id: user.id,
                expires_at: result.sessionExpiresAt,
            },
        });

        const expectedHash = createHash('sha256')
            .update(result.refreshToken)
            .digest('hex');

        expect(tx.refresh_tokens.create).toHaveBeenCalledTimes(1);
        expect(tx.refresh_tokens.create).toHaveBeenCalledWith({
            data: {
                session_id: 100n,
                token_hash: expectedHash,
                expires_at: result.sessionExpiresAt,
            },
        });

        expect(accessTokenService.signAccessToken).toHaveBeenCalledWith({
            userId: user.id,
            sessionId: 100n,
        });
    });

    it('รหัสผ่านผิด: ปฏิเสธด้วย 401 และไม่สร้าง session', async () => {
        vi.mocked(verifyPassword).mockResolvedValue(false);

        await expect(authService.login(input)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_EMAIL_OR_PASSWORD',
        });

        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoSessionIssued();
    });

    it('ไม่พบอีเมล: ตรวจ dummy hash และตอบ error เดียวกับรหัสผ่านผิด', async () => {
        prisma.users.findUnique.mockResolvedValue(null);
        vi.mocked(verifyPassword).mockResolvedValue(false);

        await expect(authService.login(input)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_EMAIL_OR_PASSWORD',
            message: 'Invalid email or password',
        });

        expect(verifyPassword).toHaveBeenCalledWith(
            input.password,
            'dummy-password-hash',
        );

        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoSessionIssued();
    });
//ทดสอบสถานะบัญชีทีละค่า รวมไฟล์นี้เป็น 9 tests โดยกรณีรหัสผ่านเปลี่ยนระหว่าง Login ช่วยตรวจว่า service อ่านข้อมูลล่าสุดอีกครั้งก่อนสร้าง session จริง
    it.each([
        'PENDING_EMAIL',
        'SUSPENDED',
        'DISABLED',
    ])('บัญชี %s: ปฏิเสธด้วย 403 แม้รหัสผ่านถูกต้อง', async (status) => {
        tx.users.findUnique.mockResolvedValue({
            ...user,
            account_status: status,
        });

        await expect(authService.login(input)).rejects.toMatchObject({
            status: 403,
            code: 'ACCOUNT_NOT_ACTIVE',
        });

        expectNoSessionIssued();
    });

    it('รหัสผ่านถูกเปลี่ยนระหว่าง login: ไม่ออก session จากรหัสเดิม', async () => {
        tx.users.findUnique.mockResolvedValue({
            ...user,
            password_hash: 'new-password-hash',
        });

        await expect(authService.login(input)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_EMAIL_OR_PASSWORD',
        });

        expectNoSessionIssued();
    });

    it('บัญชีหายไประหว่าง login: ปฏิเสธและไม่สร้าง session', async () => {
        tx.users.findUnique.mockResolvedValue(null);

        await expect(authService.login(input)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_EMAIL_OR_PASSWORD',
        });

        expectNoSessionIssued();
    });

    it('ฐานข้อมูลอ่านข้อมูลไม่สำเร็จ: ส่ง error ต่อโดยไม่ตีความเป็นรหัสผ่านผิด', async () => {
        const databaseError = new Error('Database unavailable');

        prisma.users.findUnique.mockRejectedValue(databaseError);

        await expect(authService.login(input)).rejects.toBe(databaseError);

        expect(verifyPassword).not.toHaveBeenCalled();
        expectNoSessionIssued();
    });
});