import { startTransition, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { logout } from '../api/authApi.js';
import { useAuth } from '../api/AuthProvider.jsx';

import NotificationCenter from './NotificationCenter.jsx';
import './SiteNavbar.css';

export default function SiteNavbar({ children, headerRef, className = '', vendorProfileId, publicDesign = false, searchAction }) {
    const navigate = useNavigate();

    const {
        user,
        authStatus,
        isCheckingSession,
        sessionError,
        completeLogout,
    } = useAuth();

    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState('');

    const [isAccountOpen, setIsAccountOpen] = useState(false);
    const [isNavigationOpen, setIsNavigationOpen] = useState(false);
    const navigationId = useId();
    const navigationButton = useRef(null);
    const isGuest = !isCheckingSession && !sessionError && authStatus === 'unauthenticated';

    const accountRef = useRef(null);
    const accountButtonRef = useRef(null);

    // ปิด Dropdown เมื่อกดพื้นที่ด้านนอกหรือกด Escape
    useEffect(() => {
        if (!isAccountOpen) return;

        function handleOutsideClick(event) {
            if (
                accountRef.current &&
                !accountRef.current.contains(event.target)
            ) {
                setIsAccountOpen(false);
            }
        }

        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                setIsAccountOpen(false);
                accountButtonRef.current?.focus();
            }
        }

        document.addEventListener(
            'pointerdown',
            handleOutsideClick
        );

        document.addEventListener(
            'keydown',
            handleKeyDown
        );

        return () => {
            document.removeEventListener(
                'pointerdown',
                handleOutsideClick
            );

            document.removeEventListener(
                'keydown',
                handleKeyDown
            );
        };
    }, [isAccountOpen]);

    async function handleLogout() {
        if (isLoggingOut) return;

        setIsLoggingOut(true);
        setLogoutError('');

        try {
            await logout();
            setIsAccountOpen(false);

            // ให้การเปลี่ยนหน้าและล้าง session render พร้อมกันกับ BrowserRouter
            startTransition(() => {
                navigate('/', { replace: true });
                completeLogout();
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
        <header
            ref={headerRef}
            className={`eh-nav ${publicDesign ? 'eh-public-navbar' : ''} ${className}`}
            onKeyDown={publicDesign && isNavigationOpen ? (event) => {
                if (event.key === 'Escape') {
                    setIsNavigationOpen(false);
                    navigationButton.current?.focus();
                }
            } : undefined}
        >

            <div className="eh-nav-inner">

                {/* Logo */}
                <Link to="/" className="eh-brand">
                    EventHub
                </Link>

                {/* เมนูตรงกลาง */}
                <nav
                    aria-label="เมนูหลัก"
                    className="eh-nav-links"
                    id={navigationId}
                    data-open={publicDesign ? isNavigationOpen : undefined}
                    onClick={publicDesign ? (event) => {
                        if (event.target.closest('a')) setIsNavigationOpen(false);
                    } : undefined}
                >
                    {children}
                    {publicDesign && isGuest && (
                        <div className="eh-mobile-guest-actions">
                            <Link to="/login">เข้าสู่ระบบ</Link>
                            <Link to="/register">สมัครสมาชิก</Link>
                        </div>
                    )}
                </nav>

                {/* ส่วนบัญชีผู้ใช้ */}
                <div className="eh-account">
                    {searchAction}
                    {authStatus === 'authenticated' && <NotificationCenter vendorProfileId={vendorProfileId} />}

                    {isCheckingSession && (
                        <span role="status" className="text-sm">
                            กำลังตรวจสอบบัญชี…
                        </span>
                    )}

                    {/* ยังไม่ได้เข้าสู่ระบบ */}
                    {isGuest && (
                            <>
                                <Link to="/login" className={publicDesign ? 'eh-desktop-guest-action' : undefined}>
                                    เข้าสู่ระบบ
                                </Link>

                                <Link
                                    to="/register"
                                    className={publicDesign ? 'eh-primary eh-desktop-guest-action' : 'eh-primary'}
                                >
                                    สมัครสมาชิก
                                </Link>
                            </>
                        )}

                    {/* เข้าสู่ระบบแล้ว */}
                    {!isCheckingSession &&
                        !sessionError &&
                        authStatus === 'authenticated' &&
                        user && (
                            <>
                                {(user.role === 'VENDOR' || user.role === 'VISITOR') ? (

                                    /* Vendor Account Dropdown */
                                    <div
                                        ref={accountRef}
                                        className="eh-account-dropdown"
                                        onBlur={(event) => {
                                            if (!event.currentTarget.contains(
                                                event.relatedTarget
                                            )) {
                                                setIsAccountOpen(false);
                                            }
                                        }}
                                    >

                                        <button
                                            ref={accountButtonRef}
                                            type="button"
                                            className="eh-account-trigger"
                                            aria-expanded={isAccountOpen}
                                            onClick={() =>
                                                setIsAccountOpen(
                                                    (previous) => !previous
                                                )
                                            }
                                        >

                                            {/* ไอคอนผู้ใช้ */}
                                            <span className="eh-account-avatar">
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="1.7"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    aria-hidden="true"
                                                >
                                                    <circle
                                                        cx="12"
                                                        cy="8"
                                                        r="4"
                                                    />

                                                    <path
                                                        d="M4 21v-2a8 8 0 0 1 16 0v2"
                                                    />
                                                </svg>
                                            </span>

                                            {/* ชื่อผู้ใช้จริง */}
                                            <span>
                                                {user.firstName}
                                            </span>

                                            {/* ลูกศร Dropdown */}
                                            <svg
                                                className={`eh-account-chevron ${
                                                    isAccountOpen
                                                        ? 'is-open'
                                                        : ''
                                                }`}
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.8"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                aria-hidden="true"
                                            >
                                                <path d="m6 9 6 6 6-6" />
                                            </svg>

                                        </button>

                                        {/* Dropdown Panel */}
                                        {isAccountOpen && (
                                            <div className="eh-account-menu">

                                                <div className="eh-account-info">

                                                    <strong>
                                                        {user.firstName}{' '}
                                                        {user.lastName}
                                                    </strong>

                                                    <span>
                                                        {user.role === 'VENDOR' ? 'บัญชีร้านค้า' : 'บัญชีผู้เข้าชม'}
                                                    </span>

                                                </div>

                                                {user.role === 'VISITOR' && (
                                                    <Link
                                                        to="/profile"
                                                        className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-100 focus-visible:bg-slate-100"
                                                        onClick={() => setIsAccountOpen(false)}
                                                    >
                                                        โปรไฟล์ของฉัน
                                                    </Link>
                                                )}

                                                <button
                                                    type="button"
                                                    className="eh-account-logout"
                                                    onClick={handleLogout}
                                                    disabled={isLoggingOut}
                                                >
                                                    <svg
                                                        viewBox="0 0 24 24"
                                                        fill="none"
                                                        stroke="currentColor"
                                                        strokeWidth="1.8"
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        aria-hidden="true"
                                                    >
                                                        <path d="M10 17l5-5-5-5" />
                                                        <path d="M15 12H3" />
                                                        <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
                                                    </svg>

                                                    {isLoggingOut
                                                        ? 'กำลังออก…'
                                                        : 'ออกจากระบบ'}

                                                </button>

                                            </div>
                                        )}

                                    </div>

                                ) : (

                                    /* Visitor และ Role อื่น ใช้แบบเดิม */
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
                            </>
                        )}

                    {publicDesign && (
                        <button
                            ref={navigationButton}
                            type="button"
                            className="eh-mobile-nav-toggle"
                            aria-label={isNavigationOpen ? 'ปิดเมนูหลัก' : 'เปิดเมนูหลัก'}
                            aria-controls={navigationId}
                            aria-expanded={isNavigationOpen}
                            onClick={() => setIsNavigationOpen(open => !open)}
                        >
                            <span aria-hidden="true">{isNavigationOpen ? '×' : '☰'}</span>
                        </button>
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
