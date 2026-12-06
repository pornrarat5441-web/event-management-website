import { useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { login } from '../api/authApi.js';
import { useAuth } from '../api/AuthProvider.jsx';

function getLoginDestination(returnTo, role) {
    const fallback = role === 'VENDOR' ? '/vendor-search-event' : '/';

    if (typeof returnTo !== 'string' || !returnTo.startsWith('/')) {
        return fallback;
    }

    try {
        const destination = new URL(returnTo, window.location.origin);
        if (destination.origin === window.location.origin && destination.pathname !== '/login') {
            const internalPath = destination.pathname + destination.search + destination.hash;
            if (!internalPath.startsWith('//')) return internalPath;
        }
    } catch {
        return fallback;
    }

    return fallback;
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

            const destination = getLoginDestination(state?.returnTo, session.user.role);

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
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <form
                className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-lg"
                onSubmit={handleSubmit}
            >
                <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex items-center gap-2 rounded px-2 py-1 text-sm font-medium text-slate-600 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600"
                >
                    <span aria-hidden="true">←</span>
                    ย้อนกลับ
                </button>

                <header className="text-center">
                    <h1 className="text-2xl font-bold text-slate-900">
                        เข้าสู่ระบบ
                    </h1>

                    {state?.message && (
                        <p
                            className="mt-3 text-sm text-indigo-700"
                            role="status"
                        >
                            {state.message}
                        </p>
                    )}
                </header>

                <label className="block text-sm font-medium text-slate-700">
                    อีเมล

                    <input
                        autoComplete="email"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                        name="email"
                        onChange={handleChange}
                        required
                        type="email"
                        value={formData.email}
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">
                    รหัสผ่าน

                    <input
                        autoComplete="current-password"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                        name="password"
                        onChange={handleChange}
                        required
                        type="password"
                        value={formData.password}
                    />
                </label>

                <p className="mt-2 text-right text-sm text-slate-500">
                    ลืมรหัสผ่าน?
                </p>

                {message && (
                    <p
                        className="text-sm text-red-600"
                        role="alert"
                    >
                        {message}
                    </p>
                )}

                <button
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isSubmitting}
                    type="submit"
                >
                    {isSubmitting
                        ? 'กำลังเข้าสู่ระบบ...'
                        : 'เข้าสู่ระบบ'}
                </button>
                            <Link to="/forgot-password" className="inline-block text-sm text-indigo-800 underline">
                    ลืมรหัสผ่าน
                </Link>

            </form>
        </main>
    );
}
