import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';
import { getPublicEvents } from '../api/eventsApi.js';
import { loadUpcomingEvents } from '../api/upcomingEvents.js';
import EventCard from './EventCard.jsx';

const pageSize = 6;

export default function EventResults({ query, preview = false, enhanced = false, purchase = false }) {
    const [params] = useSearchParams();
    const { authStatus, user, authenticatedFetch } = useAuth();
    const requestedPage = Number(params.get('page'));
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const categoryId = params.get('category') || undefined;
    const province = params.get('province') || undefined;
    const from = params.get('from');
    const to = params.get('to');
    const vendorFetch = user?.role === 'VENDOR' ? authenticatedFetch : undefined;

    return (
        <ResultPage
            key={JSON.stringify([query, preview, page, categoryId, province, from, to, user?.id, authStatus])}
            params={params}
            query={query}
            preview={preview}
            enhanced={enhanced}
            purchase={purchase}
            page={page}
            categoryId={categoryId}
            province={province}
            from={from}
            to={to}
            checking={authStatus === 'checking'}
            authenticatedFetch={vendorFetch}
        />
    );
}

function ResultPage({ params, query, preview, enhanced, purchase, page, categoryId, province, from, to, checking, authenticatedFetch }) {
    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (checking) return undefined;

        const controller = new AbortController();
        const signal = controller.signal;
        const request = preview
            ? loadUpcomingEvents(query, signal, { categoryId, size: enhanced ? 9 : 3 })
            : getPublicEvents({
                q: query, page, pageSize, categoryId, province, signal, authenticatedFetch,
                startFrom: from ? from + 'T00:00:00+07:00' : undefined,
                startTo: to ? to + 'T23:59:59.999+07:00' : undefined,
            });

        request.then(
            data => {
                if (!signal.aborted) setResult(data);
            },
            () => {
                if (!signal.aborted) setResult({ error: true });
            },
        );

        return () => controller.abort();
    }, [query, preview, enhanced, page, categoryId, province, from, to, checking, authenticatedFetch, attempt]);

    function pageLink(number) {
        const next = new URLSearchParams(params);
        if (number === 1) next.delete('page');
        else next.set('page', String(number));

        return { pathname: '/events', search: next.toString() };
    }

    if (!result) {
        return <p role="status" className="py-8">กำลังโหลดอีเวนต์…</p>;
    }

    if (result.error) {
        return (
            <div className="py-8">
                <p role="alert">โหลดอีเวนต์ไม่สำเร็จ กรุณาลองอีกครั้ง</p>
                <button
                    type="button"
                    className="eh-primary mt-3"
                    onClick={() => {
                        setResult(null);
                        setAttempt(value => value + 1);
                    }}
                >
                    ลองอีกครั้ง
                </button>
            </div>
        );
    }

    const { data: events, meta } = result;
    if (!events.length) {
        return (
            <div className="py-10 text-slate-600">
                <p role="status">{preview && !query ? 'ตอนนี้ยังไม่มีอีเวนต์ที่กำลังจะถึง' : 'ไม่พบอีเวนต์'}</p>
                {!preview && page > 1 && <Link to={pageLink(1)} className="underline">กลับหน้าแรกของผลการค้นหา</Link>}
            </div>
        );
    }

    return (
        <>
            {(!preview || query) && (
                <p role="status" className="my-6 text-sm text-slate-600">
                    {query ? `พบ ${meta.totalItems} งานสำหรับ “${query}”` : `ทั้งหมด ${meta.totalItems} งาน`}
                    {preview && meta.totalItems > events.length && ` · แสดง ${events.length} งานแรก`}
                </p>
            )}

            {preview && enhanced ? <UpcomingCarousel events={events} /> : (
                <ul className={preview ? 'eh-event-list' : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'}>
                    {events.map(event => <li key={event.id}><EventCard event={event} enhanced={enhanced} purchase={purchase} /></li>)}
                </ul>
            )}

            {!preview && meta.totalPages > 1 && (
                <nav aria-label="หน้ารายการอีเวนต์" className="mt-8 flex items-center justify-center gap-5">
                    {page > 1 && <Link className="text-indigo-700" to={pageLink(page - 1)}>← ก่อนหน้า</Link>}
                    <span aria-live="polite">หน้า {page} จาก {meta.totalPages}</span>
                    {page < meta.totalPages && <Link className="text-indigo-700" to={pageLink(page + 1)}>ถัดไป →</Link>}
                </nav>
            )}
        </>
    );
}

function UpcomingCarousel({ events }) {
    const rail = useRef(null);
    const railId = useId();
    const [edges, setEdges] = useState({ previous: false, next: false });
    useEffect(() => {
        const element = rail.current;
        const update = () => {
            const max = element.scrollWidth - element.clientWidth;
            setEdges({ previous: element.scrollLeft > 2, next: max - element.scrollLeft > 2 });
        };
        const observer = new ResizeObserver(update);
        observer.observe(element);
        element.addEventListener('scroll', update, { passive: true });
        update();
        return () => { element.removeEventListener('scroll', update); observer.disconnect(); };
    }, [events.length]);

    function scroll(direction) {
        const element = rail.current;
        const first = element.firstElementChild?.offsetWidth ?? 0;
        element.scrollBy({ left: direction * (first + (parseFloat(getComputedStyle(element).columnGap) || 0)) });
    }

    return (
        <div className="eh-upcoming-carousel">
            <ul id={railId} ref={rail} className="eh-event-list" tabIndex={0} aria-label="รายการอีเวนต์ที่กำลังจะถึง">
                {events.map(event => <li key={event.id}><EventCard event={event} enhanced /></li>)}
            </ul>
            {events.length > 1 && <div className="eh-carousel-controls">
                <button type="button" aria-label="อีเวนต์ก่อนหน้า" aria-controls={railId} disabled={!edges.previous} onClick={() => scroll(-1)}>←</button>
                <button type="button" aria-label="อีเวนต์ถัดไป" aria-controls={railId} disabled={!edges.next} onClick={() => scroll(1)}>→</button>
            </div>}
        </div>
    );
}
