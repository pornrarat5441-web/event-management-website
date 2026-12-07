import { categoryLabel } from './categoryLabel.js';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getEventCategories, getPublicEvents } from '../api/eventsApi.js';
import { getEventDetail } from '../api/eventDetailApi.js';

const eventDate = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium', timeZone: 'Asia/Bangkok',
});

export function SearchIcon() {
    return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="10.5" cy="10.5" r="6.25" /><path d="m15 15 5 5" />
    </svg>;
}

export function HeroArtwork() {
    return (
        <div className="eh-hero-art" aria-hidden="true">
            <img className="eh-art-market" src="/demo-covers/market.jpg" alt="" width="1200" height="675" fetchPriority="high" />
            <img className="eh-art-music" src="/demo-covers/music.jpg" alt="" width="1200" height="675" />
            <img className="eh-art-craft" src="/demo-covers/craft.jpg" alt="" width="1200" height="675" />
            <span className="eh-art-ticket"><span>EVENTHUB</span><span>✦</span></span>
            <span className="eh-art-spark">✦</span>
        </div>
    );
}

export function CategoryChips({ category, onSelect }) {
    const [state, setState] = useState({ loading: true });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        getEventCategories(controller.signal).then(
            (items) => { if (!controller.signal.aborted) setState({ items }); },
            () => { if (!controller.signal.aborted) setState({ error: true }); },
        );
        return () => controller.abort();
    }, [attempt]);

    return (
        <section className="eh-content eh-category-section" aria-labelledby="home-categories">
            <h2 id="home-categories">เลือกหมวดหมู่</h2>
            <div className="eh-category-list">
                <button type="button" aria-pressed={!category} onClick={() => onSelect('')}>ทั้งหมด</button>
                {state.items?.map(item => (
                    <button key={item.id} type="button" aria-pressed={item.id === category} onClick={() => onSelect(item.id)}>
                        {categoryLabel(item.name)}
                    </button>
                ))}
            </div>
            {state.loading && <p role="status">กำลังโหลดหมวดหมู่…</p>}
            {state.error && <p role="alert">โหลดหมวดหมู่ไม่สำเร็จ <button type="button" className="eh-text-action" onClick={() => {
                setState({ loading: true });
                setAttempt(value => value + 1);
            }}>ลองอีกครั้ง</button></p>}
        </section>
    );
}

function boothWindowIsOpen(event, now) {
    return event?.status === 'PUBLISHED'
        && Date.parse(event.startAt) > now
        && (!event.boothBookingStartAt || Date.parse(event.boothBookingStartAt) <= now)
        && (!event.boothBookingEndAt || now < Date.parse(event.boothBookingEndAt))
        && event.allowedVendorCategories?.length > 0;
}

export function VendorDiscovery({ guest }) {
    const section = useRef(null);
    const [visible, setVisible] = useState(false);
    const [state, setState] = useState({ loading: true });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            setVisible(true);
        }, { rootMargin: '0px 0px 120px' });
        observer.observe(section.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!visible) return undefined;
        const controller = new AbortController();
        const { signal } = controller;
        const now = Date.now();
        async function load() {
            const { data } = await getPublicEvents({ status: 'PUBLISHED', startFrom: new Date(now).toISOString(), pageSize: 12, signal });
            const candidates = data.filter(item => item.availableBoothCount > 0).slice(0, 6);
            const details = await Promise.all(candidates.map(item => getEventDetail(item.slug, signal)));
            return details.filter(event => boothWindowIsOpen(event, now) && event.availableBoothCount > 0).slice(0, 3);
        }
        load().then(
            (events) => { if (!signal.aborted) setState({ events }); },
            () => { if (!signal.aborted) setState({ error: true }); },
        );
        return () => controller.abort();
    }, [visible, attempt]);

    return (
        <section ref={section} className="eh-content eh-promo eh-vendor-promo" aria-labelledby="vendor-title">
            <div className="eh-promo-copy">
                <p className="eh-eyebrow">สำหรับร้านค้า</p>
                <h2 id="vendor-title">ค้นหาพื้นที่ขายของสำหรับงานต่อไปของคุณ</h2>
                <p>สำรวจอีเวนต์ที่เปิดรับร้านค้าและดูรายละเอียดพื้นที่ก่อนสมัครเข้าร่วม</p>
                {guest && <div className="eh-promo-actions">
                    <Link className="eh-public-button" to="/register/vendor">สมัครร้านค้า</Link>
                    <Link className="eh-public-button is-outline" to="/login">เข้าสู่ระบบ</Link>
                </div>}
            </div>
            <div className="eh-promo-panel">
                <h3>อีเวนต์ที่เปิดรับร้านค้า</h3>
                {state.loading && <p role="status">กำลังโหลดอีเวนต์…</p>}
                {state.error && <p role="alert">โหลดอีเวนต์ไม่สำเร็จ <button type="button" className="eh-text-action" onClick={() => {
                    setState({ loading: true });
                    setAttempt(value => value + 1);
                }}>ลองอีกครั้ง</button></p>}
                {state.events?.length === 0 && <p role="status">ยังไม่พบอีเวนต์สาธารณะที่เปิดรับร้านค้า</p>}
                {state.events?.length > 0 && <ul>
                    {state.events.map(event => <li key={event.id}>
                        <Link to={`/events/${encodeURIComponent(event.slug)}`} aria-label={`ดูรายละเอียด ${event.title}`}>
                            <span className="eh-discovery-thumb" aria-hidden="true">
                                {event.coverImageUrl ? <img src={event.coverImageUrl} alt="" loading="lazy" width="80" height="80" /> : '✦'}
                            </span>
                            <span><strong>{event.title}</strong><small>{eventDate.format(new Date(event.startAt))}{event.venueName ? ` · ${event.venueName}` : ''}</small></span>
                            <span className="eh-discovery-arrow" aria-hidden="true">↗</span>
                        </Link>
                    </li>)}
                </ul>}
            </div>
        </section>
    );
}

export function OrganizerPromotion() {
    return (
        <section className="eh-content eh-promo eh-organizer-promo" aria-labelledby="organizer-title">
            <div className="eh-promo-copy">
                <p className="eh-eyebrow">สำหรับผู้จัดงาน</p>
                <h2 id="organizer-title">จัดอีเวนต์กับ EventHub</h2>
                <p>วางแผนพื้นที่บูธ เปิดขายบัตร และติดตามข้อมูลของงานที่ได้รับมอบหมาย</p>
                <Link className="eh-public-button" to="/about#contact-admin">สร้างอีเวนต์ <span aria-hidden="true">↗</span></Link>
            </div>
            <ul className="eh-organizer-features">
                {[['▤', 'จัดการอีเวนต์'], ['▦', 'วางแผนพื้นที่บูธ'], ['✓', 'ตรวจตั๋วเข้างาน'], ['↗', 'ดูสถิติของงาน']].map(([icon, label]) => (
                    <li key={label}><span aria-hidden="true">{icon}</span><strong>{label}</strong></li>
                ))}
            </ul>
        </section>
    );
}
