//Refresh rotation และการนำ refresh token เก่ากลับมาใช้ซ้ำ
//Refresh สำเร็จ → token เก่าถูกทำเครื่องหมายว่าใช้แล้ว และออก token ใหม่
//วันหมดอายุ session คงเดิม
//นำ token เก่ามาใช้ซ้ำ → เพิกถอน session และปฏิเสธคำขอ
//การเพิกถอนต้องผ่าน transaction สำเร็จก่อนส่ง error กลับ
//จุดสำคัญของ test ใช้ token ซ้ำ: เราจำลองให้การอ่านครั้งแรกเห็น token ที่ยังไม่ใช้ แต่การอ่านหลัง lock พบว่าใช้แล้ว เพื่อยืนยันว่า service ตัดสินจากข้อมูลล่าสุด และออกจาก transaction callback สำเร็จก่อนโยน error
import { createHash } from 'node:crypto';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { createAuthService } from '../src/auth/auth.service.js';

describe('Auth service: refresh', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const oldToken = 'a'.repeat(64);

    let session;
    let record;
    let tx;
    let prisma;
    let accessTokenService;
    let authService;
    let transactionCompleted;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);

        transactionCompleted = false;

        session = {
            id: 100n,
            user_id: 10n,
            expires_at: new Date(now.getTime() + 60_000),
            revoked_at: null,
        };

        record = {
            id: 200n,
            session_id: session.id,
            token_hash: createHash('sha256')
                .update(oldToken)
                .digest('hex'),
            expires_at: session.expires_at,
            used_at: null,
        };

        tx = {
            $queryRaw: vi.fn().mockResolvedValue([]),
            auth_sessions: {
                findUnique: vi.fn().mockResolvedValue(session),
                update: vi.fn().mockResolvedValue({}),
            },
            refresh_tokens: {
                findUnique: vi.fn().mockResolvedValue(record),
                update: vi.fn().mockResolvedValue({}),
                create: vi.fn().mockResolvedValue({ id: 201n }),
            },
            users: {
                findUnique: vi.fn().mockResolvedValue({
                    id: 10n,
                    account_status: 'ACTIVE',
                }),
            },
        };

        prisma = {
            $transaction: vi.fn(async (callback) => {
                const result = await callback(tx);

                // จะถึงจุดนี้เมื่อ callback ไม่ throw
                transactionCompleted = true;

                return result;
            }),
        };

        accessTokenService = {
            signAccessToken: vi.fn().mockReturnValue('new-access-token'),
        };

        authService = createAuthService({
            prisma,
            mailer: {},
            authConfig: {
                accessTokenTtlSeconds: 900,
            },
            accessTokenService,
            dummyPasswordHash: 'unused-in-these-tests',
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function expectNoNewTokens() {
        expect(tx.refresh_tokens.update).not.toHaveBeenCalled();
        expect(tx.refresh_tokens.create).not.toHaveBeenCalled();
        expect(accessTokenService.signAccessToken).not.toHaveBeenCalled();
    }

    it('หมุน refresh token และคงวันหมดอายุ session เดิม', async () => {
        const result = await authService.refresh(oldToken);

        expect(result.refreshToken).toMatch(/^[a-f0-9]{64}$/);
        expect(result.refreshToken).not.toBe(oldToken);
        expect(result.sessionExpiresAt).toEqual(session.expires_at);

        expect(result.data).toEqual({
            accessToken: 'new-access-token',
            tokenType: 'Bearer',
            expiresIn: 900,
        });

        expect(tx.refresh_tokens.findUnique).toHaveBeenCalledWith({
            where: { token_hash: record.token_hash },
        });

        expect(tx.refresh_tokens.update).toHaveBeenCalledTimes(1);
        expect(tx.refresh_tokens.update).toHaveBeenCalledWith({
            where: { id: record.id },
            data: { used_at: now },
        });

        const newHash = createHash('sha256')
            .update(result.refreshToken)
            .digest('hex');

        expect(tx.refresh_tokens.create).toHaveBeenCalledTimes(1);
        expect(tx.refresh_tokens.create).toHaveBeenCalledWith({
            data: {
                session_id: session.id,
                token_hash: newHash,
                expires_at: session.expires_at,
            },
        });

        expect(accessTokenService.signAccessToken).toHaveBeenCalledWith({
            userId: 10n,
            sessionId: session.id,
        });

        expect(tx.auth_sessions.update).not.toHaveBeenCalled();
        expect(transactionCompleted).toBe(true);
    });

    it.each([
        undefined,
        null,
        '',
    ])('ไม่มี refresh token (%s): ตอบ AUTH_REQUIRED', async (token) => {
        await expect(authService.refresh(token)).rejects.toMatchObject({
            status: 401,
            code: 'AUTH_REQUIRED',
        });

        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoNewTokens();
    });

    it.each([
        'invalid-token',
        'a'.repeat(63),
        'g'.repeat(64),
    ])('รูปแบบ token ผิด (%s): ไม่อ่านฐานข้อมูล', async (token) => {
        await expect(authService.refresh(token)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_TOKEN',
        });

        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoNewTokens();
    });

    it('ไม่พบ refresh token ในฐานข้อมูล: ปฏิเสธ', async () => {
        tx.refresh_tokens.findUnique.mockResolvedValue(null);

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_TOKEN',
        });

        expectNoNewTokens();
    });

    it.each([
        ['ไม่พบ session', null],
        [
            'session ถูกเพิกถอน',
            { revoked_at: new Date(now.getTime() - 1_000) },
        ],
        [
            'session หมดอายุพอดี',
            { expires_at: now },
        ],
    ])('%s: ปฏิเสธการ refresh', async (_label, changes) => {
        tx.auth_sessions.findUnique.mockResolvedValue(
            changes === null ? null : { ...session, ...changes },
        );

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        expectNoNewTokens();
    });

    it('session ถูกเพิกถอนระหว่างรอ lock: ใช้ข้อมูลที่อ่านใหม่', async () => {
        tx.auth_sessions.findUnique
            .mockResolvedValueOnce({ ...session })
            .mockResolvedValueOnce({
                ...session,
                revoked_at: now,
            });

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        expectNoNewTokens();
    });

    it('token ถูกใช้ระหว่างรอ lock: เพิกถอน session ก่อนส่ง error', async () => {
        tx.refresh_tokens.findUnique
            .mockResolvedValueOnce({ ...record })
            .mockResolvedValueOnce({
                ...record,
                used_at: new Date(now.getTime() - 1_000),
            });

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        expect(tx.auth_sessions.update).toHaveBeenCalledTimes(1);
        expect(tx.auth_sessions.update).toHaveBeenCalledWith({
            where: { id: session.id },
            data: { revoked_at: now },
        });

        // ถ้า service throw ภายใน callback ค่านี้จะเป็น false
        expect(transactionCompleted).toBe(true);
        expectNoNewTokens();
    });

    it('token หมดอายุพอดี แต่ session ยังไม่หมด: ปฏิเสธ', async () => {
        tx.refresh_tokens.findUnique.mockResolvedValue({
            ...record,
            expires_at: now,
        });

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        expectNoNewTokens();
    });

    it('token หลังอ่านใหม่ชี้ไป session อื่น: ปฏิเสธ', async () => {
        tx.refresh_tokens.findUnique
            .mockResolvedValueOnce({ ...record })
            .mockResolvedValueOnce({
                ...record,
                session_id: 999n,
            });

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'INVALID_TOKEN',
        });

        expectNoNewTokens();
    });

    it.each([
        'PENDING_EMAIL',
        'SUSPENDED',
        'DISABLED',
    ])('บัญชี %s: ไม่ออก token ใหม่', async (status) => {
        tx.users.findUnique.mockResolvedValue({
            id: 10n,
            account_status: status,
        });

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 403,
            code: 'ACCOUNT_NOT_ACTIVE',
        });

        expectNoNewTokens();
    });

    it('ไม่พบบัญชี: ปฏิเสธและไม่ออก token ใหม่', async () => {
        tx.users.findUnique.mockResolvedValue(null);

        await expect(authService.refresh(oldToken)).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });

        expectNoNewTokens();
    });

    it('บันทึก token ใหม่ล้มเหลว: ไม่คืนผลสำเร็จหรือออก access token', async () => {
        const databaseError = new Error('Cannot save refresh token');

        tx.refresh_tokens.create.mockRejectedValue(databaseError);

        await expect(authService.refresh(oldToken)).rejects.toBe(
            databaseError,
        );

        expect(accessTokenService.signAccessToken).not.toHaveBeenCalled();
        expect(transactionCompleted).toBe(false);
    });
});