import { useEffect, useRef, useState } from 'react';

import {
    Link,
    useLocation,
    useNavigate,
    useSearchParams,
} from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';

import SiteNavbar from '../components/SiteNavbar.jsx';
import SiteFooter from '../components/SiteFooter.jsx';

import { mockEvents } from '../../../backend/src/mocks/vendorMock.js';

const eventDateFormatter = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
});

export default function Home({ children }) {

    const { state } = useLocation();
    const navigate = useNavigate();

    const { user } = useAuth();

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

    // Search Animation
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

    // ค้นหาและกรองอีเวนต์จาก Mock Data
    const searchTerm = query.trim().toLowerCase();
    const now = Date.now();

    const visibleEvents = mockEvents

        .filter((event) => {

            if (
                event.status !== 'PUBLISHED' ||
                Date.parse(event.endAt) < now
            ) {
                return false;
            }

            const searchableText = [
                event.title,
                event.shortDescription,
                event.description,
                event.venueName,
                event.district,
                event.province,
            ].join(' ').toLowerCase();

            return searchableText.includes(searchTerm);
        })

        .sort((a, b) =>
            Date.parse(a.startAt) - Date.parse(b.startAt)
        );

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

    return (
        <div className="eh-home">

            {/* Shared Navbar */}
            <SiteNavbar headerRef={headerRef}>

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

            </SiteNavbar>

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

                                                <img
                                                    src={event.coverImageUrl}
                                                    alt=""
                                                    loading="lazy"
                                                    className="eh-event-cover block w-full object-cover"
                                                />

                                                <div className="p-5">

                                                    <p className="text-sm text-indigo-700">
                                                        {event.province}
                                                    </p>

                                                    <h3 className="mt-1 text-xl font-semibold">
                                                        {event.title}
                                                    </h3>

                                                    <p className="mt-2 text-sm text-slate-600">
                                                        {event.shortDescription}
                                                    </p>

                                                    <p className="mt-4 text-sm">
                                                        {eventDateFormatter.formatRange(
                                                            new Date(event.startAt),
                                                            new Date(event.endAt),
                                                        )}
                                                    </p>

                                                    <p className="mt-1 text-sm text-slate-600">
                                                        {event.venueName}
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

                                <div className="mt-5 flex flex-wrap items-center gap-3">

                                    <Link
                                        to="/vendor-search-event"
                                        className="eh-primary"
                                    >
                                        ดูพื้นที่บูธ
                                    </Link>

                                    <Link
                                        to="/register/vendor"
                                        className="rounded-full border border-indigo-300 px-5 py-2 font-medium text-indigo-800 hover:bg-white"
                                    >
                                        สมัครร้านค้า
                                    </Link>

                                </div>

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

            {/* Shared Footer */}
            <SiteFooter />

        </div>
    );
}