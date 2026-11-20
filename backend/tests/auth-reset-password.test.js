//ตรวจว่ารหัสเปลี่ยนได้เฉพาะเมื่อ token ใช้งานได้ พร้อมทำเครื่องหมายว่าใช้ token แล้ว และสั่งเพิกถอน session ทุกอุปกรณ์ของบัญชีนั้น
//จุดที่ต่างจาก Logout: Logout ระบุ id ของ session เดียว ส่วน Reset Password ระบุ user_id เพื่อเพิกถอนทุก session ที่ยังใช้งานอยู่ของบัญชีนั้น โดยไม่กระทบบัญชีอื่น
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
import { hashPassword } from '../src/auth/password.js';

vi.mock('../src/auth/password.js', () => ({
    hashPassword: vi.fn(),
    verifyPassword: vi.fn(),
}));

describe('Auth service: resetPassword', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');

    const input = {
        token: 'a'.repeat(64),
        newPassword: 'NewStrongPassword123!',
    };

    let record;
    let tx;
    let prisma;
    let authService;
    let transactionCompleted;

    beforeEach(() => {
        vi.resetAllMocks();
        vi.useFakeTimers();
        vi.setSystemTime(now);

        transactionCompleted = false;

        record = {
            id: 200n,
            user_id: 10n,
            token_hash: createHash('sha256')
                .update(input.token)
                .digest('hex'),
            expires_at: new Date(now.getTime() + 60_000),
            used_at: null,
            invalidated_at: null,
        };

        tx = {
            $queryRaw: vi.fn().mockResolvedValue([{ id: 10n }]),
            users: {
                findUnique: vi.fn().mockResolvedValue({
                    id: 10n,
                    account_status: 'ACTIVE',
                }),
                update: vi.fn().mockResolvedValue({ id: 10n }),
            },
            password_reset_tokens: {
                findUnique: vi.fn().mockResolvedValue({ ...record }),
                update: vi.fn().mockResolvedValue({}),
                updateMany: vi.fn().mockResolvedValue({ count: 1 }),
            },
            auth_sessions: {
                updateMany: vi.fn().mockResolvedValue({ count: 2 }),
            },
        };

        prisma = {
            password_reset_tokens: {
                findUnique: vi.fn().mockResolvedValue({ ...record }),
            },
            $transaction: vi.fn(async (callback) => {
                const result = await callback(tx);
                transactionCompleted = true;
                return result;
            }),
        };

        vi.mocked(hashPassword).mockResolvedValue('new-password-hash');

        authService = createAuthService({
            prisma,
            mailer: {},
            authConfig: {},
            accessTokenService: {},
            dummyPasswordHash: 'unused-in-these-tests',
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    function expectNoWrites() {
        expect(tx.users.update).not.toHaveBeenCalled();
        expect(tx.password_reset_tokens.update).not.toHaveBeenCalled();
        expect(tx.password_reset_tokens.updateMany).not.toHaveBeenCalled();
        expect(tx.auth_sessions.updateMany).not.toHaveBeenCalled();
    }

    it('เปลี่ยนรหัส ใช้ token ยกเลิกลิงก์อื่น และเพิกถอนทุก session ของบัญชี', async () => {
        const result = await authService.resetPassword(input);

        expect(result).toEqual({
            message: 'Password has been reset. Please log in again.',
        });

        expect(prisma.password_reset_tokens.findUnique)
            .toHaveBeenCalledWith({
                where: { token_hash: record.token_hash },
            });

        expect(hashPassword).toHaveBeenCalledWith(input.newPassword);

        expect(tx.users.update).toHaveBeenCalledWith({
            where: { id: 10n },
            data: {
                password_hash: 'new-password-hash',
                updated_at: now,
            },
        });

        expect(tx.password_reset_tokens.update).toHaveBeenCalledWith({
            where: { id: record.id },
            data: { used_at: now },
        });

        expect(tx.password_reset_tokens.updateMany).toHaveBeenCalledWith({
            where: {
                user_id: 10n,
                used_at: null,
                invalidated_at: null,
            },
            data: { invalidated_at: now },
        });

        expect(tx.auth_sessions.updateMany).toHaveBeenCalledWith({
            where: {
                user_id: 10n,
                revoked_at: null,
            },
            data: { revoked_at: now },
        });

        expect(transactionCompleted).toBe(true);
    });

    it.each([
        undefined,
        '',
        'invalid-token',
    ])('รูปแบบ token ผิด (%s): ปฏิเสธก่อนอ่านฐานข้อมูล', async (token) => {
        await expect(
            authService.resetPassword({ ...input, token }),
        ).rejects.toMatchObject({
            status: 400,
            code: 'RESET_TOKEN_INVALID',
        });

        expect(prisma.password_reset_tokens.findUnique)
            .not.toHaveBeenCalled();
        expect(hashPassword).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoWrites();
    });

    it.each([
        ['ไม่พบ token', null],
        ['token ใช้แล้ว', { used_at: now }],
        ['token ถูกยกเลิก', { invalidated_at: now }],
        ['token หมดอายุพอดี', { expires_at: now }],
    ])('%s: ไม่เปลี่ยนรหัสผ่าน', async (_label, changes) => {
        prisma.password_reset_tokens.findUnique.mockResolvedValue(
            changes === null ? null : { ...record, ...changes },
        );

        await expect(
            authService.resetPassword(input),
        ).rejects.toMatchObject({
            status: 400,
            code: 'RESET_TOKEN_INVALID',
        });

        expect(hashPassword).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoWrites();
    });

    it('token ถูกใช้ระหว่างรอ lock: อ่านใหม่แล้วปฏิเสธ', async () => {
        tx.password_reset_tokens.findUnique.mockResolvedValue({
            ...record,
            used_at: now,
        });

        await expect(
            authService.resetPassword(input),
        ).rejects.toMatchObject({
            status: 400,
            code: 'RESET_TOKEN_INVALID',
        });

        expectNoWrites();
        expect(transactionCompleted).toBe(false);
    });

    it('บัญชีถูกระงับ: ไม่อนุญาตให้ reset แม้ token ยังใช้ได้', async () => {
        tx.users.findUnique.mockResolvedValue({
            id: 10n,
            account_status: 'SUSPENDED',
        });

        await expect(
            authService.resetPassword(input),
        ).rejects.toMatchObject({
            status: 400,
            code: 'RESET_TOKEN_INVALID',
        });

        expectNoWrites();
    });

    it('เพิกถอน session ล้มเหลว: transaction callback ต้องไม่จบสำเร็จ', async () => {
        const databaseError = new Error('Session revoke failed');

        tx.auth_sessions.updateMany.mockRejectedValue(databaseError);

        await expect(
            authService.resetPassword(input),
        ).rejects.toBe(databaseError);

        expect(transactionCompleted).toBe(false);
    });

    it('อ่าน token ล้มเหลว: ส่ง error เดิมต่อ ไม่ตีความว่า token ผิด', async () => {
        const databaseError = new Error('Database unavailable');

        prisma.password_reset_tokens.findUnique
            .mockRejectedValue(databaseError);

        await expect(
            authService.resetPassword(input),
        ).rejects.toBe(databaseError);

        expect(hashPassword).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoWrites();
    });
});