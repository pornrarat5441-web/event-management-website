//แม้ token ผ่านการตรวจ JWT แล้ว แต่ถ้า session ถูกเพิกถอน หมดอายุ หรือเป็นของคนอื่น ก็ต้องเข้าไม่ได้
//เราใช้เวลาจำลองเพื่อทดสอบจุด “หมดอายุพอดี” ได้แน่นอน โดยไม่ต้องรอให้เวลาผ่านจริง ส่วน _label คือชื่อกรณีที่นำไปแสดงในผลทดสอบ
import jwt from 'jsonwebtoken';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { createAuthService } from '../src/auth/auth.service.js';

describe('Auth service: authenticateAccessToken', () => {
    let prisma;
    let accessTokenService;
    let authService;
    let user;
    let session;

    const now = new Date('2026-01-01T00:00:00.000Z');
    const token = 'test-access-token';

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);

        user = {
            id: 10n,
            email: 'vendor@example.com',
            first_name: 'Amy',
            last_name: 'Test',
            phone: null,
            role: 'VENDOR',
            account_status: 'ACTIVE',
        };

        session = {
            id: 100n,
            user_id: user.id,
            expires_at: new Date(now.getTime() + 60_000),
            revoked_at: null,
        };

        prisma = {
            auth_sessions: {
                findUnique: vi.fn().mockResolvedValue(session),
            },
            users: {
                findUnique: vi.fn().mockResolvedValue(user),
            },
        };

        accessTokenService = {
            verifyAccessToken: vi.fn().mockReturnValue({
                userId: '10',
                sessionId: '100',
            }),
        };

        authService = createAuthService({
            prisma,
            mailer: {},
            authConfig: {},
            accessTokenService,
            dummyPasswordHash: 'unused-in-these-tests',
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function expectNoDatabaseReads() {
        expect(prisma.auth_sessions.findUnique).not.toHaveBeenCalled();
        expect(prisma.users.findUnique).not.toHaveBeenCalled();
    }

    it('token และ session ใช้ได้: คืนข้อมูลผู้ใช้ปัจจุบัน', async () => {
        const result = await authService.authenticateAccessToken(token);

        expect(accessTokenService.verifyAccessToken)
            .toHaveBeenCalledWith(token);

        expect(result).toEqual({
            sessionId: '100',
            user: {
                id: '10',
                email: 'vendor@example.com',
                firstName: 'Amy',
                lastName: 'Test',
                phone: null,
                role: 'VENDOR',
                accountStatus: 'ACTIVE',
            },
        });
    });

    it('JWT หมดอายุ: ตอบ TOKEN_EXPIRED โดยไม่อ่านฐานข้อมูล', async () => {
        accessTokenService.verifyAccessToken.mockImplementation(() => {
            throw new jwt.TokenExpiredError('jwt expired', now);
        });

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toMatchObject({
            status: 401,
            code: 'TOKEN_EXPIRED',
        });

        expectNoDatabaseReads();
    });

    it('JWT ไม่ถูกต้อง: ตอบ INVALID_TOKEN โดยไม่อ่านฐานข้อมูล', async () => {
        accessTokenService.verifyAccessToken.mockImplementation(() => {
            throw new jwt.JsonWebTokenError('invalid signature');
        });

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_TOKEN',
        });

        expectNoDatabaseReads();
    });

    it('JWT ยังไม่ถึงเวลาเริ่มใช้: ปฏิเสธโดยไม่อ่านฐานข้อมูล', async () => {
        accessTokenService.verifyAccessToken.mockImplementation(() => {
            throw new jwt.NotBeforeError(
                'jwt not active',
                new Date(now.getTime() + 60_000),
            );
        });

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_TOKEN',
        });

        expectNoDatabaseReads();
    });

    it.each([
        ['ไม่พบ session', null],
        [
            'session เป็นของคนอื่น',
            { user_id: 999n },
        ],
        [
            'session ถูกเพิกถอน',
            { revoked_at: new Date(now.getTime() - 1_000) },
        ],
        [
            'session หมดอายุไปแล้ว',
            { expires_at: new Date(now.getTime() - 1) },
        ],
        [
            'session หมดอายุพอดี',
            { expires_at: now },
        ],
    ])('%s: ปฏิเสธด้วย SESSION_EXPIRED', async (_label, changes) => {
        prisma.auth_sessions.findUnique.mockResolvedValue(
            changes === null ? null : { ...session, ...changes },
        );

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        expect(prisma.users.findUnique).not.toHaveBeenCalled();
    });

    it('ไม่พบบัญชีเจ้าของ session: ปฏิเสธด้วย SESSION_EXPIRED', async () => {
        prisma.users.findUnique.mockResolvedValue(null);

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });
    });

    it.each([
        'PENDING_EMAIL',
        'SUSPENDED',
        'DISABLED',
    ])('บัญชีเปลี่ยนเป็น %s: ปฏิเสธแม้ session ยังใช้ได้', async (status) => {
        prisma.users.findUnique.mockResolvedValue({
            ...user,
            account_status: status,
        });

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toMatchObject({
            status: 403,
            code: 'ACCOUNT_NOT_ACTIVE',
        });
    });

    it('อ่าน session ไม่สำเร็จ: ส่ง error ฐานข้อมูลต่อ', async () => {
        const databaseError = new Error('Database unavailable');

        prisma.auth_sessions.findUnique.mockRejectedValue(databaseError);

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toBe(databaseError);

        expect(prisma.users.findUnique).not.toHaveBeenCalled();
    });

    it('อ่านผู้ใช้ไม่สำเร็จ: ไม่แปลง error ฐานข้อมูลเป็น token ผิด', async () => {
        const databaseError = new Error('User lookup failed');

        prisma.users.findUnique.mockRejectedValue(databaseError);

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toBe(databaseError);
    });

    it('ตัวตรวจ JWT เกิด error ที่ไม่คาดคิด: ส่ง error เดิมต่อ', async () => {
        const unexpectedError = new Error('Token verifier failed');

        accessTokenService.verifyAccessToken.mockImplementation(() => {
            throw unexpectedError;
        });

        await expect(
            authService.authenticateAccessToken(token),
        ).rejects.toBe(unexpectedError);

        expectNoDatabaseReads();
    });
});