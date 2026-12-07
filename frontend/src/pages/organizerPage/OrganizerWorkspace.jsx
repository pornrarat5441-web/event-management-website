import { useState } from "react";
import { NavLink, useParams } from "react-router-dom";
import OrganizerNavbar from "../../components/OrganizerNavbar.jsx";
import OgSidebarLayout from "../../components/ogSidebarLayout.jsx";
import { organizerEventPath } from "../../api/organizerApi.js";
import { useOrganizerResource } from "../../api/useOrganizerResource.js";

export const eventStatuses = {
  DRAFT: "ฉบับร่าง",
  VENDOR_OPEN: "เปิดรับร้านค้า",
  PUBLISHED: "เผยแพร่แล้ว",
  ONGOING: "กำลังจัดงาน",
  COMPLETED: "จบงานแล้ว",
  CANCELLED: "ยกเลิกแล้ว",
};

const eventNavigation = [
  ["", "ภาพรวม"], ["booths", "จัดการบูธ"], ["vendors", "ร้านที่สมัคร"],
  ["tickets", "บัตรเข้าชม"], ["payments", "การชำระเงิน"], ["map", "แผนผัง"], ["analytics", "Analytics"],
];

export const date = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok",
});
export const money = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" });

export function displayDate(value) {
  return value ? date.format(new Date(value)) : "ยังไม่ได้ระบุ";
}

export function EventImage({ src, alt, className = "", fallback = "ยังไม่มีรูปภาพ" }) {
  const [failed, setFailed] = useState(null);
  if (!src || failed === src || !/^https?:\/\//i.test(src)) {
    return <p className={`flex items-center justify-center bg-slate-200 p-5 text-center text-slate-600 ${className}`}>{fallback}</p>;
  }
  return <img src={src} alt={alt} className={className} onError={() => setFailed(src)} />;
}

export function OrganizerFrame({ profileId, children }) {
  return (
    <>
      <OrganizerNavbar organizerProfileId={profileId} />
      <OgSidebarLayout organizerProfileId={profileId}>
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">{children}</div>
      </OgSidebarLayout>
    </>
  );
}

export function LoadState({ resource, notFound = "ไม่พบอีเวนต์ที่ต้องการ", children }) {
  if (resource.error) return (
    <div role="alert" className="rounded-xl border bg-white p-4 text-red-700">
      <p>{resource.error.status === 404 ? notFound : "โหลดข้อมูลไม่สำเร็จ"}</p>
      <button type="button" className="mt-2 underline" onClick={resource.retry}>ลองอีกครั้ง</button>
    </div>
  );
  if (!resource.result) return <p role="status">กำลังโหลดข้อมูล…</p>;
  return children(resource.result);
}

export function EventWorkspace({ title, children }) {
  const { id } = useParams();
  const resource = useOrganizerResource(organizerEventPath(id));
  const profileId = resource.result?.data.organizerProfileId;
  return (
    <OrganizerFrame profileId={profileId}>
      <LoadState resource={resource}>
        {({ data: event }) => (
          <>
            <div className="space-y-2">
              <p className="text-sm text-slate-600">{event.title} · {eventStatuses[event.status]}</p>
              <h1 className="break-words text-3xl font-bold text-slate-900">{title}</h1>
            </div>
            <nav aria-label="เมนูจัดการอีเวนต์" className="flex flex-wrap gap-2">
              {eventNavigation.map(([path, name]) => (
                <NavLink key={name} end={!path} to={`/organizer/event/details/${path ? path + "/" : ""}${event.id}`}
                  className={({ isActive }) => `rounded-full px-4 py-2 text-sm ${isActive ? "bg-indigo-800 text-white" : "bg-white text-indigo-800 shadow-sm"}`}>
                  {name}
                </NavLink>
              ))}
            </nav>
            {children(event, resource.retry)}
          </>
        )}
      </LoadState>
    </OrganizerFrame>
  );
}

export function PageControls({ page, hasNextPage, onChange }) {
  if (page === 1 && !hasNextPage) return null;
  return (
    <nav aria-label="แบ่งหน้า" className="flex items-center gap-4">
      <button className="underline disabled:opacity-40" type="button" disabled={page === 1} onClick={() => onChange(page - 1)}>ก่อนหน้า</button>
      <span>หน้า {page}</span>
      <button className="underline disabled:opacity-40" type="button" disabled={!hasNextPage} onClick={() => onChange(page + 1)}>ถัดไป</button>
    </nav>
  );
}
