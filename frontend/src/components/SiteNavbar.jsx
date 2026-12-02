import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { logout } from '../api/authApi.js';
import { useAuth } from '../api/AuthProvider.jsx';

export default function SiteNavbar({ children, headerRef }) {
    const navigate = useNavigate();

    const {
        user,
        authStatus,
        isCheckingSession,
        sessionError,
        clearSession,
    } = useAuth();

    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState('');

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
                'ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง'
            );

        } finally {
            setIsLoggingOut(false);
        }
    }

    return (
        <header ref={headerRef} className="eh-nav">

            <div className="eh-nav-inner">

                {/* Logo */}
                <Link to="/" className="eh-brand">
                    EventHub
                </Link>

                {/* เมนูตรงกลาง */}
                <nav
                    aria-label="เมนูหลัก"
                    className="eh-nav-links"
                >
                    {children}
                </nav>

                {/* ส่วนบัญชีผู้ใช้ */}
                <div className="eh-account">

                    {isCheckingSession && (
                        <span role="status" className="text-sm">
                            กำลังตรวจสอบบัญชี…
                        </span>
                    )}

                    {!isCheckingSession &&
                        !sessionError &&
                        authStatus === 'unauthenticated' && (
                            <>
                                <Link to="/login">
                                    เข้าสู่ระบบ
                                </Link>

                                <Link
                                    to="/register"
                                    className="eh-primary"
                                >
                                    สมัครสมาชิก
                                </Link>
                            </>
                        )}

                    {!isCheckingSession &&
                        !sessionError &&
                        authStatus === 'authenticated' &&
                        user && (
                            <>
                                {user.role === 'VISITOR' ? (
                                    <Link
                                        to="/profile"
                                        aria-label={`โปรไฟล์ของ ${user.firstName}`}
                                    >
                                        {user.firstName}
                                    </Link>
                                ) : (
                                    <span>
                                        {user.firstName}
                                    </span>
                                )}

                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    disabled={isLoggingOut}
                                >
                                    {isLoggingOut
                                        ? 'กำลังออก…'
                                        : 'ออกจากระบบ'}
                                </button>
                            </>
                        )}

                </div>
            </div>

            {/* ข้อความแจ้งเตือน */}
            {!isCheckingSession && sessionError && (
                <p
                    role="alert"
                    className="eh-nav-inner text-sm text-red-700"
                >
                    {sessionError}
                </p>
            )}

            {logoutError && (
                <p
                    role="alert"
                    className="eh-nav-inner text-sm text-red-700"
                >
                    {logoutError}
                </p>
            )}

        </header>
    );
}