import { Link, useParams, useSearchParams } from "react-router-dom";
import { useOrganizerResource } from "../../api/useOrganizerResource.js";
import {
  OrganizerFrame, LoadState, EventImage, PageControls, displayDate, eventStatuses,
} from "./OrganizerWorkspace.jsx";

export default function OrganizerOwnedEvents({ mode }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const profile = useOrganizerResource("/api/me/organizer-profile");
  const profileId = profile.result?.data.id;
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const status = params.get("status") || (mode === "history" ? "COMPLETED,CANCELLED" : "");
  const q = params.get("q") || "";
  const query = new URLSearchParams({ page, limit: mode === "dashboard" ? 6 : 12 });
  if (mode === "dashboard") query.set("upcoming", "true");
  if (status) query.set("status", status);
  if (q) query.set("q", q);
  const events = useOrganizerResource(profileId === id ? `/api/organizer/events?${query}` : null);
  const title = mode === "history" ? "ประวัติงานทั้งหมด" : mode === "dashboard" ? "Dashboard รวม" : "My Events";

  function search(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    if (values.get("q")?.trim()) next.set("q", values.get("q").trim());
    if (values.get("status")) next.set("status", values.get("status"));
    setParams(next);
  }

  return (
    <OrganizerFrame profileId={profileId}>
      <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
      <LoadState resource={profile} notFound="ไม่พบข้อมูลผู้จัดงาน">
        {({ data: organizer }) => organizer.id !== id ? (
          <div role="alert">
            <p>ไม่พบข้อมูลผู้จัดงาน</p>
            <Link className="underline" to={`/organizer/events/${organizer.id}`}>ไปยังงานของฉัน</Link>
          </div>
        ) : (
          <>
            <p>{organizer.organizationName}</p>
            {mode === "dashboard" ? (
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="text-xl font-semibold">งานที่กำลังจะมาถึง</h2>
                <Link className="text-indigo-800 underline" to={`/organizer/events/${id}`}>ดูงานของฉันทั้งหมด</Link>
              </div>
            ) : (
              <form key={q + status} className="flex flex-wrap items-end gap-3" onSubmit={search}>
                <label className="grid gap-1">ค้นหางาน
                  <input name="q" type="search" maxLength={100} defaultValue={q} className="rounded-lg border bg-white p-2" />
                </label>
                <label className="grid gap-1">สถานะ
                  <select name="status" defaultValue={status} className="rounded-lg border bg-white p-2">
                    {mode === "history" ? <option value="COMPLETED,CANCELLED">ประวัติทั้งหมด</option> : <option value="">ทุกสถานะ</option>}
                    {Object.entries(eventStatuses).filter(([value]) => mode !== "history" || ["COMPLETED", "CANCELLED"].includes(value))
                      .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <button type="submit" className="eh-primary">ค้นหา</button>
              </form>
            )}
            <LoadState resource={events}>
              {({ data, pagination }) => (
                <>
                  {data.length === 0 && <p role="status">ยังไม่มีอีเวนต์</p>}
                  <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {data.map(event => (
                      <article key={event.id} className="overflow-hidden rounded-xl bg-white shadow">
                       <Link to={`/organizer/event/details/${event.id}`} className="block">
                        <EventImage src={event.coverImageUrl} alt={event.title} className="aspect-video w-full object-cover" />
                        <div className="space-y-2 p-5">
                          <p className="text-sm text-indigo-800">{eventStatuses[event.status]}</p>
                          <h2 className="break-words text-xl font-bold">{event.title}</h2>
                          <p>{displayDate(event.startAt)}</p>
                          {event.shortDescription && <p>{event.shortDescription}</p>}
                        </div>
                       </Link>
                       {mode === "dashboard" && <Link className="mx-5 mb-4 inline-block text-sm text-indigo-800 underline"
                         to={`/organizer/event/details/analytics/${event.id}`}>ดูสถิติอีเวนต์</Link>}
                      </article>
                    ))}
                  </div>
                  <PageControls page={pagination.page} hasNextPage={pagination.hasNextPage} onChange={value => {
                    const next = new URLSearchParams(params);
                    next.set("page", value);
                    setParams(next);
                  }} />
                </>
              )}
            </LoadState>
          </>
        )}
      </LoadState>
    </OrganizerFrame>
  );
}
