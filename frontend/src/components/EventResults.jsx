import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { loadUpcomingEvents } from '../api/upcomingEvents.js';
import EventCard from './EventCard.jsx';

const pageSize = 6;
//Component นี้จะใช้ร่วมกันทั้งหน้า Home และ Events ทำหน้าที่แสดง EventCard, Loading, Error, Empty State และ Pagination
export default function EventResults({ query, preview = false }) {
    const [params] = useSearchParams();
    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        loadUpcomingEvents(query, controller.signal).then(
            events => {
                if (!controller.signal.aborted) {
                    setResult({ events });
                }
            },
            () => {
                if (!controller.signal.aborted) {
                    setResult({ error: true });
                }
            },
        );

        return () => controller.abort();
    }, [query, attempt]);

    if (!result) {
        return (
            <p role="status" className="py-8">
                กำลังโหลดอีเวนต์…
            </p>
        );
    }

    if (result.error) {
        return (
            <div className="py-8">
                <p role="alert">
                    โหลดอีเวนต์ไม่สำเร็จ กรุณาลองอีกครั้ง
                </p>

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

    const { events } = result;

    if (!events.length) {
        return (
            <p role="status" className="py-10 text-slate-600">
                {query
                    ? 'ไม่พบอีเวนต์ ลองเปลี่ยนคำค้นหรือสถานที่'
                    : 'ตอนนี้ยังไม่มีอีเวนต์ที่กำลังจะถึง'}
            </p>
        );
    }

    const total = Math.ceil(events.length / pageSize);
    const requested = Number(params.get('page'));

    const page = Number.isSafeInteger(requested)
        ? Math.max(1, Math.min(requested, total))
        : 1;

    const shown = preview
        ? events.slice(0, 3)
        : events.slice(
            (page - 1) * pageSize,
            page * pageSize
        );

    function pageLink(number) {
        const next = new URLSearchParams(params);

        if (number === 1) {
            next.delete('page');
        } else {
            next.set('page', String(number));
        }

        return {
            pathname: '/events',
            search: next.toString(),
        };
    }

    return (
        <>
            {(!preview || query) && (
                <p
                    role="status"
                    className="my-6 text-sm text-slate-600"
                >
                    {query
                        ? `พบ ${events.length} งานสำหรับ “${query}”`
                        : `ทั้งหมด ${events.length} งาน`}

                    {preview &&
                        events.length > shown.length &&
                        ' · แสดง 3 งานแรก'}
                </p>
            )}

            <ul
                className={
                    preview
                        ? 'eh-event-list'
                        : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
                }
            >
                {shown.map(event => (
                    <li key={event.id}>
                        <EventCard event={event} />
                    </li>
                ))}
            </ul>

            {!preview && total > 1 && (
                <nav
                    aria-label="หน้ารายการอีเวนต์"
                    className="mt-8 flex items-center justify-center gap-5"
                >
                    {page > 1 && (
                        <Link
                            className="text-indigo-700"
                            to={pageLink(page - 1)}
                        >
                            ← ก่อนหน้า
                        </Link>
                    )}

                    <span aria-live="polite">
                        หน้า {page} จาก {total}
                    </span>

                    {page < total && (
                        <Link
                            className="text-indigo-700"
                            to={pageLink(page + 1)}
                        >
                            ถัดไป →
                        </Link>
                    )}
                </nav>
            )}
        </>
    );
}