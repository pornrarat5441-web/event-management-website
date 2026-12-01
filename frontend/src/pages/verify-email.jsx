import { useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { resendVerificationOtp } from '../api/authApi.js';

const apiUrl =
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000';

export default function VerifyEmail() {
    const { state } = useLocation();
    const navigate = useNavigate();

    const [email, setEmail] = useState(state?.email ?? '');
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [isResending, setIsResending] = useState(false);
    const [resendMessage, setResendMessage] = useState('');

    async function handleSubmit(event) {
        event.preventDefault();

        if (isSubmitting || isResending) return;

        setError('');
        setResendMessage('');
        setIsSubmitting(true);

        try {
            const response = await fetch(
                `${apiUrl}/api/auth/verify-email`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        email: email.trim().toLowerCase(),
                        otp,
                    }),
                },
            );

            if (!response.ok) {
                if (response.status === 429) {
                    setError(
                        'ลองยืนยันหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่',
                    );
                } else if (response.status >= 500) {
                    setError(
                        'ระบบยืนยันอีเมลขัดข้อง กรุณาลองอีกครั้ง',
                    );
                } else {
                    setError(
                        'ยืนยันอีเมลไม่สำเร็จ กรุณาตรวจสอบอีเมลและรหัส OTP',
                    );
                }

                return;
            }

            navigate('/login', {
                replace: true,
                state: {
                    message:
                        'ยืนยันอีเมลสำเร็จ เข้าสู่ระบบได้เลย',
                },
            });
        } catch {
            setError(
                'เชื่อมต่อ Backend ไม่สำเร็จ กรุณาลองอีกครั้ง',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleResend(event) {
        if (isSubmitting || isResending) return;

        const emailInput =
            event.currentTarget.form.elements.namedItem('email');

        if (!emailInput.reportValidity()) return;

        setError('');
        setResendMessage('');
        setIsResending(true);

        try {
            const status =
                await resendVerificationOtp(email);

            if (status === 200) {
                setResendMessage(
                    'รับคำขอแล้ว กรุณาตรวจสอบอีเมลสำหรับรหัส OTP ล่าสุด',
                );
            } else if (status === 429) {
                setError(
                    'ขอรหัสบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
                );
            } else {
                setError(
                    'ขอรหัสใหม่ไม่สำเร็จ กรุณาลองอีกครั้ง',
                );
            }
        } catch {
            setError(
                'เชื่อมต่อ Backend ไม่สำเร็จ กรุณาลองอีกครั้ง',
            );
        } finally {
            setIsResending(false);
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <form
                className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-lg"
                onSubmit={handleSubmit}
            >
                <header>
                    <h1 className="text-2xl font-bold text-slate-900">
                        ยืนยันอีเมล
                    </h1>

                    <p className="mt-2 text-sm text-slate-600">
                        กรอกอีเมลที่ใช้สมัครและรหัส OTP 6 หลักจากอีเมล
                    </p>
                </header>

                <label className="block text-sm font-medium text-slate-700">
                    อีเมล

                    <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) =>
                            setEmail(event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                        required
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    รหัส OTP

                    <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={otp}
                        onChange={(event) =>
                            setOtp(event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                        required
                    />
                </label>

                {error && (
                    <p
                        className="text-sm text-red-600"
                        role="alert"
                    >
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={
                        isSubmitting || isResending
                    }
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                    {isSubmitting
                        ? 'กำลังยืนยัน…'
                        : 'ยืนยันอีเมล'}
                </button>

                <button
                    type="button"
                    onClick={handleResend}
                    disabled={
                        isSubmitting || isResending
                    }
                    className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-indigo-700 disabled:opacity-60"
                >
                    {isResending
                        ? 'กำลังส่ง…'
                        : 'ส่ง OTP ใหม่'}
                </button>

                {resendMessage && (
                    <p
                        className="text-sm text-slate-600"
                        role="status"
                    >
                        {resendMessage}
                    </p>
                )}

                <Link
                    className="block text-center text-sm text-indigo-700"
                    to="/login"
                >
                    ไปหน้าเข้าสู่ระบบ
                </Link>
            </form>
        </main>
    );
}