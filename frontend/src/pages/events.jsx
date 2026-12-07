import { categoryLabel } from '../components/categoryLabel.js';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getEventCategories } from '../api/eventsApi.js';
import { useAuth } from '../api/AuthProvider.jsx';
import EventResults from '../components/EventResults.jsx';
import { SearchIcon } from '../components/PublicDiscovery.jsx';

const filterNames = ['q', 'category', 'province', 'from', 'to'];

export default function Events() {
    const [params, setParams] = useSearchParams();
    const { user } = useAuth();
    const purchase = user?.role === 'VISITOR' && params.get('intent') === 'purchase';
    const query = (params.get('q') ?? '').trim();
    const category = params.get('category') ?? '';
    const active = filterNames.some(name => params.has(name));
    const clearParams = new URLSearchParams(params);
    for (const name of [...filterNames, 'page']) clearParams.delete(name);

    const [categories, setCategories] = useState(null);
    const [categoryError, setCategoryError] = useState(false);
    const [categoryAttempt, setCategoryAttempt] = useState(0);
    const [dateError, setDateError] = useState(false);
    const filterSummary = [
        query && `คำค้น “${query}”`,
        category && (categoryLabel(categories?.find(item => item.id === category)?.name ?? 'หมวดหมู่ที่เลือก')),
        params.get('province'),
        params.get('from') && `ตั้งแต่ ${params.get('from')}`,
        params.get('to') && `ถึง ${params.get('to')}`,
    ].filter(Boolean).join(' · ');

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
        const from = form.get('from');
        const to = form.get('to');
        if (from && to && from > to) {
            setDateError(true);
            return;
        }
        const next = new URLSearchParams(clearParams);
        for (const name of filterNames) {
            const value = String(form.get(name) ?? '').trim();
            if (value) next.set(name, value);
        }
        setDateError(false);
        setParams(next);
    }

    return (
        <section aria-labelledby="events-title" className="eh-content eh-public-listing">
            <h1 id="events-title">{purchase ? 'การซื้อบัตร' : 'อีเวนต์ทั้งหมด'}</h1>
            {purchase && <p className="mt-2 text-slate-600">
                เลือกอีเวนต์ที่มีบัตรเปิดให้จอง แล้วเลือกประเภทบัตรในหน้าถัดไป
            </p>}
            <form
                key={filterNames.map(name => params.get(name)).join('|')}
                role="search"
                aria-label="ค้นหาในรายการอีเวนต์"
                className="eh-listing-toolbar"
                onSubmit={handleSubmit}
                onChange={() => setDateError(false)}
            >
                <label>
                    ค้นหาอีเวนต์
                    <input name="q" type="search" defaultValue={query} maxLength={100} placeholder="ชื่องาน หมวดหมู่ หรือสถานที่" />
                </label>
                <label>
                    หมวดหมู่
                    <select name="category" defaultValue={category}>
                        <option value="">ทุกหมวดหมู่</option>
                        {category && !categories?.some(item => item.id === category) && (
                            <option value={category}>หมวดหมู่ที่เลือก</option>
                        )}
                        {categories?.map(item => <option key={item.id} value={item.id}>{categoryLabel(item.name)}</option>)}
                    </select>
                </label>
                <label>
                    จังหวัด
                    <input name="province" maxLength={100} defaultValue={params.get('province') ?? ''} placeholder="ทุกจังหวัด" />
                </label>
                <label>
                    วันเริ่มจัดงานตั้งแต่
                    <input name="from" type="date" defaultValue={params.get('from') ?? ''} aria-invalid={dateError || undefined} />
                </label>
                <label>
                    วันเริ่มจัดงานถึง
                    <input name="to" type="date" defaultValue={params.get('to') ?? ''} aria-invalid={dateError || undefined} />
                </label>
                <button type="submit" className="eh-search-icon" aria-label="ค้นหาอีเวนต์"><SearchIcon /></button>
            </form>
            {dateError && <p className="mt-3 text-red-700" role="alert">วันที่สิ้นสุดการค้นหาต้องตรงกับหรือมาหลังวันที่เริ่มค้นหา</p>}
            {categoryError && (
                <p className="mt-3" role="alert">
                    โหลดหมวดหมู่ไม่สำเร็จ{' '}
                    <button type="button" className="eh-text-action" onClick={() => {
                        setCategoryError(false);
                        setCategoryAttempt(attempt => attempt + 1);
                    }}>ลองอีกครั้ง</button>
                </p>
            )}
            {active && <div className="eh-filter-summary">
                {filterSummary && <p>{filterSummary}</p>}
                <Link to={{ pathname: '/events', search: clearParams.toString() }} className="eh-text-action"
                    onClick={() => setDateError(false)}>ล้างการค้นหา</Link>
            </div>}
            <EventResults query={query} enhanced={!user || user.role === 'VISITOR'} purchase={purchase} />
        </section>
    );
}
