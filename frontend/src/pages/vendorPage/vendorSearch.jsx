import { categoryLabel } from '../../components/categoryLabel.js';
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getEventCategories, getPublicEvents } from "../../api/eventsApi.js";
import { useAuth } from "../../api/AuthProvider.jsx";

const dateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
});

export default function VendorSearch() {
  const { user } = useAuth();
  return <VendorSearchResults key={user.id} />;
}

function VendorSearchResults() {
  const { authenticatedFetch } = useAuth();
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState(null);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const query = params.toString();
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const bookable = params.get("bookable") !== "false";

  useEffect(() => {
    const controller = new AbortController();
    getEventCategories(controller.signal)
      .then(data => { if (!controller.signal.aborted) setCategories(data); })
      .catch(() => { if (!controller.signal.aborted) setCategories(false); });
    return () => controller.abort();
  }, [attempt]);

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
    const values = new FormData(event.currentTarget);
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
  const categoryOptions = categories || [];
  return (
    <div className="min-h-screen bg-slate-100">
      <section className="eh-hero"><h1>ค้นหาอีเวนต์ที่คุณสนใจ</h1></section>
      <section className="bg-gradient-to-br from-[#3C5DA0] via-[#6B7BB8] to-[#A99DD0] p-6">
        <form key={query} role="search" className="mx-auto grid max-w-6xl gap-4 rounded-2xl bg-white/90 p-5 shadow-lg sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={applyFilters}>
          <label className="grid gap-1">ค้นหาอีเวนต์
            <input className="rounded-lg border bg-white p-2" type="search" name="q" maxLength={100} defaultValue={params.get("q") || ""} />
          </label>
          <label className="grid gap-1">หมวดหมู่อีเวนต์
            <select className="rounded-lg border bg-white p-2" name="category" defaultValue={params.get("category") || ""}>
              <option value="">ทุกหมวดหมู่</option>
              {!categoryOptions.some(category => category.id === params.get("category")) && params.get("category")
                && <option value={params.get("category")}>หมวดหมู่ที่เลือก</option>}
              {categoryOptions.map(category => <option key={category.id} value={category.id}>{categoryLabel(category.name)}</option>)}
            </select>
          </label>
          <label className="grid gap-1">จังหวัด
            <input className="rounded-lg border bg-white p-2" name="province" maxLength={100} defaultValue={params.get("province") || ""} />
          </label>
          <label className="grid gap-1">วันเริ่มจัดงานตั้งแต่
            <input className="rounded-lg border bg-white p-2" name="from" type="date" defaultValue={params.get("from") || ""} />
          </label>
          <label className="grid gap-1">วันเริ่มจัดงานถึง
            <input className="rounded-lg border bg-white p-2" name="to" type="date" defaultValue={params.get("to") || ""} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2"><input type="checkbox" name="bookable" defaultChecked={bookable} aria-describedby="vendor-bookable-help" />เฉพาะงานที่ฉันจองได้</label>
            <button type="submit" className="eh-primary">ค้นหา</button>
          </div>
          <p id="vendor-bookable-help" className="text-sm text-slate-600 sm:col-span-2 lg:col-span-3">
            แสดงเฉพาะงานที่เปิดจอง ตรงกับหมวดหมู่ร้านค้าของคุณ และมีบูธให้จอง
          </p>
          {categories === false && <p role="alert">โหลดหมวดหมู่ไม่สำเร็จ <button type="button" className="underline" onClick={() => setAttempt(attempt + 1)}>ลองอีกครั้ง</button></p>}
        </form>
      </section>
      <section className="mx-auto max-w-6xl space-y-6 p-6">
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
              {current.data.data.map(event => <VendorEventCard key={event.id} event={event} />)}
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

function VendorEventCard({ event }) {
  const [broken, setBroken] = useState(false);
  return (
    <article className="flex flex-col overflow-hidden rounded-xl bg-white shadow-lg">
      {event.coverImageUrl && !broken
        ? <img className="aspect-video w-full object-cover" src={event.coverImageUrl} alt="" onError={() => setBroken(true)} />
        : <p className="grid aspect-video place-items-center bg-slate-200">ไม่มีรูปภาพปก</p>}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="break-words text-xl font-bold">{event.title}</h3>
        <p>{dateFormatter.format(new Date(event.startAt))} – {dateFormatter.format(new Date(event.endAt))}</p>
        <p>{event.venueName || event.province || "ไม่ระบุสถานที่"}</p>
        <p>{event.status === "VENDOR_OPEN" ? "เปิดรับร้านค้า" : event.status === "PUBLISHED" ? "เผยแพร่แล้ว" : "ดูสถานะในรายละเอียด"}</p>
        <p className="flex-1">บูธว่าง {event.availableBoothCount} บูธ</p>
        <Link to={`/vendor/events/${encodeURIComponent(event.slug)}`} className="eh-primary text-center">ดูรายละเอียดและเลือกจองบูธ</Link>
      </div>
    </article>
  );
}
