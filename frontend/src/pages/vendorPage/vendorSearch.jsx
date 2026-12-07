import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getPublicEvents } from "../../api/eventsApi.js";
import { CategoryChips, HeroArtwork, SearchIcon } from "../../components/PublicDiscovery.jsx";
import EventCard from "../../components/EventCard.jsx";
import { useAuth } from "../../api/AuthProvider.jsx";

export default function VendorSearch() {
  const { user } = useAuth();
  return <VendorSearchResults key={user.id} />;
}

function VendorSearchResults() {
  const { authenticatedFetch } = useAuth();
  const [params, setParams] = useSearchParams();
  const filterForm = useRef(null);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const query = params.toString();
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const bookable = params.get("bookable") !== "false";

  useEffect(() => {
    const filters = new URLSearchParams(query);
    const from = filters.get("from");
    const to = filters.get("to");
    const controller = new AbortController();
    getPublicEvents({
      q: filters.get("q"), categoryId: filters.get("category"), province: filters.get("province"),
      startFrom: from ? from + "T00:00:00+07:00" : undefined,
      startTo: to ? to + "T23:59:59.999+07:00" : undefined,
      page, pageSize: 12, bookableForMe: bookable, authenticatedFetch, signal: controller.signal,
    }).then(
      data => { if (!controller.signal.aborted) setResult({ query, attempt, data }); },
      error => { if (!controller.signal.aborted) setResult({ query, attempt, error }); },
    );
    return () => controller.abort();
  }, [authenticatedFetch, query, page, bookable, attempt]);

  function applyFilters(event) {
    event.preventDefault();
    updateFilters(event.currentTarget);
  }

  function updateFilters(form, selectedCategory) {
    const values = new FormData(form);
    if (selectedCategory !== undefined) values.set("category", selectedCategory);
    const next = new URLSearchParams();
    for (const name of ["q", "category", "province", "from", "to"]) {
      const value = String(values.get(name) || "").trim();
      if (value) next.set(name, value);
    }
    if (!values.has("bookable")) next.set("bookable", "false");
    setParams(next);
  }

  function pageLink(value) {
    const next = new URLSearchParams(params);
    if (value > 1) next.set("page", value);
    else next.delete("page");
    return { search: next.toString() };
  }

  const current = result?.query === query && result.attempt === attempt ? result : null;
  return (
    <div className="eh-home eh-public-content min-h-screen bg-[#FAFAFF]">
      <form key={query} ref={filterForm} role="search" aria-label="ค้นหาพื้นที่ร้านค้า" onSubmit={applyFilters}>
        <section className="eh-hero eh-homepage-hero" aria-labelledby="vendor-search-title">
          <div className="eh-hero-copy">
            <h1 id="vendor-search-title">ค้นหาอีเวนต์<br />สำหรับร้านค้า</h1>
            <p>ค้นพบงานที่เหมาะกับร้านของคุณ แล้วเลือกพื้นที่จองบูธได้เลย</p>
            <div className="eh-home-search-slot">
              <div className="eh-search eh-home-search">
                <label htmlFor="vendor-search-query" className="sr-only">ชื่องาน หมวดหมู่ หรือสถานที่</label>
                <input id="vendor-search-query" type="search" name="q" maxLength={100}
                  defaultValue={params.get("q") || ""} placeholder="ชื่องาน หมวดหมู่ หรือสถานที่" />
                <button type="submit" className="eh-search-icon" aria-label="ค้นหาอีเวนต์"><SearchIcon /></button>
              </div>
            </div>
          </div>
          <HeroArtwork />
        </section>

        <input type="hidden" name="category" value={params.get("category") || ""} />
        <CategoryChips category={params.get("category") || ""}
          onSelect={id => updateFilters(filterForm.current, id)} />

        <section
          className="eh-content"
          style={{ paddingBlock: '0.75rem' }}
          aria-label="ตัวกรองเพิ่มเติม"
        >
          <div className="grid items-end gap-3 rounded-2xl border border-[#E2E1EF] bg-white/90 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1 text-sm font-medium">จังหวัด
              <input className="min-w-0 rounded-xl border border-[#DCDCED] bg-white p-2.5" name="province" maxLength={100} defaultValue={params.get("province") || ""} placeholder="ทุกจังหวัด" />
            </label>
            <label className="grid gap-1 text-sm font-medium">วันเริ่มจัดงานตั้งแต่
              <input className="min-w-0 rounded-xl border border-[#DCDCED] bg-white p-2.5" name="from" type="date" defaultValue={params.get("from") || ""} />
            </label>
            <label className="grid gap-1 text-sm font-medium">วันเริ่มจัดงานถึง
              <input className="min-w-0 rounded-xl border border-[#DCDCED] bg-white p-2.5" name="to" type="date" defaultValue={params.get("to") || ""} />
            </label>
            <button type="submit" className="eh-primary text-center">ค้นหา</button>
            <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4">
              <input type="checkbox" name="bookable" defaultChecked={bookable} aria-describedby="vendor-bookable-help" />เฉพาะงานที่ฉันจองได้
            </label>
            <p id="vendor-bookable-help" className="text-sm text-slate-600 sm:col-span-2 lg:col-span-4">
              แสดงเฉพาะงานที่เปิดจอง ตรงกับหมวดหมู่ร้านค้าของคุณ และมีบูธให้จอง เมื่อเปิดตัวเลือกนี้
            </p>
          </div>
        </section>
      </form>
      <section className="eh-content space-y-6 py-8">
        {!current && <p role="status">กำลังโหลดข้อมูลอีเวนต์…</p>}
        {current?.error && (
          <div role="alert" className="rounded-xl bg-white p-5 text-red-700">
            โหลดอีเวนต์ไม่สำเร็จ <button type="button" className="underline" onClick={() => setAttempt(attempt + 1)}>ลองอีกครั้ง</button>
          </div>
        )}
        {current?.data && (
          <>
            <h2 className="text-2xl font-bold">พบ {current.data.meta.totalItems} งาน</h2>
            {!current.data.data.length && <p role="status">ไม่พบงานอีเวนต์ที่ตรงกับตัวกรอง</p>}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {current.data.data.map(event => <EventCard key={event.id} event={event} enhanced vendor />)}
            </div>
            {(page > 1 || page < current.data.meta.totalPages) && (
              <nav aria-label="แบ่งหน้า" className="flex gap-4">
                {page > 1 && <Link className="underline" to={pageLink(page - 1)}>ก่อนหน้า</Link>}
                <span>หน้า {page}</span>
                {page < current.data.meta.totalPages && <Link className="underline" to={pageLink(page + 1)}>ถัดไป</Link>}
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
