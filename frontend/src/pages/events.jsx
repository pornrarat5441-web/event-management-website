import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getEventCategories } from '../api/eventsApi.js';
import EventResults from '../components/EventResults.jsx';

export default function Events() {
    const [params, setParams] = useSearchParams();

    const query = (params.get('q') ?? '').trim();

    const [categories, setCategories] = useState(null);
    const [categoryError, setCategoryError] = useState(false);
    const [categoryAttempt, setCategoryAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        getEventCategories(controller.signal).then(
            data => {
                if (!controller.signal.aborted) setCategories(data);
            },
            () => {
                if (!controller.signal.aborted) setCategoryError(true);
            },
        );
        return () => controller.abort();
    }, [categoryAttempt]);

    function handleSubmit(event) {
        event.preventDefault();

        const form = new FormData(event.currentTarget);
        const next = new URLSearchParams();
        for (const name of ['q', 'category', 'province', 'from', 'to']) {
            const value = String(form.get(name) ?? '').trim();
            if (value) next.set(name, value);
        }

        setParams(next);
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
                key={['q', 'category', 'province', 'from', 'to'].map(name => params.get(name)).join('|')}
                role="search"
                aria-label="ค้นหาในรายการอีเวนต์"
                onSubmit={handleSubmit}
                className="mt-6 space-y-4"
            >
                <label
                    htmlFor="events-query"
                    className="sr-only"
                >
                    ชื่องาน หมวดหมู่ หรือสถานที่
                </label>

                <div className="eh-search max-w-2xl">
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
                </div>

                <div className="grid max-w-3xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="grid gap-1 text-sm">
                        หมวดหมู่
                        <select name="category" defaultValue={params.get('category') ?? ''} className="rounded-lg border px-2 py-2">
                            <option value="">ทุกหมวดหมู่</option>
                            {!categories?.some(category => category.id === params.get('category')) && params.get('category') && (
                                <option value={params.get('category')}>หมวดหมู่ที่เลือก</option>
                            )}
                            {categories?.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1 text-sm">
                        จังหวัด
                        <input name="province" maxLength={100} defaultValue={params.get('province') ?? ''} className="rounded-lg border px-2 py-2" />
                    </label>
                    <label className="grid gap-1 text-sm">
                        วันเริ่มจัดงานตั้งแต่
                        <input name="from" type="date" defaultValue={params.get('from') ?? ''} className="rounded-lg border px-2 py-2" />
                    </label>
                    <label className="grid gap-1 text-sm">
                        วันเริ่มจัดงานถึง
                        <input name="to" type="date" defaultValue={params.get('to') ?? ''} className="rounded-lg border px-2 py-2" />
                    </label>
                </div>
                {categoryError && (
                    <p role="alert">
                        โหลดหมวดหมู่ไม่สำเร็จ{' '}
                        <button type="button" className="underline" onClick={() => {
                            setCategoryError(false);
                            setCategoryAttempt(attempt => attempt + 1);
                        }}>
                            ลองอีกครั้ง
                        </button>
                    </p>
                )}
            </form>

            {['q', 'category', 'province', 'from', 'to'].some(name => params.has(name)) && (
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