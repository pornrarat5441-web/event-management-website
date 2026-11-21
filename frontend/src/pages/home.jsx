import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';

export default function Home() {
    const { state } = useLocation();
    const { user } = useAuth();

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <section className="w-full max-w-xl rounded-2xl bg-white p-8 text-center shadow-lg">
                <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                    EventHub
                </p>

                <h1 className="mt-3 text-3xl font-bold text-slate-900">
                    หน้าหลัก
                </h1>

                {user && (
                    <p className="mt-3 text-lg font-medium text-slate-800">
                        สวัสดี คุณ{user.firstName} {user.lastName}
                    </p>
                )}

                {state?.message && (
                    <p className="mt-4 text-sm text-indigo-700" role="status">
                        {state.message}
                    </p>
                )}

                {!user && (    //ปุ่มเข้าสู่ระบบและสมัครสมาชิกแสดงเฉพาะตอนที่ยังไม่มีผู้ใช้
                    <nav className="mt-8 flex justify-center gap-4">
                        <Link
                            className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
                            to="/login"
                        >
                            เข้าสู่ระบบ
                        </Link>
                        <Link
                            className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                            to="/register"
                        >
                            สมัครสมาชิก
                        </Link>
                    </nav>
                )}
            </section>
        </main>
    );
}
