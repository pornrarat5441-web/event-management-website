import { useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useNotifications } from "../api/NotificationsProvider.jsx";

const bangkok = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
const id = value => typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value);

function destination(user, notice, vendorProfileId) {
  if (user.role === "VISITOR" && id(notice.relatedTicketOrderId)) return `/orders/${notice.relatedTicketOrderId}`;
  if (user.role === "ORGANIZER" && id(notice.relatedEventId)) {
    if (id(notice.relatedPayoutId)) return `/organizer/event/details/payments/payouts/${notice.relatedEventId}?payoutId=${notice.relatedPayoutId}`;
    return `/organizer/event/details/${notice.relatedEventId}`;
  }
  if (user.role === "VENDOR" && id(vendorProfileId) && id(notice.relatedVendorApplicationId)) {
    return `/vendors/${vendorProfileId}/history?applicationId=${notice.relatedVendorApplicationId}`;
  }
  return null;
}

export default function NotificationCenter({ vendorProfileId }) {
  const state = useNotifications();
  const panel = useRef(null);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  const [page, setPage] = useState(1);
  if (!state) return null;

  function load(nextPage, nextUnread = unread) {
    setPage(nextPage);
    setUnread(nextUnread);
    state.refresh({ page: nextPage, unread: nextUnread });
  }

  return (
    <div className="inline-flex">
      <button type="button" className="relative rounded-full p-2 text-indigo-900" aria-label="การแจ้งเตือน"
        aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId} onClick={() => {
          load(1, false);
          panel.current.showModal();
          setOpen(true);
        }}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" />
        </svg>
        {state.unreadCount > 0 && <span className="absolute -top-1 left-4 rounded-full bg-indigo-900 px-1.5 text-xs text-white"
          aria-label={`ยังไม่อ่าน ${state.unreadCount} รายการ`}>{state.unreadCount > 99 ? "99+" : state.unreadCount}</span>}
      </button>
      <dialog id={panelId} ref={panel} aria-labelledby={`${panelId}-title`} onClose={() => setOpen(false)}
        className="m-auto max-h-[85vh] w-[min(92vw,33rem)] space-y-4 rounded-2xl bg-white p-5 text-slate-900 backdrop:bg-slate-900/50">
        <div className="flex items-center justify-between gap-4">
          <h2 id={`${panelId}-title`} className="text-xl font-bold">การแจ้งเตือน</h2>
          <button type="button" className="underline" onClick={() => panel.current.close()}>ปิด</button>
        </div>
        <div className="flex gap-3">
          <button type="button" className="rounded-lg border px-2 py-1 aria-pressed:bg-indigo-100"
            aria-pressed={!unread} onClick={() => load(1, false)}>ทั้งหมด</button>
          <button type="button" className="rounded-lg border px-2 py-1 aria-pressed:bg-indigo-100"
            aria-pressed={unread} onClick={() => load(1, true)}>ยังไม่อ่าน</button>
          {state.unreadCount !== null && <p className="text-sm">ยังไม่อ่าน {state.unreadCount} รายการ</p>}
        </div>
        {state.pending && <p role="status">กำลังโหลดการแจ้งเตือน…</p>}
        {state.error && <p role="alert">{state.error} <button type="button" className="underline" onClick={() => load(page)}>ลองอีกครั้ง</button></p>}
        {state.markError && <p role="alert">{state.markError}</p>}
        {state.data && <>
          {state.data.data.length ? <ul className="divide-y">{state.data.data.map(notice => {
            const href = destination(state.user, notice, vendorProfileId);
            return <li className="space-y-1 py-3" key={notice.id}>
              <p className="break-words font-semibold">{notice.title}</p>
              <p className="whitespace-pre-wrap break-words text-sm">{notice.message}</p>
              <time className="text-sm text-slate-600" dateTime={notice.createdAt}>{bangkok.format(new Date(notice.createdAt))}</time>
              <div className="flex flex-wrap gap-3 text-sm">
                {href && <Link className="text-indigo-800 underline" to={href} onClick={() => panel.current.close()}>ดูรายการที่เกี่ยวข้อง</Link>}
                {!notice.isRead && <button type="button" disabled={state.marking} className="text-indigo-800 underline"
                  onClick={() => state.markRead(notice.id)}>ทำเครื่องหมายว่าอ่านแล้ว</button>}
              </div>
            </li>;
          })}</ul> : <p role="status">ไม่มีการแจ้งเตือนในหน้านี้</p>}
          {(page > 1 || page < state.data.meta.totalPages) && <nav className="flex items-center gap-4" aria-label="แบ่งหน้าการแจ้งเตือน">
            <button type="button" className="underline disabled:opacity-40" disabled={page === 1} onClick={() => load(page - 1)}>ก่อนหน้า</button>
            <span>หน้า {page}</span>
            <button type="button" className="underline disabled:opacity-40" disabled={page >= state.data.meta.totalPages}
              onClick={() => load(page + 1)}>ถัดไป</button>
          </nav>}
        </>}
      </dialog>
    </div>
  );
}
