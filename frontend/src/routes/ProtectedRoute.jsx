import {
    Navigate,
    useLocation,
} from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';

export default function ProtectedRoute({ children, role }) {
    const location = useLocation();

    const {
        user,
        authStatus,
        sessionError,
    } = useAuth();

    if (authStatus === 'checking') {
        return (
            <p role="status">
                กำลังตรวจสอบสถานะเข้าสู่ระบบ…
            </p>
        );
    }

    if (sessionError) {
        return (
            <p role="alert">
                {sessionError}
            </p>
        );
    }

    if (authStatus === 'unauthenticated') {
        return (
            <Navigate
                to="/login"
                replace
                state={{
                    returnTo: `${location.pathname}${location.search}${location.hash}`,
                }}
            />
        );
    }

    if (role && user?.role !== role) {
        return (
            <p role="alert">
                บัญชีนี้ไม่มีสิทธิ์เข้าถึงหน้านี้
            </p>
        );
    }

    return children;
}