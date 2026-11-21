//ตรวจว่าเพิกถอนเฉพาะ session ปัจจุบัน และ access token ของ session นั้นใช้ต่อไม่ได้
//กรณี Logout ซ้ำควรจบได้ตามปกติ เช่น ผู้ใช้กดออกจากระบบซ้ำ หรือเบราว์เซอร์ส่งคำขอซ้ำ โดยไม่จำเป็นต้องคืน error
//ชุดนี้ตรวจ service กับฐานข้อมูลจำลอง รวมถึงเรียกตรวจ access token อีกครั้งหลัง Logout แต่ยังไม่ตรวจการล้าง cookie ผ่าน HTTP และยังไม่ได้รันในโปรเจกต์เธอ เมื่อผ่านแล้วเราจะต่อ Reset Password และการเพิกถอน session ทุกอุปกรณ์
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthService } from '../src/auth/auth.service.js';

describe('Auth service: logout', () => {
    const token = 'a'.repeat(64);

    let prisma;
    let authService;
    let session;

    beforeEach(() => {
        session = {
            id: 100n,
            user_id: 10n,
            expires_at: new Date(Date.now() + 60_000),
            revoked_at: null,
        };

        prisma = {
            refresh_tokens: {
                findUnique: vi.fn().mockResolvedValue({
                    session_id: session.id,
                }),
            },
            auth_sessions: {
                findUnique: vi.fn().mockImplementation(async () => ({
                    ...session,
                })),
                updateMany: vi.fn().mockImplementation(
                    async ({ where, data }) => {
                        if (
                            where.id === session.id
                            && session.revoked_at === null
                        ) {
                            session.revoked_at = data.revoked_at;
                            return { count: 1 };
                        }

                        return { count: 0 };
                    },
                ),
            },
            users: {
                findUnique: vi.fn().mockResolvedValue({
                    id: 10n,
                    email: 'vendor@example.com',
                    first_name: 'Amy',
                    last_name: 'Test',
                    phone: null,
                    role: 'VENDOR',
                    account_status: 'ACTIVE',
                }),
            },
        };

        authService = createAuthService({
            prisma,
            mailer: {},
            authConfig: {},
            accessTokenService: {
                verifyAccessToken: vi.fn().mockReturnValue({
                    userId: '10',
                    sessionId: '100',
                }),
            },
            dummyPasswordHash: 'unused-in-these-tests',
        });
    });

    it.each([
        undefined,
        null,
        '',
        'invalid-token',
    ])('ไม่มี token หรือรูปแบบผิด (%s): จบได้โดยไม่แตะฐานข้อมูล', async (value) => {
        await expect(authService.logout(value)).resolves.toBeUndefined();

        expect(prisma.refresh_tokens.findUnique).not.toHaveBeenCalled();
        expect(prisma.auth_sessions.updateMany).not.toHaveBeenCalled();
    });

    it('ไม่พบ token ในฐานข้อมูล: จบได้โดยไม่เพิกถอน session อื่น', async () => {
        prisma.refresh_tokens.findUnique.mockResolvedValue(null);

        await expect(authService.logout(token)).resolves.toBeUndefined();

        expect(prisma.auth_sessions.updateMany).not.toHaveBeenCalled();
    });

    it('ค้นหาด้วย hash และเพิกถอนเฉพาะ session ที่ตรงกับ token', async () => {
        await expect(authService.logout(token)).resolves.toBeUndefined();

        const tokenHash = createHash('sha256')
            .update(token)
            .digest('hex');

        expect(prisma.refresh_tokens.findUnique).toHaveBeenCalledWith({
            where: {
                token_hash: tokenHash,
            },
            select: {
                session_id: true,
            },
        });

        expect(prisma.auth_sessions.updateMany).toHaveBeenCalledTimes(1);
        expect(prisma.auth_sessions.updateMany).toHaveBeenCalledWith({
            where: {
                id: 100n,
                revoked_at: null,
            },
            data: {
                revoked_at: expect.any(Date),
            },
        });

        expect(session.revoked_at).toBeInstanceOf(Date);
    });

    it('Logout ซ้ำ: ไม่เกิด error และไม่เปลี่ยนเวลาเพิกถอนเดิม', async () => {
        await authService.logout(token);

        const firstRevokedAt = session.revoked_at;

        await expect(authService.logout(token)).resolves.toBeUndefined();

        expect(session.revoked_at).toBe(firstRevokedAt);
    });

    it('access token ใช้ได้ก่อน Logout แต่ถูกปฏิเสธหลัง Logout', async () => {
        await expect(
            authService.authenticateAccessToken('existing-access-token'),
        ).resolves.toMatchObject({
            sessionId: '100',
            user: {
                id: '10',
                accountStatus: 'ACTIVE',
            },
        });

        await authService.logout(token);

        await expect(
            authService.authenticateAccessToken('existing-access-token'),
        ).rejects.toMatchObject({
            status: 401,
            code: 'SESSION_EXPIRED',
        });
    });

    it('ค้นหา token ไม่สำเร็จ: ส่ง error ต่อโดยไม่เพิกถอน session', async () => {
        const databaseError = new Error('Token lookup failed');

        prisma.refresh_tokens.findUnique.mockRejectedValue(databaseError);

        await expect(authService.logout(token)).rejects.toBe(databaseError);

        expect(prisma.auth_sessions.updateMany).not.toHaveBeenCalled();
    });

    it('เพิกถอน session ไม่สำเร็จ: ส่ง error ต่อ ไม่รายงานว่าสำเร็จ', async () => {
        const databaseError = new Error('Session revoke failed');

        prisma.auth_sessions.updateMany.mockRejectedValue(databaseError);

        await expect(authService.logout(token)).rejects.toBe(databaseError);

        expect(session.revoked_at).toBeNull();
    });
});