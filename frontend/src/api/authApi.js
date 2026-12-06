// รับหน้าที่ยิงคำขอ Login เพื่อให้หน้า login.jsx ดูแลเฉพาะฟอร์ม
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

let cookieOperation = Promise.resolve();

function withAuthCookieLock(operation) {
    // ทุกแท็บที่ใช้ cookie ร่วมกันต้องรอ Set-Cookie จากคำขอก่อนหน้า
    if (navigator.locks) {
        return navigator.locks.request('eventhub-auth-cookie', operation);
    }

    // Browser ที่ไม่มี Web Locks ยังคงจัดคิวคำขอภายในแท็บเดียว
    const pending = cookieOperation.then(operation);
    cookieOperation = pending.catch(() => {});
    return pending;
}

export async function login(credentials) {
    const response = await withAuthCookieLock(() => fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(credentials),
    }));

    if (!response.ok) {
        const error = await response.json().catch(() => null);

        switch (error?.error) {
            case 'INVALID_EMAIL_OR_PASSWORD':
                throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง');

            case 'ACCOUNT_NOT_ACTIVE':
                throw new Error(
                    'บัญชีนี้ยังไม่พร้อมใช้งาน กรุณาตรวจสอบสถานะบัญชี',
                );

            case 'RATE_LIMITED':
                throw new Error(
                    'ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่',
                );

            default:
                throw new Error(
                    'เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง',
                );
        }
    }

    const { data } = await response.json();

    return data;
}

// เวลา reload หน้าเว็บ React จะไม่มี accessToken ใน memory แล้ว
// ป้องกันการยิง refresh พร้อมกันหลายคำขอ
let restoreRequest;

export function restoreSession() {
    if (!restoreRequest) {
        restoreRequest = withAuthCookieLock(loadSession).finally(() => {
            restoreRequest = undefined;
        });
    }

    // ถ้ามีหลายส่วนของ React เรียก restore พร้อมกัน
    // จะใช้ Promise เดียวกัน ไม่ยิง /refresh ซ้ำ
    return restoreRequest;
}

async function loadSession() {
    const refreshResponse = await fetch(
        `${apiUrl}/api/auth/refresh`,
        {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
        },
    );

    if (refreshResponse.status === 401) {
        return null;
    }

    if (!refreshResponse.ok) {
        throw new Error('กู้สถานะเข้าสู่ระบบไม่สำเร็จ');
    }

    const {
        data: { accessToken },
    } = await refreshResponse.json();

    const meResponse = await fetch(`${apiUrl}/api/auth/me`, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (meResponse.status === 401) {
        return null;
    }

    if (!meResponse.ok) {
        throw new Error('โหลดข้อมูลบัญชีไม่สำเร็จ');
    }

    const { data: user } = await meResponse.json();

    return {
        user,
        accessToken,
    };
}

// ออกจากระบบ
export async function logout() {
    const response = await withAuthCookieLock(() => fetch(`${apiUrl}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
    }));

    if (!response.ok) {
        throw new Error(`Logout failed: ${response.status}`);
    }
}

export async function resendVerificationOtp(email) {
    const response = await fetch(`${apiUrl}/api/auth/resend-verification-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });

    return response.status;
}

export async function registerVendor(formData) {
    const response = await fetch(`${apiUrl}/api/auth/register/vendor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: formData.email.trim().toLowerCase(),
            password: formData.password,
            firstName: formData.firstName.trim(),
            lastName: formData.lastName.trim(),
            phone: formData.phone?.trim() || null,
            shopName: formData.shopName.trim(),
            categoryIds: formData.categoryIds, //ใช้ ID แบบ string จากหมวดที่ผู้ใช้เลือก
        }),
    });

    return response;
}

export async function requestPasswordRecovery(action, payload, signal) {
    const response = await fetch(`${apiUrl}/api/auth/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'omit', cache: 'no-store', body: JSON.stringify(payload), signal,
    });
    if (response.ok) return;
    const body = await response.json().catch(() => null);
    const error = new Error(response.status === 429 ? 'ส่งคำขอถี่เกินไป กรุณารอสักครู่'
        : body?.error === 'RESET_TOKEN_INVALID' ? 'ลิงก์หมดอายุหรือถูกใช้แล้ว กรุณาขอลิงก์ใหม่'
        : response.status === 422 ? 'กรุณาตรวจสอบข้อมูลที่กรอก'
        : 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง');
    error.code = body?.error;
    throw error;
}
