import { useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { logout } from '../api/authApi.js';
import { useAuth } from '../api/AuthProvider.jsx';

export default function Home() {
    const { state } = useLocation();
    const navigate = useNavigate();

    const {
        user,
        authStatus,
        isCheckingSession,
        sessionError,
        clearSession,
    } = useAuth();

    const [isLoggingOut, setIsLoggingOut] =
        useState(false);

    const [logoutError, setLogoutError] =
        useState('');

    async function handleLogout() {
        if (isLoggingOut) return;

        setIsLoggingOut(true);
        setLogoutError('');

        try {
            await logout();

            clearSession();

            navigate('/', {
                replace: true,
            });
        } catch {
            setLogoutError(
                'ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง',
            );
        } finally {
            setIsLoggingOut(false);
        }
    }

    return (
        <main className="min-h-screen bg-slate-100">
            <header className="border-b bg-white">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
                    <Link
                        to="/"
                        className="text-xl font-bold text-indigo-700"
                    >
                        EventHub
                    </Link>

                    {authStatus === 'unauthenticated' &&
                        !isCheckingSession &&
                        !sessionError && (
                            <nav className="flex items-center gap-3">
                                <Link
                                    to="/login"
                                    className="rounded-lg px-4 py-2 font-medium text-slate-700 hover:bg-slate-100"
                                >
                                    เข้าสู่ระบบ
                                </Link>

                                <Link
                                    to="/register"
                                    className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
                                >
                                    สมัครสมาชิก
                                </Link>
                            </nav>
                        )}

                    {authStatus === 'authenticated' &&
                        user && (
                            <nav className="flex items-center gap-3">
                                {user.role === 'VISITOR' && (
                                    <Link
                                        to="/profile"
                                        className="font-medium text-indigo-700"
                                    >
                                        โปรไฟล์
                                    </Link>
                                )}

                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    disabled={isLoggingOut}
                                    className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {isLoggingOut
                                        ? 'กำลังออกจากระบบ…'
                                        : 'ออกจากระบบ'}
                                </button>
                            </nav>
                        )}
                </div>
            </header>

            <section className="mx-auto flex max-w-6xl justify-center px-4 py-20">
                <div className="w-full max-w-xl rounded-2xl bg-white p-8 text-center shadow-lg">
                    <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        EventHub
                    </p>

                    <h1 className="mt-3 text-3xl font-bold text-slate-900">
                        หน้าหลัก
                    </h1>

                    <p className="mt-3 text-slate-600">
                        ค้นหาและเข้าร่วมอีเวนต์ที่คุณสนใจ
                    </p>

                    {isCheckingSession && (
                        <p
                            className="mt-5 text-sm text-slate-600"
                            role="status"
                        >
                            กำลังตรวจสอบสถานะเข้าสู่ระบบ…
                        </p>
                    )}

                    {!isCheckingSession &&
                        sessionError && (
                            <p
                                className="mt-5 text-sm text-red-600"
                                role="alert"
                            >
                                {sessionError}
                            </p>
                        )}

                    {!isCheckingSession &&
                        !sessionError &&
                        user && (
                            <p className="mt-5 text-lg font-medium text-slate-800">
                                สวัสดี คุณ
                                {user.firstName}{' '}
                                {user.lastName}
                            </p>
                        )}

                    {user && state?.message && (
                        <p
                            className="mt-4 text-sm text-indigo-700"
                            role="status"
                        >
                            {state.message}
                        </p>
                    )}

                    {logoutError && (
                        <p
                            className="mt-4 text-sm text-red-600"
                            role="alert"
                        >
                            {logoutError}
                        </p>
                    )}
                </div>
            </section>
        </main>
    );
}