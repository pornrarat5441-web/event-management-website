import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export default function Login() {
    const navigate = useNavigate();
    const { state } = useLocation();
    const [formData, setFormData] = useState({
        email: '',
        password: '',
    });
    const [message, setMessage] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    function handleChange(event) {
        const { name, value } = event.target;
        setFormData((currentFormData) => ({
            ...currentFormData,
            [name]: value,
        }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setMessage('');
        setIsSubmitting(true);

        try {
            const response = await fetch(`${apiUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(formData),
            });
            const result = await response.json();

            if (!response.ok) {
                setMessage(result.message || result.error || 'เข้าสู่ระบบไม่สำเร็จ');
                return;
            }

            navigate('/home', {
                state: { message: 'เข้าสู่ระบบสำเร็จ' },
            });
        } catch (error) {
            console.error('Login request failed:', error);
            setMessage('เชื่อมต่อ Backend ไม่สำเร็จ');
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
                <header className="text-center">
                    <h1 className="text-2xl font-bold text-slate-900">เข้าสู่ระบบ</h1>
                    {state?.message && (
                        <p className="mt-3 text-sm text-indigo-700" role="status">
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

                {message && (
                    <p className="text-sm text-red-600" role="alert">
                        {message}
                    </p>
                )}

                <button
                    className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={isSubmitting}
                    type="submit"
                >
                    {isSubmitting ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
                </button>
            </form>
        </main>
    );
}
