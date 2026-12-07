
import { useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { login } from '../api/authApi.js';
import { useAuth } from '../api/AuthProvider.jsx';

import '../styles/auth.css';

function getLoginDestination(returnTo, role) {
    const fallback =
        role === 'VENDOR' ? '/vendor-search-event' : '/';

    if (
        typeof returnTo !== 'string' ||
        !returnTo.startsWith('/')
    ) {
        return fallback;
    }

    try {
        const destination = new URL(
            returnTo,
            window.location.origin,
        );

        if (
            destination.origin === window.location.origin &&
            destination.pathname !== '/login'
        ) {
            const internalPath =
                destination.pathname +
                destination.search +
                destination.hash;

            if (!internalPath.startsWith('//')) {
                return internalPath;
            }
        }
    } catch {
        return fallback;
    }

    return fallback;
}

/* Presentation icons */

function AuthIcon({ name, className }) {
    return (
        <svg
            className={className}
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {name === 'mail' && (
                <>
                    <rect
                        x="3"
                        y="5"
                        width="18"
                        height="14"
                        rx="3"
                    />
                    <path d="m3 7 9 6 9-6" />
                </>
            )}

            {name === 'lock' && (
                <>
                    <rect
                        x="5"
                        y="10"
                        width="14"
                        height="11"
                        rx="3"
                    />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                    <path d="M12 14v3" />
                </>
            )}

            {name === 'eye' && (
                <>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                </>
            )}

            {name === 'eye-off' && (
                <>
                    <path d="m3 3 18 18" />
                    <path d="M10 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3 4" />
                    <path d="M6 6.5C3.5 8.5 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5-1.4" />
                </>
            )}

            {name === 'ticket' && (
                <>
                    <path d="M4 5h16a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6V7a2 2 0 0 1 2-2Z" />
                    <path
                        d="M15 6v12"
                        strokeDasharray="2 3"
                    />
                </>
            )}
        </svg>
    );
}

export default function Login() {
    const navigate = useNavigate();
    const { state } = useLocation();

    const { startSession } = useAuth();

    const [formData, setFormData] = useState({
        email: '',
        password: '',
    });

    const [message, setMessage] = useState('');
    const [isSubmitting, setIsSubmitting] =
        useState(false);

    const [showPassword, setShowPassword] =
        useState(false);

    function handleChange(event) {
        const { name, value } = event.target;

        setFormData((currentFormData) => ({
            ...currentFormData,
            [name]: value,
        }));
    }

    function handleBack() {
        if (window.history.state?.idx > 0) {
            navigate(-1);
            return;
        }

        navigate('/', {
            replace: true,
        });
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (isSubmitting) return;

        setMessage('');
        setIsSubmitting(true);

        try {
            const session = await login({
                email: formData.email
                    .trim()
                    .toLowerCase(),
                password: formData.password,
            });

            startSession(session);

            const destination = getLoginDestination(
                state?.returnTo,
                session.user.role,
            );

            navigate(destination, {
                replace: true,
                state: {
                    message: 'เข้าสู่ระบบสำเร็จ',
                },
            });
        } catch (error) {
            setMessage(
                error instanceof TypeError
                    ? 'เชื่อมต่อ Backend ไม่สำเร็จ กรุณาลองอีกครั้ง'
                    : error.message,
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className="eh-auth-page">

            {/* Navbar */}
            <header className="eh-auth-navbar">
                <div className="eh-auth-nav-inner">

                    <Link
                        to="/"
                        className="eh-auth-brand"
                    >
                        EventHub
                    </Link>

                    <nav
                        className="eh-auth-nav-links"
                        aria-label="เมนูหลัก"
                    >
                        <Link to="/">หน้าหลัก</Link>
                        <Link to="/events">ค้นหางาน</Link>
                        <Link to="/about">เกี่ยวกับ</Link>
                    </nav>

                    <Link
                        to="/register"
                        className="eh-auth-nav-register"
                    >
                        สมัครสมาชิก
                    </Link>

                </div>
            </header>

            {/* Login */}
            <main className="eh-auth-main">
                <form
                    className="eh-auth-card"
                    onSubmit={handleSubmit}
                    aria-labelledby="login-title"
                    aria-busy={isSubmitting}
                >

                    <button
                        type="button"
                        onClick={handleBack}
                        className="eh-auth-back"
                    >
                        <span aria-hidden="true">←</span>
                        ย้อนกลับ
                    </button>

                    <header className="eh-auth-heading">

                        <div className="eh-auth-symbol">
                            <AuthIcon name="ticket" />
                        </div>

                        <h1
                            id="login-title"
                            className="eh-auth-title"
                        >
                            ยินดีต้อนรับกลับมา
                        </h1>

                        <p className="eh-auth-description">
                            ค้นพบอีเวนต์ที่ใช่ แล้วออกไปเจอกัน
                        </p>

                    </header>

                    {state?.message && (
                        <p
                            className="eh-auth-status"
                            role="status"
                        >
                            {state.message}
                        </p>
                    )}

                    {/* Email */}
                    <div className="eh-auth-field">

                        <label
                            htmlFor="login-email"
                            className="eh-auth-label"
                        >
                            อีเมล
                        </label>

                        <div className="eh-auth-input-wrap">

                            <AuthIcon
                                name="mail"
                                className="eh-auth-input-icon"
                            />

                            <input
                                id="login-email"
                                autoComplete="email"
                                className="eh-auth-input"
                                name="email"
                                onChange={handleChange}
                                required
                                type="email"
                                placeholder="example@email.com"
                                value={formData.email}
                            />

                        </div>
                    </div>

                    {/* Password */}
                    <div className="eh-auth-field">

                        <label
                            htmlFor="login-password"
                            className="eh-auth-label"
                        >
                            รหัสผ่าน
                        </label>

                        <div className="eh-auth-input-wrap">

                            <AuthIcon
                                name="lock"
                                className="eh-auth-input-icon"
                            />

                            <input
                                id="login-password"
                                autoComplete="current-password"
                                className="eh-auth-input eh-auth-password"
                                name="password"
                                onChange={handleChange}
                                required
                                type={
                                    showPassword
                                        ? 'text'
                                        : 'password'
                                }
                                placeholder="กรอกรหัสผ่านของคุณ"
                                value={formData.password}
                            />

                            <button
                                type="button"
                                className="eh-auth-password-toggle"
                                onClick={() =>
                                    setShowPassword(
                                        (previous) => !previous,
                                    )
                                }
                                aria-label={
                                    showPassword
                                        ? 'ซ่อนรหัสผ่าน'
                                        : 'แสดงรหัสผ่าน'
                                }
                                aria-controls="login-password"
                            >
                                <AuthIcon
                                    name={
                                        showPassword
                                            ? 'eye-off'
                                            : 'eye'
                                    }
                                />
                            </button>

                        </div>
                    </div>

                    {/* Forgot password */}
                    <div className="eh-auth-forgot">
                        <Link
                            to="/forgot-password"
                            className="eh-auth-link"
                        >
                            ลืมรหัสผ่าน?
                        </Link>
                    </div>

                    {/* Error message */}
                    {message && (
                        <p
                            className="eh-auth-error"
                            role="alert"
                        >
                            {message}
                        </p>
                    )}

                    {/* Submit */}
                    <button
                        className="eh-auth-submit"
                        disabled={isSubmitting}
                        type="submit"
                    >
                        {isSubmitting
                            ? 'กำลังเข้าสู่ระบบ...'
                            : 'เข้าสู่ระบบ'}
                    </button>

                    <div
                        className="eh-auth-divider"
                        aria-hidden="true"
                    />

                    {/* Register */}
                    <p className="eh-auth-switch">
                        ยังไม่มีบัญชี?
                        <Link
                            to="/register"
                            className="eh-auth-link"
                        >
                            สมัครสมาชิก
                        </Link>
                    </p>

                </form>
            </main>

            {/* Footer */}
            <footer className="eh-auth-footer">
                <Link
                    to="/"
                    className="eh-auth-brand"
                >
                    EventHub
                </Link>
            </footer>

        </div>
    );
}
