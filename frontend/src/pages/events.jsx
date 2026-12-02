import { Link, useSearchParams } from 'react-router-dom';
import EventCard from '../components/EventCard.jsx';
import { mockEvents } from '../../../backend/src/mocks/vendorMock.js';

export default function Events() {
    const [searchParams, setSearchParams] = useSearchParams();
    const query = (searchParams.get('q') ?? '').trim();
    const searchTerm = query.toLowerCase();
    const now = Date.now();

    const events = mockEvents
        .filter((event) => {
            if (event.status !== 'PUBLISHED' || Date.parse(event.endAt) < now) {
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
        .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));

    function handleSubmit(event) {
        event.preventDefault();

        const form = new FormData(event.currentTarget);
        const nextQuery = String(form.get('q') ?? '').trim();

        setSearchParams(nextQuery ? { q: nextQuery } : {});
    }

    return (
        <section
            aria-labelledby="events-title"
            className="mx-auto min-h-[65vh] w-full max-w-6xl px-4 py-12 sm:py-16"
        >
            <h1
                id="events-title"
                className="text-3xl font-bold text-slate-900 sm:text-5xl"
            >
                อีเวนต์ทั้งหมด
            </h1>

            <form
                key={query}
                role="search"
                aria-label="ค้นหาในรายการอีเวนต์"
                onSubmit={handleSubmit}
                className="eh-search mt-6 max-w-2xl"
            >
                <label htmlFor="events-query" className="sr-only">
                    ค้นหาจากชื่องาน คำค้น หรือสถานที่
                </label>
                <input
                    id="events-query"
                    name="q"
                    type="search"
                    defaultValue={query}
                    maxLength={100}
                    placeholder="ชื่องาน คำค้น หรือสถานที่"
                />
                <button type="submit" className="eh-primary">ค้นหา</button>
            </form>

            <div className="my-6 flex flex-wrap items-center gap-4">
                <p role="status" className="text-sm text-slate-600">
                    {query
                        ? `พบ ${events.length} งานสำหรับ “${query}”`
                        : `ทั้งหมด ${events.length} งาน`}
                </p>

                {query && (
                    <Link to="/events" className="text-sm text-indigo-700 underline">
                        ล้างการค้นหา
                    </Link>
                )}
            </div>

            {events.length > 0 ? (
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {events.map((event) => (
                        <li key={event.id}>
                            <EventCard event={event} />
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="rounded-2xl bg-white p-6 text-slate-600">
                    {query
                        ? 'ลองค้นหาด้วยชื่ออีเวนต์หรือจังหวัดอื่น'
                        : 'ตอนนี้ยังไม่มีอีเวนต์ที่กำลังจะถึง'}
                </p>
            )}
        </section>
    );
}