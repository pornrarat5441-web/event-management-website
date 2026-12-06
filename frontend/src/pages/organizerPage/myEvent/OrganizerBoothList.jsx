import { ApplicationDetail } from "./organizerEventVendorManagement.jsx";
import { useState } from "react";
import { organizerEventPath } from "../../../api/organizerApi.js";
import { useOrganizerResource } from "../../../api/useOrganizerResource.js";
import { EventImage, LoadState, PageControls, displayDate, money } from "../OrganizerWorkspace.jsx";

const statusLabels = {
  AVAILABLE: "ว่าง", PAYMENT_HOLD: "รอชำระเงิน", RESERVED_PENDING_REVIEW: "รอผู้จัดตรวจสอบ",
  RESERVED: "จองแล้ว", REFUND_HOLD: "รอคืนเงิน", UNAVAILABLE: "ไม่พร้อมใช้งาน",
};

export default function OrganizerBoothList({ event, showMap = false }) {
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({});
  const [inventory, setInventory] = useState(null);
  const resource = useOrganizerResource(organizerEventPath(event.id, "booths")
    + "?" + new URLSearchParams({ page, ...filters }));
  // Retain filter options while the next owned result page loads.
  if (resource.result && resource.result !== inventory) setInventory(resource.result);

  function filter(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const next = {};
    for (const name of ["status", "zoneId", "boothTypeId"]) {
      const value = values.get(name);
      if (value) next[name] = value;
    }
    setPage(1);
    setFilters(next);
  }

  return (
    <>
      {showMap && <EventImage src={event.floorPlanImageUrl} alt={`แผนผัง ${event.title}`}
        className="max-h-[650px] w-full rounded-2xl bg-white object-contain" fallback="ยังไม่มีแผนผังสำหรับอีเวนต์นี้" />}
      {inventory && (
        <form onSubmit={filter} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">สถานะบูธ
            <select name="status" className="rounded-lg border bg-white p-2">
              <option value="">ทุกสถานะ</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {[["zoneId", "โซน", inventory.zones], ["boothTypeId", "ประเภทบูธ", inventory.boothTypes]].map(([name, label, options]) => (
            <label key={name} className="grid gap-1">{label}
              <select name={name} className="rounded-lg border bg-white p-2">
                <option value="">ทั้งหมด</option>
                {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </label>
          ))}
          <button type="submit" className="eh-primary">กรอง</button>
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
      {selected && <section className="rounded-xl bg-white p-4" aria-label="ตรวจสอบใบสมัครบูธ">
        <button type="button" className="underline" onClick={() => setSelected(null)}>ปิดใบสมัคร</button>
        <ApplicationDetail key={selected} id={selected} onSaved={message => { setNotice(message); resource.retry(); }} />
      </section>}
      <LoadState resource={resource}>
        {({ data, meta }) => (
          <>
            {data.length ? (
              <div className="overflow-x-auto rounded-2xl bg-white shadow">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="bg-slate-100">
                    <tr>{["บูธ", "โซนและประเภท", "ราคา", "สถานะ", "ร้านค้า"].map(label => <th key={label} className="p-3" scope="col">{label}</th>)}</tr>
                  </thead>
                  <tbody>
                    {data.map(booth => (
                      <tr key={booth.id} className="border-t border-slate-100 align-top">
                        <th scope="row" className="p-3">{booth.boothCode}{booth.boothName && <p className="font-normal">{booth.boothName}</p>}</th>
                        <td className="p-3">
                          {booth.zone?.name || "ยังไม่ได้ระบุโซน"} · {booth.boothType.name}
                          {booth.boothType.widthM != null && booth.boothType.depthM != null && <p>{booth.boothType.widthM} × {booth.boothType.depthM} ม.</p>}
                        </td>
                        <td className="p-3">{money.format(booth.boothType.price)}</td>
                        <td className="p-3">
                          <span className="rounded-full bg-slate-100 px-2 py-1">{statusLabels[booth.status]}</span>
                          {booth.storedStatus !== booth.status && <p className="mt-1 text-slate-600">เวลาถือบูธหมดแล้ว รอปรับข้อมูล</p>}
                          {booth.holdExpiresAt && <p className="mt-1">{displayDate(booth.holdExpiresAt)}</p>}
                        </td>
                        <td className="p-3">
                          {booth.vendor?.shopName || "—"}
                          {booth.currentApplicationId && (
                            <button type="button" className="block text-indigo-800 underline" onClick={() => setSelected(booth.currentApplicationId)}>
                              ใบสมัคร #{booth.currentApplicationId}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p role="status">ไม่พบบูธตามตัวกรอง</p>}
            <PageControls page={meta.page} hasNextPage={meta.page < meta.totalPages} onChange={setPage} />
          </>
        )}
      </LoadState>
    </>
  );
}
