
import { useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { apiUrl } from '../api/apiUrl.js';
import { resendVerificationOtp } from '../api/authApi.js';
import {
    AuthFormLayout,
    AuthFormField,
} from '../components/AuthFormLayout.jsx';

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
                    message: 'ยืนยันอีเมลสำเร็จ เข้าสู่ระบบได้เลย',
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
            const status = await resendVerificationOtp(email);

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
        <AuthFormLayout
            title="ยืนยันอีเมล"
            description="กรอกอีเมลที่ใช้สมัครและรหัส OTP 6 หลักจากอีเมล"
            icon="shield"
            backTo="/login"
            backLabel="ไปหน้าเข้าสู่ระบบ"
            onSubmit={handleSubmit}
            busy={isSubmitting || isResending}
        >
            <AuthFormField
                label="อีเมล"
                name="email"
                type="email"
                icon="mail"
                autoComplete="email"
                placeholder="example@email.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
            />

            {/* OTP */}
            <div className="eh-auth-field">
                <label
                    htmlFor="auth-otp"
                    className="eh-auth-label"
                >
                    รหัส OTP
                </label>

                <input
                    id="auth-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={otp}
                    onChange={(event) => setOtp(event.target.value)}
                    className="eh-auth-input eh-auth-otp-input"
                    placeholder="000000"
                    required
                />
            </div>

            {error && (
                <p className="eh-auth-error" role="alert">
                    {error}
                </p>
            )}

            {/* Verify */}
            <button
                type="submit"
                disabled={isSubmitting || isResending}
                className="eh-auth-submit"
            >
                {isSubmitting
                    ? 'กำลังยืนยัน…'
                    : 'ยืนยันอีเมล'}
            </button>

            {/* Resend */}
            <button
                type="button"
                onClick={handleResend}
                disabled={isSubmitting || isResending}
                className="eh-auth-secondary-button"
            >
                {isResending
                    ? 'กำลังส่ง…'
                    : 'ส่ง OTP ใหม่'}
            </button>

            {resendMessage && (
                <p
                    className="eh-auth-status eh-auth-resend-status"
                    role="status"
                >
                    {resendMessage}
                </p>
            )}

            <Link
                to="/login"
                className="eh-auth-link eh-auth-verify-login"
            >
                ไปหน้าเข้าสู่ระบบ
            </Link>
        </AuthFormLayout>
    );
}
