import { Link } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';

export default function Profile() {
    const { user } = useAuth();

    return (
        <main className="mx-auto max-w-xl px-4 py-8">
            <h1 className="text-2xl font-bold">โปรไฟล์ของฉัน</h1>
            <p className="mt-4">{user.firstName} {user.lastName}</p>
            <p className="mt-1 text-slate-600">{user.email}</p>
            <Link className="mt-6 inline-block text-indigo-700" to="/home">
                กลับหน้าหลัก
            </Link>
        </main>
    );
}