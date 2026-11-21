//ตรวจทั้งการอนุญาต การปฏิเสธ และการไม่เชื่อบทบาทที่ผู้ใช้ส่งมาเอง
import { describe, expect, it, vi } from 'vitest';
import { requireRole } from '../src/middleware/require-role.js';

function runMiddleware(middleware, req) {
    const next = vi.fn();
    let error;

    try {
        middleware(req, {}, next);
    } catch (caught) {
        error = caught;
    }

    return { next, error };
}

describe('requireRole', () => {
    it.each(['VISITOR', 'VENDOR', 'ORGANIZER'])(
        'อนุญาตเมื่อบทบาทตรง: %s',
        (role) => {
            const { next, error } = runMiddleware(
                requireRole(role),
                { auth: { user: { role } } },
            );

            expect(error).toBeUndefined();
            expect(next).toHaveBeenCalledTimes(1);
            expect(next).toHaveBeenCalledWith();
        },
    );

    it.each(['VENDOR', 'ORGANIZER'])(
        'รองรับ route ที่อนุญาตหลายบทบาท: %s',
        (role) => {
            const { next, error } = runMiddleware(
                requireRole('VENDOR', 'ORGANIZER'),
                { auth: { user: { role } } },
            );

            expect(error).toBeUndefined();
            expect(next).toHaveBeenCalledTimes(1);
        },
    );

    it('ปฏิเสธบทบาทที่ไม่ได้รับอนุญาต', () => {
        const { next, error } = runMiddleware(
            requireRole('ORGANIZER'),
            { auth: { user: { role: 'VENDOR' } } },
        );

        expect(error).toMatchObject({
            status: 403,
            code: 'FORBIDDEN',
        });
        expect(next).not.toHaveBeenCalled();
    });

    it.each([
        {},
        { auth: {} },
        { auth: { user: null } },
    ])('ปฏิเสธเมื่อไม่มีผู้ใช้ที่ผ่านการตรวจตัวตน: %j', (req) => {
        const { next, error } = runMiddleware(
            requireRole('VENDOR'),
            req,
        );

        expect(error).toMatchObject({
            status: 401,
            code: 'AUTH_REQUIRED',
        });
        expect(next).not.toHaveBeenCalled();
    });

    it.each([undefined, 'ADMIN', 'vendor'])(
        'ปฏิเสธเมื่อบทบาทในข้อมูลผู้ใช้ไม่ถูกต้อง: %s',
        (role) => {
            const { next, error } = runMiddleware(
                requireRole('VENDOR'),
                { auth: { user: { role } } },
            );

            expect(error).toMatchObject({
                status: 403,
                code: 'FORBIDDEN',
            });
            expect(next).not.toHaveBeenCalled();
        },
    );

    it('ไม่ใช้ role ที่ผู้ใช้ส่งผ่าน body หรือ query', () => {
        const { next, error } = runMiddleware(
            requireRole('ORGANIZER'),
            {
                auth: { user: { role: 'VISITOR' } },
                body: { role: 'ORGANIZER' },
                query: { role: 'ORGANIZER' },
            },
        );

        expect(error).toMatchObject({
            status: 403,
            code: 'FORBIDDEN',
        });
        expect(next).not.toHaveBeenCalled();
    });

    it('แจ้งข้อผิดพลาดเมื่อไม่ได้กำหนดบทบาทให้ route', () => {
        expect(() => requireRole()).toThrow(TypeError);
    });

    it('แจ้งข้อผิดพลาดเมื่อกำหนดบทบาทที่ระบบไม่มี', () => {
        expect(() => requireRole('VENDOR', 'ADMIN')).toThrow(TypeError);
    });
});