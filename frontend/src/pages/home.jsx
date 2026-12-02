import { useEffect, useRef, useState } from 'react';
import {
    Link,
    useLocation,
    useNavigate,
    useSearchParams,
} from 'react-router-dom';

import { logout } from '../api/authApi.js';
import { useAuth } from '../api/AuthProvider.jsx';

const upcomingEvents = [
    {
        id: 'demo-market',
        title: 'Creative Market',
        category: 'ศิลปะและงานคราฟต์',
        date: '12–14 ธันวาคม 2569',
        venue: 'กรุงเทพฯ',
        coverClass: 'event-cover-market',
    },
    {
        id: 'demo-music',
        title: 'Sunday Sound',
        category: 'ดนตรี',
        date: '20 ธันวาคม 2569',
        venue: 'เชียงใหม่',
        coverClass: 'event-cover-music',
    },
    {
        id: 'demo-food',
        title: 'Local Food Weekend',
        category: 'อาหาร',
        date: '26–27 ธันวาคม 2569',
        venue: 'กรุงเทพฯ',
        coverClass: 'event-cover-food',
    },
];

export default function Home({ children }) {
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

    const [searchText, setSearchText] = useState('');
    const [query, setQuery] = useState('');

    // รองรับการค้นหาจากหน้า About
    const [searchParams] = useSearchParams();
    const isAboutPage = Boolean(children);
    const requestedQuery = searchParams.get('q');
    const showEventList = searchParams.get('view') === 'events';

    useEffect(() => {
        if (
            isAboutPage ||
            (requestedQuery === null && !showEventList)
        ) return;

        const term = requestedQuery?.trim() ?? '';

        setSearchText(term);
        setQuery(term);

        document
            .getElementById('upcoming-events')
            ?.scrollIntoView();

    }, [isAboutPage, requestedQuery, showEventList]);

    const [isDocked, setIsDocked] = useState(false);

    const headerRef = useRef(null);
    const searchSlotRef = useRef(null);
    const heroFormRef = useRef(null);
    const searchButtonRef = useRef(null);
    const dialogRef = useRef(null);
    const panelInputRef = useRef(null);

    useEffect(() => {
        const header = headerRef.current;
        const slot = searchSlotRef.current;
        const form = heroFormRef.current;
        const button = searchButtonRef.current;

        // หน้า About ไม่มีช่องค้นหาในแบนเนอร์
        if (!header || !slot || !form || !button) return;

        let docked;
        let animation;
        let observer;

        function observeCollision() {
            observer?.disconnect();

            const headerHeight =
                header.getBoundingClientRect().height;

            observer = new IntersectionObserver(([entry]) => {
                const nextDocked =
                    entry.boundingClientRect.top <= headerHeight;

                if (nextDocked === docked) return;

                docked = nextDocked;
                animation?.cancel();

                if (nextDocked) {
                    const source = form.getBoundingClientRect();
                    const target = button.getBoundingClientRect();

                    const reduceMotion = window.matchMedia(
                        '(prefers-reduced-motion: reduce)'
                    ).matches;

                    if (!reduceMotion && source.width > 0) {
                        animation = form.animate([
                            {
                                transform: 'none',
                                opacity: 1,
                            },
                            {
                                transform: `translate(
                                    ${target.left - source.left}px,
                                    ${target.top - source.top}px
                                ) scale(
                                    ${target.width / source.width},
                                    ${target.height / source.height}
                                )`,
                                opacity: 0,
                            },
                        ], {
                            duration: 260,
                            easing: 'cubic-bezier(.22,.8,.24,1)',
                        });
                    }

                    if (form.contains(document.activeElement)) {
                        button.focus({ preventScroll: true });
                    }
                }

                setIsDocked(nextDocked);

            }, {
                rootMargin: `-${headerHeight}px 0px 0px 0px`,
                threshold: [0, 1],
            });

            observer.observe(slot);
        }

        const resizeObserver =
            new ResizeObserver(observeCollision);

        resizeObserver.observe(header);

        return () => {
            observer?.disconnect();
            resizeObserver.disconnect();
            animation?.cancel();
        };

    }, [isAboutPage]);

    function openNavSearch() {
        dialogRef.current.showModal();
        panelInputRef.current.focus();
    }

    // ค้นหาจาก Navbar ทั้งหน้า Home และ About
    function searchFromPanel(value) {
        const term = value.trim();

        dialogRef.current.close();

        if (isAboutPage) {
            navigate(
                term
                    ? `/?q=${encodeURIComponent(term)}`
                    : '/?view=events'
            );

            return;
        }

        setSearchText(term);
        setQuery(term);

        document
            .getElementById('upcoming-events')
            ?.scrollIntoView();
    }

    function submitNavSearch(event) {
        event.preventDefault();
        searchFromPanel(searchText);
    }

    function chooseSuggestion(term) {
        searchFromPanel(term);
    }

    const visibleEvents = upcomingEvents.filter((event) => {
        const searchableText = [
            event.title,
            event.category,
            event.venue,
        ].join(' ').toLowerCase();

        return searchableText.includes(query.toLowerCase());
    });

    function handleSearch(event) {
        event.preventDefault();

        setQuery(searchText.trim());

        document
            .getElementById('upcoming-events')
            ?.scrollIntoView();
    }

    function clearSearch() {
        setSearchText('');
        setQuery('');
    }

    const contactRecipient =
        import.meta.env.VITE_ORGANIZER_CONTACT_EMAIL?.trim();

    function handleOrganizerContact(event) {
        event.preventDefault();

        if (!contactRecipient) return;

        const form = new FormData(event.currentTarget);
        const email = String(form.get('email')).trim();

        const subject = encodeURIComponent(
            'สนใจจัดอีเวนต์กับ EventHub'
        );

        const body = encodeURIComponent(
            `สนใจจัดอีเวนต์กับ EventHub\nอีเมลสำหรับติดต่อกลับ: ${email}\n\nรายละเอียดงาน:\n`
        );

        window.location.href =
            `mailto:${contactRecipient}?subject=${subject}&body=${body}`;
    }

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
        <div className="eh-home">

            {/* Navbar ใช้ร่วมกันทั้ง Home และ About */}
            <header ref={headerRef} className="eh-nav">
                <div className="eh-nav-inner">

                    <Link to="/" className="eh-brand">
                        EventHub
                    </Link>

                    <nav
                        aria-label="เมนูหลัก"
                        className="eh-nav-links"
                    >
                        <Link to="/">
                            หน้าหลัก
                        </Link>

                        <button
                            ref={searchButtonRef}
                            type="button"
                            className="eh-nav-search"
                            data-docked={isAboutPage || isDocked}
                            aria-haspopup="dialog"
                            aria-controls="nav-search-panel"
                            onClick={openNavSearch}
                        >
                            ค้นหางาน

                            <span
                                className="eh-magnifier"
                                aria-hidden="true"
                            />
                        </button>

                        <Link to="/about">
                            เกี่ยวกับ
                        </Link>
                    </nav>

                    <div className="eh-account">

                        {isCheckingSession && (
                            <span
                                role="status"
                                className="text-sm"
                            >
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
            </header>

            {/* Search Panel */}
            <dialog
                id="nav-search-panel"
                ref={dialogRef}
                className="eh-search-panel"
                aria-label="ค้นหาใน EventHub"
                onClick={(event) => {
                    if (event.target === event.currentTarget) {
                        dialogRef.current.close();
                    }
                }}
            >
                <div className="eh-panel-content">

                    <div className="eh-panel-heading">
                        <label htmlFor="nav-event-query">
                            ค้นหาใน EventHub
                        </label>

                        <button
                            type="button"
                            onClick={() => dialogRef.current.close()}
                        >
                            ปิด
                        </button>
                    </div>

                    <form
                        className="eh-search"
                        onSubmit={submitNavSearch}
                        role="search"
                    >
                        <input
                            id="nav-event-query"
                            ref={panelInputRef}
                            type="search"
                            value={searchText}
                            onChange={(event) =>
                                setSearchText(event.target.value)
                            }
                            placeholder="ชื่องาน หมวดหมู่ หรือสถานที่"
                        />

                        <button
                            type="submit"
                            className="eh-primary"
                        >
                            ค้นหา
                        </button>
                    </form>

                    <p className="mt-6 mb-2 text-sm text-slate-600">
                        คำค้นแนะนำ
                    </p>

                    <ul className="grid gap-2">
                        {['ดนตรี', 'อาหาร', 'เชียงใหม่'].map((term) => (
                            <li key={term}>
                                <button
                                    type="button"
                                    onClick={() => chooseSuggestion(term)}
                                >
                                    <span aria-hidden="true">
                                        ↗{' '}
                                    </span>

                                    {term}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            </dialog>

            {/* เนื้อหาตรงกลางของ Home หรือ About */}
            <main id="top">

                {isAboutPage && sessionError && (
                    <p role="alert">{sessionError}</p>
                )}

                {isAboutPage && logoutError && (
                    <p role="alert">{logoutError}</p>
                )}

                {children ?? (
                    <>
                        {/* Banner */}
                        <section
                            className="eh-hero"
                            aria-labelledby="home-title"
                        >
                            <h1 id="home-title">
                                ค้นหาอีเวนต์ที่คุณสนใจ
                            </h1>
                        </section>

                        {/* ช่องค้นหาบน Banner */}
                        <div
                            ref={searchSlotRef}
                            className="eh-search-dock"
                            data-docked={isDocked}
                        >
                            <form
                                ref={heroFormRef}
                                role="search"
                                aria-label="ค้นหาอีเวนต์"
                                onSubmit={handleSearch}
                                className="eh-search"
                                inert={isDocked}
                            >
                                <label
                                    htmlFor="home-search"
                                    className="sr-only"
                                >
                                    ชื่องาน หมวดหมู่ หรือสถานที่
                                </label>

                                <input
                                    id="home-search"
                                    type="search"
                                    placeholder="ชื่องาน หมวดหมู่ หรือสถานที่"
                                    value={searchText}
                                    onChange={(event) =>
                                        setSearchText(event.target.value)
                                    }
                                />

                                <button
                                    type="submit"
                                    className="eh-primary"
                                >
                                    ค้นหา
                                </button>
                            </form>
                        </div>

                        {/* รายการอีเวนต์ */}
                        <section
                            id="upcoming-events"
                            className="eh-content"
                            aria-labelledby="events-title"
                        >

                            {sessionError && (
                                <p role="alert">{sessionError}</p>
                            )}

                            {logoutError && (
                                <p role="alert">{logoutError}</p>
                            )}

                            {user && state?.message && (
                                <p
                                    role="status"
                                    className="mb-4 text-indigo-700"
                                >
                                    {state.message}
                                </p>
                            )}

                            <div className="eh-section-heading">

                                <h2 id="events-title">
                                    {query
                                        ? `ผลการค้นหา “${query}”`
                                        : 'อีเวนต์ที่กำลังจะถึง'}
                                </h2>

                                {query && (
                                    <button
                                        type="button"
                                        onClick={clearSearch}
                                    >
                                        ล้างการค้นหา
                                    </button>
                                )}
                            </div>

                            {visibleEvents.length > 0 ? (
                                <ul className="eh-event-list">

                                    {visibleEvents.map((event) => (
                                        <li key={event.id}>

                                            <article className="eh-event-card">

                                                <div
                                                    aria-hidden="true"
                                                    className={`eh-event-cover ${event.coverClass}`}
                                                />

                                                <div className="p-5">

                                                    <p className="text-sm text-indigo-700">
                                                        {event.category}
                                                    </p>

                                                    <h3 className="mt-1 text-xl font-semibold">
                                                        {event.title}
                                                    </h3>

                                                    <p className="mt-3 text-sm">
                                                        {event.date}
                                                    </p>

                                                    <p className="mt-1 text-sm text-slate-600">
                                                        {event.venue}
                                                    </p>
                                                </div>

                                            </article>
                                        </li>
                                    ))}

                                </ul>
                            ) : (
                                <p
                                    role="status"
                                    className="py-10 text-slate-600"
                                >
                                    ไม่พบอีเวนต์ ลองค้นหาด้วยชื่อหมวดหรือสถานที่อื่น
                                </p>
                            )}
                        </section>

                        {/* ส่วน Vendor */}
                        <section className="eh-vendor">
                            <div className="eh-content">

                                <h2>
                                    ค้นหาพื้นที่ขายของสำหรับงานต่อไปของคุณ
                                </h2>

                                <Link
                                    to="/register/vendor"
                                    className="eh-primary mt-5"
                                >
                                    สมัครร้านค้า
                                </Link>
                            </div>
                        </section>

                        {/* ส่วน Organizer */}
                        <section
                            className="eh-content"
                            aria-labelledby="organizer-title"
                        >
                            <h2 id="organizer-title">
                                จัดอีเวนต์กับ EventHub
                            </h2>

                            <p className="mt-3 text-slate-600">
                                ติดต่อทีมงานเพื่อวางแผนพื้นที่บูธและการเปิดขายบัตรสำหรับงานของคุณ
                            </p>

                            <a
                                href="#organizer-contact"
                                className="eh-primary mt-5"
                            >
                                สนใจจัดอีเวนต์
                            </a>
                        </section>
                    </>
                )}
            </main>

            {/* Footer ใช้ร่วมกันทั้ง Home และ About */}
            <footer
                id="organizer-contact"
                className="eh-contact"
            >
                <div className="eh-footer-inner">

                    <div>
                        <h2>Contact Us</h2>

                        <p className="mt-2">
                            สนใจจัดงานกับเรา? ใส่อีเมลที่สะดวกให้ทีมงานติดต่อกลับ
                        </p>

                        <form
                            className="eh-contact-form"
                            onSubmit={handleOrganizerContact}
                        >
                            <label
                                htmlFor="organizer-email"
                                className="sr-only"
                            >
                                อีเมลสำหรับติดต่อกลับ
                            </label>

                            <input
                                id="organizer-email"
                                type="email"
                                name="email"
                                autoComplete="email"
                                placeholder="อีเมลของคุณ"
                                required
                                disabled={!contactRecipient}
                            />

                            <button
                                type="submit"
                                className="eh-primary"
                                disabled={!contactRecipient}
                            >
                                {contactRecipient
                                    ? 'เปิดอีเมลเพื่อติดต่อ'
                                    : 'ส่งเลย'}
                            </button>
                        </form>
                    </div>

                    <nav
                        aria-label="เมนูท้ายหน้า"
                        className="eh-footer-links"
                    >
                        <h3>EventHub</h3>

                        <Link to="/">
                            หน้าหลัก
                        </Link>

                        <Link to="/?view=events">
                            อีเวนต์ที่กำลังจะถึง
                        </Link>

                        <Link to="/register/vendor">
                            สมัครร้านค้า
                        </Link>
                    </nav>
                </div>
            </footer>
        </div>
    );
}