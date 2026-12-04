import { Link, useSearchParams } from 'react-router-dom';
import EventResults from '../components/EventResults.jsx';

export default function Events() {
    const [params, setParams] = useSearchParams();

    const query = (params.get('q') ?? '').trim();

    function handleSubmit(event) {
        event.preventDefault();

        const form = new FormData(event.currentTarget);
        const q = String(form.get('q') ?? '').trim();

        setParams(q ? { q } : {});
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

            {/* Search Bar */}
            <form
                key={`search-form-${query}`}
                role="search"
                aria-label="ค้นหาในรายการอีเวนต์"
                onSubmit={handleSubmit}
                className="eh-search mt-6 max-w-2xl"
            >
                <label
                    htmlFor="events-query"
                    className="sr-only"
                >
                    ชื่องาน หมวดหมู่ หรือสถานที่
                </label>

                <input
                    id="events-query"
                    name="q"
                    type="search"
                    defaultValue={query}
                    maxLength={100}
                    placeholder="ชื่องาน หมวดหมู่ หรือสถานที่"
                />

                <button
                    type="submit"
                    className="eh-primary"
                >
                    ค้นหา
                </button>
            </form>

            {query && (
                <Link
                    to="/events"
                    className="mt-4 inline-block text-sm text-indigo-700 underline"
                >
                    ล้างการค้นหา
                </Link>
            )}

            <EventResults
                key={`event-results-${query}`}
                query={query}
            />
        </section>
    );
}