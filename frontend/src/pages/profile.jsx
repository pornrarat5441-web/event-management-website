import { Link } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';

export default function Profile() {
    const { user } = useAuth();

    return (
        <section aria-labelledby="profile-heading">
            <h1
                id="profile-heading"
                className="text-2xl font-semibold text-slate-900 sm:text-3xl"
            >
                โปรไฟล์ของฉัน
            </h1>

            <dl className="mt-6 max-w-2xl divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm sm:px-6">
                <div className="grid gap-1 py-5 sm:grid-cols-[9rem_1fr]">
                    <dt className="text-sm text-slate-600">ชื่อ–นามสกุล</dt>
                    <dd className="font-medium">
                        {user.firstName} {user.lastName}
                    </dd>
                </div>

                <div className="grid gap-1 py-5 sm:grid-cols-[9rem_1fr]">
                    <dt className="text-sm text-slate-600">อีเมล</dt>
                    <dd className="break-words">{user.email}</dd>
                </div>
            </dl>

            <Link
                to="/"
                className="mt-6 inline-block font-medium text-indigo-700 hover:underline"
            >
                กลับหน้าหลัก
            </Link>

        </section>
    );
}