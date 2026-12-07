import { useId, useRef, useState } from "react";
import { useAuth } from "../../../api/AuthProvider.jsx";
import { organizerEventPath, organizerRequest } from "../../../api/organizerApi.js";
import { useOrganizerResource } from "../../../api/useOrganizerResource.js";
import { EventWorkspace, LoadState, PageControls, displayDate, money } from "../OrganizerWorkspace.jsx";

const statuses = {
  PENDING_PAYMENT: "รอชำระเงิน", PAYMENT_EXPIRED: "หมดเวลาชำระเงิน",
  PAID_PENDING_REVIEW: "ชำระแล้ว รอผู้จัดตรวจสอบ", CONFIRMED: "ยืนยันแล้ว",
  REJECTED: "ไม่ผ่านการพิจารณา", CANCELLED: "ยกเลิกแล้ว",
};
const financialStatuses = {
  PENDING: "รอดำเนินการ", PAID: "ชำระแล้ว", FAILED: "ไม่สำเร็จ", EXPIRED: "หมดอายุ",
  CANCELLED: "ยกเลิกแล้ว", PROCESSING: "กำลังดำเนินการ", COMPLETED: "เสร็จสิ้น",
};

const boothStates = { RESERVED: "จองแล้ว", RESERVED_PENDING_REVIEW: "รอผู้จัดตรวจสอบ", REFUND_HOLD: "ถือบูธระหว่างคืนเงิน" };

function ReviewActions({ application, refresh }) {
  const { authenticatedFetch } = useAuth();
  const dialog = useRef(null);
  const request = useRef(null);
  const sending = useRef(false);
  const title = useId();
  const [action, setAction] = useState("approve");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function open(nextAction) {
    setAction(nextAction);
    setError("");
    dialog.current.showModal();
  }

  async function submit(event) {
    event.preventDefault();
    if (sending.current || (action === "reject" && !reason.trim())) return;
    const body = JSON.stringify(action === "reject" ? { rejectionReason: reason.trim() } : {});
    if (request.current && (request.current.action !== action || request.current.body !== body)) {
      setError("กรุณาลองส่งคำขอเดิมอีกครั้งเพื่อยืนยันผล");
      return;
    }
    request.current ??= { action, body, key: crypto.randomUUID() };
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await organizerRequest(authenticatedFetch, `/api/vendor-applications/${application.id}/${action}`, {
        method: "POST", body, headers: { "Content-Type": "application/json", "Idempotency-Key": request.current.key },
      });
      request.current = null;
      dialog.current?.close();
      refresh(action === "approve" ? "อนุมัติใบสมัครแล้ว" : "ปฏิเสธใบสมัครและรับเรื่องคืนเงินแล้ว");
    } catch (failure) {
      if (failure.status >= 400 && failure.status < 500 && failure.code !== "REQUEST_IN_PROGRESS") request.current = null;
      if (failure.code === "INVALID_STATE" || failure.code === "EVENT_NOT_REVIEWABLE") {
        dialog.current?.close();
        refresh("ใบสมัครมีการเปลี่ยนแปลง กรุณาตรวจสอบสถานะล่าสุด");
      } else {
        setError("ยืนยันผลคำขอไม่ได้ กรุณาลองส่งอีกครั้ง");
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (!application.canReview) return null;
  return (
    <div className="flex flex-wrap gap-3">
      <button type="button" className="eh-primary" onClick={() => open("approve")}>อนุมัติ</button>
      <button type="button" className="rounded-lg border border-red-700 px-3 py-2 text-red-700" onClick={() => open("reject")}>ปฏิเสธ</button>
      <dialog ref={dialog} aria-labelledby={title} className="m-auto w-[min(92vw,28rem)] rounded-2xl p-5 backdrop:bg-slate-900/50"
        onCancel={event => { if (sending.current) event.preventDefault(); }}>
        <form onSubmit={submit} className="space-y-4">
          <h3 id={title} className="text-xl font-bold">{action === "approve" ? "ยืนยันอนุมัติใบสมัคร" : "ยืนยันปฏิเสธใบสมัคร"}</h3>
          <p>{application.shopName} · บูธ {application.boothCode}</p>
          {action === "reject" && (
            <label className="grid gap-1">เหตุผลที่ปฏิเสธ
              <textarea required maxLength={1000} rows={4} className="rounded-lg border p-2" value={reason}
                disabled={busy || Boolean(request.current)} onChange={event => setReason(event.target.value)} />
              <span className="text-sm text-slate-600">บูธจะยังถูกถือไว้จนกว่าระบบยืนยันการคืนเงินจำลอง</span>
            </label>
          )}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" disabled={busy} onClick={() => dialog.current.close()}>กลับ</button>
            <button type="submit" className="eh-primary" disabled={busy || (action === "reject" && !reason.trim())}>
              {busy ? "กำลังบันทึก…" : error && request.current ? "ลองส่งอีกครั้ง" : "ยืนยัน"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

export function ApplicationDetail({ id, onSaved }) {
  const detail = useOrganizerResource(`/api/vendor-applications/${encodeURIComponent(id)}`);
  const [notice, setNotice] = useState("");
  return (
    <>
      {notice && <p role="status" className="mt-3">{notice}</p>}
      <LoadState resource={detail} notFound="ไม่พบใบสมัคร">
        {({ data }) => (
          <div className="mt-3 space-y-3">
            <dl className="space-y-2">
              {[
                ["สถานะใบสมัคร", statuses[data.status]], ["สิทธิ์ใช้บูธ", boothStates[data.entitlementState]],
                ["ยอดชำระที่ตรวจสอบแล้ว", data.verifiedFulfillmentAmount != null && money.format(data.verifiedFulfillmentAmount)],
                ["ข้อความจากร้านค้า", data.applicationMessage], ["หมายเหตุผู้จัดงาน", data.organizerNote],
                ["เหตุผลที่ไม่ผ่าน", data.rejectionReason], ["เวลาตรวจสอบ", data.reviewedAt && displayDate(data.reviewedAt)],
                ["คืนเงินจำลอง", financialStatuses[data.entitlementRefundStatus]],
              ].filter(([, value]) => value).map(([label, value]) => (
                <div key={label}><dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>
              ))}
            </dl>
            <ReviewActions application={data} refresh={message => { setNotice(message); detail.retry(); onSaved?.(message); }} />
          </div>
        )}
      </LoadState>
    </>
  );
}

function ApplicationList({ event }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const query = new URLSearchParams({ page });
  if (status) query.set("status", status);
  const resource = useOrganizerResource(organizerEventPath(event.id, "vendor-applications") + "?" + query);
  return (
    <>
      <label className="grid max-w-sm gap-1">
        สถานะใบสมัคร
        <select className="rounded-lg border bg-white p-2" value={status} onChange={change => {
          setStatus(change.target.value);
          setPage(1);
          setSelected(null);
        }}>
          <option value="">ทุกสถานะ</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {notice && <p role="status">{notice}</p>}
      <LoadState resource={resource}>
        {({ data, meta }) => (
          <>
            {data.length === 0 && <p role="status">ไม่พบใบสมัครตามตัวกรอง</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {data.map(application => (
                <article className="min-w-0 space-y-2 rounded-2xl bg-white p-5 shadow" key={application.id}>
                  <h2 className="break-words text-xl font-bold">{application.shopName}</h2>
                  <p>บูธ {application.boothCode} · {statuses[application.status]}</p>
                  <p>{application.amount == null ? "ไม่ทราบยอดเดิม" : money.format(application.amount)} · {displayDate(application.createdAt)}</p>
                  {application.paymentStatus && <p>การชำระเงิน · {financialStatuses[application.paymentStatus]}</p>}
                  {application.refundStatus && <p>การคืนเงิน · {financialStatuses[application.refundStatus]}</p>}
                  <button className="text-indigo-800 underline" type="button" aria-expanded={selected === application.id}
                    onClick={() => setSelected(selected === application.id ? null : application.id)}>
                    {selected === application.id ? "ปิดรายละเอียด" : "ดูรายละเอียดใบสมัคร"}
                  </button>
                  {selected === application.id && <ApplicationDetail id={application.id} onSaved={message => { setNotice(message); resource.retry(); }} />}
                </article>
              ))}
            </div>
            <PageControls page={meta.page} hasNextPage={meta.page < meta.totalPages} onChange={setPage} />
          </>
        )}
      </LoadState>
    </>
  );
}

export default function OrganizerEventVendorManagement() {
  return <EventWorkspace title="ร้านที่สมัคร">{event => <ApplicationList key={event.id} event={event} />}</EventWorkspace>;
}
