//แยกตรวจสองส่วน:
// - Zod: หมวดว่าง หมวดซ้ำ และการส่ง role มาเองต้องไม่ผ่าน
// - Service: สร้างข้อมูลบัญชีและร้านครบ ส่ง OTP หลัง transaction สำเร็จ และจัดการกรณีผิดพลาดถูกต้อง
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { createAuthService } from '../src/auth/auth.service.js';
import { registerVendorSchema } from '../src/auth/auth.schemas.js';
import { hashPassword } from '../src/auth/password.js';
import { createEmailOtp } from '../src/auth/email-otp.js';

// จำลองเฉพาะการ hash และสร้าง OTP โดยคง exports อื่นไว้
vi.mock('../src/auth/password.js', async (importOriginal) => {
    const actual = await importOriginal();

    return {
        ...actual,
        hashPassword: vi.fn(),
    };
});

vi.mock('../src/auth/email-otp.js', async (importOriginal) => {
    const actual = await importOriginal();

    return {
        ...actual,
        createEmailOtp: vi.fn(),
    };
});

const input = {
    email: 'vendor@example.com',
    password: 'StrongPassword123!',
    firstName: 'Amy',
    lastName: 'Test',
    phone: null,
    shopName: 'Amy Cafe',
    categoryIds: ['2', '1'],
};

describe('Register Vendor: validation', () => {
    it('รับข้อมูลสมัครพร้อมหลายหมวดได้', () => {
        expect(registerVendorSchema.safeParse(input).success).toBe(true);
    });

    it('ปฏิเสธเมื่อไม่เลือกหมวด', () => {
        const result = registerVendorSchema.safeParse({
            ...input,
            categoryIds: [],
        });

        expect(result.success).toBe(false);
    });

    it('ปฏิเสธ ID หมวดที่ซ้ำกัน', () => {
        const result = registerVendorSchema.safeParse({
            ...input,
            categoryIds: ['1', '1'],
        });

        expect(result.success).toBe(false);
    });

    it('ปฏิเสธการส่ง role มาเอง', () => {
        const result = registerVendorSchema.safeParse({
            ...input,
            role: 'ORGANIZER',
        });

        expect(result.success).toBe(false);
    });
});

describe('Auth service: registerVendor', () => {
    let prisma;
    let tx;
    let mailer;
    let authService;
    let transactionCompleted;

    beforeEach(() => {
        vi.resetAllMocks();

        transactionCompleted = false;

        vi.mocked(hashPassword).mockResolvedValue('password-hash');

        vi.mocked(createEmailOtp).mockResolvedValue({
            otp: '012345',
            otpHash: 'otp-hash',
        });

        tx = {
            $queryRaw: vi.fn().mockResolvedValue([
                { id: 1n, is_active: true },
            ]),
            users: {
                create: vi.fn().mockResolvedValue({
                    id: 10n,
                    email: input.email,
                    role: 'VENDOR',
                    account_status: 'PENDING_EMAIL',
                }),
            },
            vendor_profiles: {
                create: vi.fn().mockResolvedValue({ id: 20n }),
            },
            vendor_profile_categories: {
                createMany: vi.fn().mockResolvedValue({ count: 2 }),
            },
            email_otps: {
                create: vi.fn().mockResolvedValue({ id: 30n }),
            },
        };

        prisma = {
            users: {
                findUnique: vi.fn().mockResolvedValue(null),
            },
            $transaction: vi.fn(async (callback) => {
                const result = await callback(tx);
                transactionCompleted = true;
                return result;
            }),
        };

        mailer = {
            sendVerificationOtp: vi.fn().mockImplementation(async () => {
                // ต้องเรียกส่งหลัง transaction callback สำเร็จ
                expect(transactionCompleted).toBe(true);
                return {};
            }),
        };

        authService = createAuthService({
            prisma,
            mailer,
            authConfig: {},
            accessTokenService: {},
            dummyPasswordHash: 'unused-in-these-tests',
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('สร้างบัญชี ร้าน หมวด และ OTP แล้วส่งอีเมลหลัง transaction', async () => {
        const result = await authService.registerVendor(input);

        expect(result).toEqual({
            userId: '10',
            email: input.email,
            role: 'VENDOR',
            accountStatus: 'PENDING_EMAIL',
        });

        expect(hashPassword).toHaveBeenCalledWith(input.password);

        expect(tx.users.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: {
                    email: input.email,
                    password_hash: 'password-hash',
                    first_name: input.firstName,
                    last_name: input.lastName,
                    phone: null,
                    role: 'VENDOR',
                    account_status: 'PENDING_EMAIL',
                },
            }),
        );

        expect(tx.vendor_profiles.create).toHaveBeenCalledWith({
            data: {
                user_id: 10n,
                shop_name: 'Amy Cafe',
            },
            select: { id: true },
        });

        expect(tx.vendor_profile_categories.createMany)
            .toHaveBeenCalledWith({
                data: [
                    {
                        vendor_profile_id: 20n,
                        vendor_category_id: 1n,
                    },
                    {
                        vendor_profile_id: 20n,
                        vendor_category_id: 2n,
                    },
                ],
            });

        expect(tx.email_otps.create).toHaveBeenCalledWith({
            data: {
                user_id: 10n,
                email: input.email,
                otp_hash: 'otp-hash',
                purpose: 'VERIFY_EMAIL',
                expires_at: expect.any(Date),
            },
        });

        expect(mailer.sendVerificationOtp).toHaveBeenCalledTimes(1);
        expect(mailer.sendVerificationOtp).toHaveBeenCalledWith({
            email: input.email,
            otp: '012345',
        });
    });

    it('อีเมลซ้ำ: ปฏิเสธก่อนสร้างข้อมูลหรือส่งอีเมล', async () => {
        prisma.users.findUnique.mockResolvedValue({ id: 99n });

        await expect(
            authService.registerVendor(input),
        ).rejects.toMatchObject({
            status: 409,
            code: 'EMAIL_ALREADY_EXISTS',
        });

        expect(hashPassword).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(mailer.sendVerificationOtp).not.toHaveBeenCalled();
    });

    it('query ไม่คืนหมวดที่ใช้ได้: ปฏิเสธก่อนสร้างบัญชี', async () => {
        tx.$queryRaw.mockResolvedValue([]);

        await expect(
            authService.registerVendor(input),
        ).rejects.toMatchObject({
            status: 422,
            code: 'VALIDATION_ERROR',
        });

        expect(tx.users.create).not.toHaveBeenCalled();
        expect(tx.vendor_profiles.create).not.toHaveBeenCalled();
        expect(mailer.sendVerificationOtp).not.toHaveBeenCalled();
        expect(transactionCompleted).toBe(false);
    });

    it('อีเมลชนกันตอนสร้าง users: แปลง P2002 เป็น EMAIL_ALREADY_EXISTS', async () => {
        tx.users.create.mockRejectedValue({ code: 'P2002' });

        await expect(
            authService.registerVendor(input),
        ).rejects.toMatchObject({
            status: 409,
            code: 'EMAIL_ALREADY_EXISTS',
        });

        expect(tx.vendor_profiles.create).not.toHaveBeenCalled();
        expect(mailer.sendVerificationOtp).not.toHaveBeenCalled();
        expect(transactionCompleted).toBe(false);
    });

    it('สร้างโปรไฟล์ร้านล้มเหลว: ส่ง error เดิมและไม่ส่ง OTP', async () => {
        const databaseError = new Error('Cannot create vendor profile');

        tx.vendor_profiles.create.mockRejectedValue(databaseError);

        await expect(
            authService.registerVendor(input),
        ).rejects.toBe(databaseError);

        expect(tx.vendor_profile_categories.createMany)
            .not.toHaveBeenCalled();
        expect(tx.email_otps.create).not.toHaveBeenCalled();
        expect(mailer.sendVerificationOtp).not.toHaveBeenCalled();
        expect(transactionCompleted).toBe(false);
    });

    it('บันทึก OTP ล้มเหลว: transaction ไม่จบสำเร็จและไม่ส่งอีเมล', async () => {
        const databaseError = new Error('Cannot save OTP');

        tx.email_otps.create.mockRejectedValue(databaseError);

        await expect(
            authService.registerVendor(input),
        ).rejects.toBe(databaseError);

        expect(mailer.sendVerificationOtp).not.toHaveBeenCalled();
        expect(transactionCompleted).toBe(false);
    });

    it('ส่งอีเมลล้มเหลวหลังสร้างบัญชี: ยังคืนผลสมัครสำเร็จ', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        mailer.sendVerificationOtp.mockRejectedValue(
            new Error('SMTP unavailable'),
        );

        await expect(
            authService.registerVendor(input),
        ).resolves.toEqual({
            userId: '10',
            email: input.email,
            role: 'VENDOR',
            accountStatus: 'PENDING_EMAIL',
        });

        expect(transactionCompleted).toBe(true);
        expect(tx.users.create).toHaveBeenCalledTimes(1);

        expect(console.error).toHaveBeenCalledWith({
            event: 'VERIFICATION_EMAIL_SEND_FAILED',
            userId: '10',
            errorCode: undefined,
            errorMessage: 'SMTP unavailable',
        });
    });
});