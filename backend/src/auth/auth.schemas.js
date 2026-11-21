//ตรวจข้อมูลสมัครและ Login ด้วย Zod ก่อนส่งไปทำงานกับฐานข้อมูล
import { Buffer } from 'node:buffer';
import { z } from 'zod';

const emailSchema = z.string()  //	ตัดช่องว่างหัวท้าย เปลี่ยนเป็นตัวเล็ก และตรวจรูปแบบ
    .trim()
    .toLowerCase()
    .max(255)
    .pipe(z.email());

const passwordInputSchema = z.string()     
    .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        { error: 'Password must not exceed 72 UTF-8 bytes' },
    );

export const newPasswordSchema = passwordInputSchema
    .refine(
        (value) => Array.from(value).length >= 12,          //  อย่างน้อย 12 ตัวอักษร ไม่เกิน 72 bytes มีตัวใหญ่ ตัวเล็ก และตัวเลข
        { error: 'Password must contain at least 12 characters' },
    )
    .refine(
        (value) => /[A-Z]/.test(value),
        { error: 'Password must contain an uppercase letter' },
    )
    .refine(
        (value) => /[a-z]/.test(value),
        { error: 'Password must contain a lowercase letter' },
    )
    .refine(
        (value) => /[0-9]/.test(value),
        { error: 'Password must contain a number' },
    );

const idSchema = z.string()
    .trim()
    .regex(/^[1-9][0-9]*$/)
    .refine(
        (value) => (
            /^[1-9][0-9]{0,18}$/.test(value)
            && BigInt(value) <= 9223372036854775807n
        ),
        { error: 'ID must be a positive PostgreSQL bigint' },
    );

const registerFields = {
    email: emailSchema,
    password: newPasswordSchema,
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(1).max(30)
        .nullable()
        .optional()
        .default(null),
};

export const registerVisitorSchema = z.strictObject({         //ปฏิเสธ field ที่ไม่ได้อนุญาต เช่น ผู้สมัครส่ง role: "ORGANIZER" มาเอง
    ...registerFields,
});

export const registerVendorSchema = z.strictObject({    //	ต้องมีชื่อร้านและ category ID 1–20 รายการ ไม่ซ้ำ
    ...registerFields,
    shopName: z.string().trim().min(1).max(200),
    categoryIds: z.array(idSchema)
        .min(1)
        .max(20)
        .refine(
            (ids) => new Set(ids).size === ids.length,
            { error: 'Category IDs must not contain duplicates' },
        ),
});

export const loginSchema = z.strictObject({
    email: emailSchema,
    password: passwordInputSchema,
});


export const verifyEmailSchema = z.strictObject({            //	ยืนยันอีเมลด้วย OTP 6 หลัก
    email: emailSchema,
    otp: z.string().regex(/^[0-9]{6}$/, {
        error: 'OTP must contain exactly 6 digits',
    }),
});


export const resendVerificationOtpSchema = z.strictObject({       //	ขอ OTP ใหม่
    email: emailSchema,
});

export const forgotPasswordSchema = z.strictObject({             //	ขออีเมลตั้งรหัสผ่านใหม่
    email: emailSchema,
});

export const resetPasswordSchema = z.strictObject({             //	ส่ง reset token และรหัสผ่านใหม่
    token: z.string().regex(/^[a-f0-9]{64}$/, {
        error: 'Invalid reset token format',                    //  reset token เราจะสร้างเป็นข้อความสุ่ม hexadecimal 64 ตัวอักษรให้ตรงกับ validation นี้ 
    }),                                                            //     ส่วน OTP ต้องเป็น string เพื่อเก็บเลขศูนย์นำหน้า เช่น "012345" ได้
    newPassword: newPasswordSchema,
});

export const emptyBodySchema = z.strictObject({});               //	Refresh/Logout ที่รับ body {}
