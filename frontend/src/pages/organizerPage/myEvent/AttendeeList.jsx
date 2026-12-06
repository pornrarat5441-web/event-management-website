import { useState } from "react";
import { organizerEventPath } from "../../../api/organizerApi.js";
import { useOrganizerResource } from "../../../api/useOrganizerResource.js";
import { LoadState, PageControls, displayDate } from "../OrganizerWorkspace.jsx";

const admissionLabels = {
  VALID: "ใช้สิทธิ์ได้", USED: "เช็กอินแล้ว", SUSPENDED: "ระงับสิทธิ์",
  REFUNDED: "คืนเงินแล้ว", INVALIDATED: "ใช้สิทธิ์ไม่ได้",
};
const statuses = {
  ACTIVE: "ใช้งานได้", USED: "ใช้แล้ว", CANCELLED: "ยกเลิกแล้ว", EXPIRED: "หมดอายุ", REFUNDED: "คืนเงินแล้ว",
};

export default function AttendeeList({ eventId, revision }) {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({});
  const resource = useOrganizerResource(`${organizerEventPath(eventId, "attendees")}?${new URLSearchParams({ page, ...filters })}`, revision);

  return (
    <section className="space-y-4" aria-label="รายชื่อผู้เข้างาน">
      <h2 className="text-xl font-bold">รายชื่อผู้เข้างาน</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const next = {};
        for (const [key, value] of new FormData(event.currentTarget)) if (value.trim()) next[key] = value.trim();
        setFilters(next);
        setPage(1);
      }}>
        <label className="grid gap-1">ชื่อหรือเลขตั๋ว
          <input name="q" maxLength={100} type="search" className="rounded border bg-white p-2" />
        </label>
        {[["status", "สถานะตั๋ว", statuses], ["admissionStatus", "สิทธิ์เข้างาน", admissionLabels]].map(([name, label, options]) => (
          <label className="grid gap-1" key={name}>{label}
            <select className="rounded border bg-white p-2" name={name}>
              <option value="">ทั้งหมด</option>
              {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
        ))}
        <button type="submit" className="eh-primary">ค้นหารายชื่อ</button>
        <button type="button" className="text-indigo-800 underline" onClick={resource.retry}>โหลดรายชื่อล่าสุด</button>
      </form>
      <LoadState resource={resource}>
        {({ data, meta }) => (
          <>
            <p role="status">ตรงกับตัวกรอง {meta.totalItems} รายการ</p>
            {data.length ? (
              <div className="overflow-x-auto rounded-xl bg-white shadow">
                <table className="w-full min-w-[39rem] text-left text-sm">
                  <thead className="bg-slate-100"><tr>{["เลขตั๋ว", "ชื่อ", "ประเภทตั๋ว", "สิทธิ์เข้างาน", "ออกตั๋ว", "เช็กอิน"].map(label => (
                    <th key={label} scope="col" className="p-3">{label}</th>
                  ))}</tr></thead>
                  <tbody>{data.map(row => <tr key={row.ticketId} className="border-t">
                    <th scope="row" className="p-3">{row.ticketCode}</th><td className="p-3">{row.attendeeName ?? "—"}</td>
                    <td className="p-3">{row.ticketTypeName}</td><td className="p-3">{admissionLabels[row.admissionStatus]}</td>
                    <td className="p-3">{displayDate(row.issuedAt)}</td><td className="p-3">{row.checkedInAt ? displayDate(row.checkedInAt) : "—"}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <p>ไม่พบผู้เข้างานตามตัวกรอง</p>}
            <PageControls page={meta.page} hasNextPage={meta.page < meta.totalPages} onChange={setPage} />
          </>
        )}
      </LoadState>
    </section>
  );
}
