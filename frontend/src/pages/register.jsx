import { useState } from 'react';
import {
    Link,
    useNavigate,
} from 'react-router-dom';

const apiUrl =
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000';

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
    const [isSubmitting, setIsSubmitting] =
        useState(false);

    function handleChange(event) {
        const { name, value } = event.target;

        setFormData((currentFormData) => ({
            ...currentFormData,
            [name]: value,
        }));
    }

    const isPasswordMatch =
        formData.password ===
        formData.confirmPassword;

    async function handleSubmit(event) {
        event.preventDefault();

        if (isSubmitting) return;

        setError('');
        setMessage('');

        if (!isPasswordMatch) {
            setError(
                'รหัสผ่านและรหัสผ่านยืนยันไม่ตรงกัน',
            );
            return;
        }

        setIsSubmitting(true);

        try {
            const response = await fetch(
                `${apiUrl}/api/auth/register/visitor`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json',
                    },
                    body: JSON.stringify({
                        email: formData.email
                            .trim()
                            .toLowerCase(),

                        password:
                            formData.password,

                        firstName:
                            formData.firstName.trim(),

                        lastName:
                            formData.lastName.trim(),

                        phone:
                            formData.phone.trim() ||
                            null,
                    }),
                },
            );

            const data = await response
                .json()
                .catch(() => null);

            if (response.ok) {
                navigate('/verify-email', {
                    replace: true,
                    state: {
                        email: formData.email
                            .trim()
                            .toLowerCase(),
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

            setMessage(
                'เชื่อมต่อ Backend ไม่สำเร็จ',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main className="flex min-h-screen flex-col items-center justify-center bg-slate-100 px-4 py-10 ">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-xl space-y-5 rounded-2xl bg-white p-8 shadow-lg"
            >
                <header>
                    <h1 className="text-3xl font-bold text-slate-900">
                        สมัครสมาชิก
                    </h1>

                    <p className="mt-2 text-sm text-slate-600">
                        สมัครบัญชี Visitor เพื่อใช้งาน EventHub
                    </p>
                </header>

                <label className="block text-sm font-medium text-slate-700">Email
                    <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">Password
                    <input
                        type="password"
                        name="password"
                        autoComplete="new-password"
                        value={formData.password}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">ยืนยันรหัสผ่านอีกครั้ง
                    <input
                        type="password"
                        name="confirmPassword"
                        autoComplete="new-password"
                        value={
                            formData.confirmPassword
                        }
                        onChange={handleChange}
                        required
                        className={`mt-1 w-full rounded-lg border p-2 ${
                            formData.confirmPassword &&
                            !isPasswordMatch
                                ? 'border-red-500'
                                : 'border-slate-300'
                        }`}
                    />
                </label>

                {formData.confirmPassword &&
                    !isPasswordMatch && (
                        <p className="text-xs text-red-500">
                            รหัสผ่านยังไม่ตรงกัน
                        </p>
                    )}

                <label className="block text-sm font-medium text-slate-700">First name
                    <input
                        type="text"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">Last namedIte
                    <input
                        type="text"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
                    />
                </label>

                <label className="block text-sm font-medium text-slate-700">Phone number (optional)
                    <input
                        type="tel"
                        name="phone"
                        autoComplete="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        className="mt-1 w-full rounded-lg border border-slate-300 p-2"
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

                {message && (
                    <p
                        className="text-sm text-red-600"
                        role="alert"
                    >
                        {message}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {isSubmitting
                        ? 'กำลังสมัครสมาชิก…'
                        : 'สมัครสมาชิก'}
                </button>

                <p className="text-center text-sm text-slate-600">
                    มีบัญชีอยู่แล้ว?{' '}
                    <Link
                        to="/login"
                        className="font-medium text-indigo-700 underline"
                    >
                        เข้าสู่ระบบ
                    </Link>
                </p>
            </form>
            <p className="mt-4 text-center text-sm text-slate-600">
                    เปิดร้านค้ากับ EventHub?{' '}
                    <Link
                        to="/register/vendor"
                        className="font-medium text-indigo-700 underline"
                    >
                        สมัครบัญชีร้านค้า
                    </Link>
            </p>
        </main>
    );
}