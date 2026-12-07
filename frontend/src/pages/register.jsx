
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { apiUrl } from '../api/apiUrl.js';
import {
    AuthFormLayout,
    AuthFormField,
} from '../components/AuthFormLayout.jsx';

export default function VisitorRegister() {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        confirmPassword: '',
        firstName: '',
        lastName: '',
        phone: '',
    });

    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    function handleChange(event) {
        const { name, value } = event.target;

        setFormData((current) => ({
            ...current,
            [name]: value,
        }));
    }

    const isPasswordMatch =
        formData.password === formData.confirmPassword;

    async function handleSubmit(event) {
        event.preventDefault();

        if (isSubmitting) return;

        setError('');
        setMessage('');

        if (!isPasswordMatch) {
            setError('รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน');
            return;
        }

        setIsSubmitting(true);

        try {
            const response = await fetch(
                `${apiUrl}/api/auth/register/visitor`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        email: formData.email.trim().toLowerCase(),
                        password: formData.password,
                        firstName: formData.firstName.trim(),
                        lastName: formData.lastName.trim(),
                        phone: formData.phone.trim() || null,
                    }),
                },
            );

            const data = await response.json().catch(() => null);

            if (response.ok) {
                navigate('/verify-email', {
                    replace: true,
                    state: {
                        email: formData.email.trim().toLowerCase(),
                    },
                });

                return;
            }

            if (response.status === 429) {
                setMessage(
                    'ส่งคำขอสมัครสมาชิกบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
                );
                return;
            }

            setMessage(
                data?.message ||
                data?.error ||
                'สมัครสมาชิกไม่สำเร็จ กรุณาลองอีกครั้ง',
            );
        } catch (requestError) {
            console.error(
                'Registration request failed:',
                requestError,
            );

            setMessage('เชื่อมต่อ Backend ไม่สำเร็จ');
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <AuthFormLayout
            title="สมัครสมาชิก"
            description="เริ่มต้นค้นพบประสบการณ์ใหม่ ๆ กับ EventHub"
            icon="user"
            wide
            onSubmit={handleSubmit}
            busy={isSubmitting}
        >
            {/* ข้อมูลส่วนตัว */}
            <section
                className="eh-auth-section"
                aria-labelledby="personal-title"
            >
                <h2
                    id="personal-title"
                    className="eh-auth-section-title"
                >
                    ข้อมูลส่วนตัว
                </h2>

                <div className="eh-auth-field-grid">
                    <AuthFormField
                        label="ชื่อ"
                        name="firstName"
                        autoComplete="given-name"
                        placeholder="กรอกชื่อ"
                        value={formData.firstName}
                        onChange={handleChange}
                        required
                    />

                    <AuthFormField
                        label="นามสกุล"
                        name="lastName"
                        autoComplete="family-name"
                        placeholder="กรอกนามสกุล"
                        value={formData.lastName}
                        onChange={handleChange}
                        required
                    />
                </div>

                <AuthFormField
                    label="เบอร์โทรศัพท์ (ไม่บังคับ)"
                    name="phone"
                    type="tel"
                    icon="phone"
                    autoComplete="tel"
                    placeholder="08X XXX XXXX"
                    value={formData.phone}
                    onChange={handleChange}
                />
            </section>

            {/* ข้อมูลบัญชี */}
            <section
                className="eh-auth-section"
                aria-labelledby="account-title"
            >
                <h2
                    id="account-title"
                    className="eh-auth-section-title"
                >
                    ข้อมูลบัญชี
                </h2>

                <AuthFormField
                    label="อีเมล"
                    name="email"
                    type="email"
                    icon="mail"
                    autoComplete="email"
                    placeholder="example@email.com"
                    value={formData.email}
                    onChange={handleChange}
                    required
                />

                <AuthFormField
                    label="รหัสผ่าน"
                    name="password"
                    type="password"
                    icon="lock"
                    autoComplete="new-password"
                    placeholder="กรอกรหัสผ่าน"
                    value={formData.password}
                    onChange={handleChange}
                    required
                />

                <AuthFormField
                    label="ยืนยันรหัสผ่าน"
                    name="confirmPassword"
                    type="password"
                    icon="lock"
                    autoComplete="new-password"
                    placeholder="กรอกรหัสผ่านอีกครั้ง"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    required
                    invalid={Boolean(
                        formData.confirmPassword && !isPasswordMatch
                    )}
                    describedBy={
                        formData.confirmPassword && !isPasswordMatch
                            ? 'password-match-hint'
                            : undefined
                    }
                />

                {formData.confirmPassword && !isPasswordMatch && (
                    <p
                        id="password-match-hint"
                        className="eh-auth-field-hint"
                    >
                        รหัสผ่านยังไม่ตรงกัน
                    </p>
                )}
            </section>

            {/* Error messages */}
            {error && (
                <p className="eh-auth-error" role="alert">
                    {error}
                </p>
            )}

            {message && (
                <p className="eh-auth-error" role="alert">
                    {message}
                </p>
            )}

            {/* Submit */}
            <button
                type="submit"
                disabled={isSubmitting}
                className="eh-auth-submit"
            >
                {isSubmitting
                    ? 'กำลังสมัครสมาชิก…'
                    : 'สมัครสมาชิก'}
            </button>

            <div
                className="eh-auth-divider"
                aria-hidden="true"
            />

            <p className="eh-auth-switch">
                มีบัญชีอยู่แล้ว?{' '}
                <Link to="/login" className="eh-auth-link">
                    เข้าสู่ระบบ
                </Link>
            </p>

            {/* สมัครบัญชีร้านค้า */}
            <div className="eh-auth-role-switch">
                <p>สนใจเข้าร่วมอีเวนต์ในฐานะร้านค้า?</p>

                <Link
                    to="/register/vendor"
                    className="eh-auth-link"
                >
                    สมัครบัญชีร้านค้า →
                </Link>
            </div>
        </AuthFormLayout>
    );
}
