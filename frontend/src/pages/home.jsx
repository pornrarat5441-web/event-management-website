import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';
import EventResults from '../components/EventResults.jsx';
import { CategoryChips, HeroArtwork, OrganizerPromotion, SearchIcon, VendorDiscovery } from '../components/PublicDiscovery.jsx';
import RoleNavbar from '../components/RoleNavbar.jsx';
import SiteFooter from '../components/SiteFooter.jsx';

export default function Home({ children }) {
    const { state, pathname } = useLocation();
    const navigate = useNavigate();
    const { user, authStatus, isCheckingSession, sessionError } = useAuth();
    const isHome = pathname === '/';
    const publicRole = !user || user.role === 'VISITOR';
    const enhancedLayout = publicRole || user?.role === 'VENDOR';
    const guest = authStatus === 'unauthenticated' && !sessionError;
    const navbarReady = !isCheckingSession && authStatus !== 'checking' && !sessionError;
    const [params, setParams] = useSearchParams();
    const query = (params.get('q') ?? '').trim();
    const category = params.get('category') ?? '';
    const showResults = Boolean(query || category || params.get('view') === 'events');
    const [text, setText] = useState(query);
    const [docked, setDocked] = useState(false);
    const header = useRef(null);
    const slot = useRef(null);
    const form = useRef(null);
    const trigger = useRef(null);
    const restoreSearchFocus = useRef(false);
    const dialog = useRef(null);
    const overlayInput = useRef(null);

    useEffect(() => setText(query), [query, pathname]);

    useLayoutEffect(() => {
        if (restoreSearchFocus.current) {
            const target = docked ? trigger.current : form.current?.querySelector('input');
            target?.focus({ preventScroll: true });
            restoreSearchFocus.current = false;
        }
    }, [docked]);

    useEffect(() => {
        if (isHome && showResults) document.getElementById('upcoming-events')?.scrollIntoView();
    }, [isHome, showResults, query, category]);

    useEffect(() => {
        if (!isHome || !navbarReady || !header.current || !slot.current) return undefined;
        let observer;
        let previous;
        const observe = () => {
            observer?.disconnect();
            const offset = header.current.getBoundingClientRect().bottom;
            observer = new IntersectionObserver(([entry]) => {
                const next = entry.boundingClientRect.bottom <= offset;
                if (next === previous) return;
                previous = next;
                restoreSearchFocus.current = next
                    ? form.current?.contains(document.activeElement)
                    : trigger.current === document.activeElement;
                setDocked(next);
            }, { rootMargin: `-${offset}px 0px 0px 0px`, threshold: [0, 1] });
            observer.observe(slot.current);
        };
        const resize = new ResizeObserver(observe);
        resize.observe(header.current);
        observe();
        return () => { resize.disconnect(); observer?.disconnect(); };
    }, [isHome, navbarReady, user?.role]);

    function submitSearch(event) {
        event.preventDefault();
        const next = new URLSearchParams(isHome || pathname === '/events' ? params : undefined);
        const term = text.trim();
        if (term) next.set('q', term);
        else next.delete('q');
        next.delete('page');
        dialog.current?.close();
        if (isHome) {
            next.set('view', 'events');
            if (next.toString() === params.toString()) document.getElementById('upcoming-events')?.scrollIntoView();
            else setParams(next);
        } else {
            navigate({ pathname: '/events', search: next.toString() });
        }
    }

    function selectCategory(id) {
        const next = new URLSearchParams(params);
        if (id) next.set('category', id);
        else next.delete('category');
        next.set('view', 'events');
        setParams(next);
    }

    const listingParams = new URLSearchParams(params);
    listingParams.delete('view');

    const navSearch = (
        <button
            ref={trigger}
            type="button"
            className={publicRole ? 'eh-nav-search eh-public-search-trigger' : 'eh-nav-search'}
            data-docked={!isHome || docked}
            aria-label="เปิดการค้นหาอีเวนต์"
            aria-haspopup="dialog"
            aria-controls="nav-search-panel"
            onClick={() => {
                dialog.current.showModal();
                overlayInput.current.focus();
            }}
        >
            {publicRole ? <SearchIcon /> : <>{user.role === 'VENDOR' ? 'ค้นหาอีเวนต์ทั่วไป' : 'ค้นหางาน'}<span className="eh-magnifier" aria-hidden="true" /></>}
        </button>
    );

    return (
        <div className="eh-home">
            <RoleNavbar headerRef={header} searchButton={navSearch} />

            <dialog id="nav-search-panel" ref={dialog} className="eh-search-panel eh-public-search-panel" aria-labelledby="nav-search-title"
                onKeyDown={event => {
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        dialog.current.close();
                    }
                }}
                onClick={(event) => { if (event.target === event.currentTarget) dialog.current.close(); }}>
                <div className="eh-panel-content">
                    <div className="eh-panel-heading">
                        <h2 id="nav-search-title">ค้นหาใน EventHub</h2>
                        <button type="button" className="eh-search-icon" aria-label="ปิดการค้นหา" onClick={() => dialog.current.close()}>×</button>
                    </div>
                    <form className="eh-search" onSubmit={submitSearch} role="search" aria-label="ค้นหาจากเมนูหลัก">
                        <label htmlFor="nav-event-query" className="sr-only">คำค้นอีเวนต์</label>
                        <input id="nav-event-query" ref={overlayInput} type="search" maxLength={100}
                            value={text} onChange={event => setText(event.target.value)} placeholder="ชื่องาน หมวดหมู่ หรือสถานที่" />
                        <button type="submit" className="eh-search-icon" aria-label="ค้นหาอีเวนต์"><SearchIcon /></button>
                    </form>
                </div>
            </dialog>

            <main id="top" className={enhancedLayout && pathname !== '/events' && isHome ? 'eh-public-content' : undefined}>
                {children ?? (
                    <>
                        <section className={enhancedLayout ? 'eh-hero eh-homepage-hero' : 'eh-hero'} aria-labelledby="home-title">
                            <div className="eh-hero-copy">
                                <h1 id="home-title">ค้นหาอีเวนต์{enhancedLayout && <br />}ที่คุณสนใจ</h1>
                                {enhancedLayout && <p>ค้นพบงานใหม่ ๆ เลือกอีเวนต์ที่ใช่ แล้วออกไปเจอกัน</p>}
                                {enhancedLayout && <div ref={slot} className="eh-home-search-slot">
                                    <form ref={form} role="search" aria-label="ค้นหาอีเวนต์บนหน้าแรก" onSubmit={submitSearch}
                                        className="eh-search eh-home-search" inert={docked}>
                                        <label htmlFor="home-search" className="sr-only">ชื่องาน หมวดหมู่ หรือสถานที่</label>
                                        <input id="home-search" type="search" maxLength={100} value={text}
                                            onChange={event => setText(event.target.value)} placeholder="ชื่องาน หมวดหมู่ หรือสถานที่" />
                                        <button type="submit" className="eh-search-icon" aria-label="ค้นหาอีเวนต์"><SearchIcon /></button>
                                    </form>
                                </div>}
                            </div>
                            {enhancedLayout && <HeroArtwork />}
                        </section>

                        {!enhancedLayout && <div ref={slot} className="eh-search-dock" data-docked={docked}>
                            <form ref={form} role="search" aria-label="ค้นหาอีเวนต์" onSubmit={submitSearch} className="eh-search" inert={docked}>
                                <label htmlFor="home-search" className="sr-only">ชื่องาน หมวดหมู่ หรือสถานที่</label>
                                <input id="home-search" type="search" maxLength={100} value={text}
                                    onChange={event => setText(event.target.value)} placeholder="ชื่องาน หมวดหมู่ หรือสถานที่" />
                                <button type="submit" className="eh-primary">ค้นหา</button>
                            </form>
                        </div>}

                        {enhancedLayout && <CategoryChips category={category} onSelect={selectCategory} />}

                        <section id="upcoming-events" className="eh-content eh-home-upcoming" aria-labelledby="events-title">
                            {user && state?.message && <p role="status">{state.message}</p>}
                            <div className="eh-section-heading">
                                <h2 id="events-title">{query ? `ผลการค้นหา “${query}”` : 'อีเวนต์ที่กำลังจะถึง'}</h2>
                                <Link className="eh-text-action" to={{ pathname: '/events', search: listingParams.toString() }}>ดูทั้งหมด <span aria-hidden="true">↗</span></Link>
                                {query && <button type="button" className="eh-text-action" onClick={() => {
                                    const next = new URLSearchParams(params);
                                    next.delete('q');
                                    next.set('view', 'events');
                                    setParams(next);
                                }}>ล้างการค้นหา</button>}
                            </div>
                            <EventResults query={query} preview enhanced={enhancedLayout} />
                        </section>

                        {publicRole && <VendorDiscovery guest={guest} />}
                        {!publicRole && <section className="eh-vendor">
                            <div className="eh-content">
                                <h2>ค้นหาพื้นที่ขายของสำหรับงานต่อไปของคุณ</h2>
                                {user?.role === 'VENDOR' && <div className="mt-5 flex flex-wrap items-center gap-3">
                                    <Link className="eh-primary" to="/vendor-search-event">ดูพื้นที่บูธ</Link>
                                </div>}
                            </div>
                        </section>}
                        {publicRole && guest && <OrganizerPromotion />}
                    </>
                )}
            </main>

            <SiteFooter />
        </div>
    );
}
