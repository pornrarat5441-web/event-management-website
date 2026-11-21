//รับหน้าที่ยิงคำขอ Login เพื่อให้หน้า login.jsx ดูแลเฉพาะฟอร์ม
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export async function login(credentials) {
    const response = await fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(credentials),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => null);

        switch (error?.error) {
            case 'INVALID_EMAIL_OR_PASSWORD':
                throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
            case 'ACCOUNT_NOT_ACTIVE':
                throw new Error('บัญชีนี้ยังไม่พร้อมใช้งาน กรุณาตรวจสอบสถานะบัญชี');
            case 'RATE_LIMITED':
                throw new Error('ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่');
            default:
                throw new Error('เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
        }
    }

    const { data } = await response.json();
    return data;
}