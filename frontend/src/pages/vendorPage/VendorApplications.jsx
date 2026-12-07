import { useFinancialRefresh } from "../../api/useFinancialRefresh.js";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../api/AuthProvider.jsx";
import { cancelVendorApplication, getMyVendorApplications, getVendorApplication } from "../../api/vendorBoothApi.js";
import StatusBadge from "../../components/badges/vendorApplicationBadge.jsx";
import SandboxPayment from "../../components/SandboxPayment.jsx";
import SidebarLayout from "../../components/sidebarLayout";
import { readReservationRequest, saveReservationRequest } from "./vendorReservationStorage.js";

const titles = { reservation: "การจองบูธ", history: "ประวัติการจองบูธ", payment: "การชำระเงิน" };
const statuses = {
  PENDING_PAYMENT: "รอชำระเงิน", PAYMENT_EXPIRED: "เกินกำหนดชำระ",
  PAID_PENDING_REVIEW: "รอผู้จัดตรวจสอบ", CONFIRMED: "อนุมัติแล้ว", REJECTED: "ไม่ผ่านการอนุมัติ", CANCELLED: "ยกเลิกแล้ว",
};
const paymentLabels = {
  PENDING: "รอดำเนินการ", PAID: "ชำระแล้ว", EXPIRED: "หมดอายุ", FAILED: "ไม่สำเร็จ", CANCELLED: "ยกเลิกแล้ว",
  PROCESSING: "กำลังดำเนินการ", COMPLETED: "เสร็จสิ้น",
};
const currency = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" });
const date = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const amountLabel = value => value == null ? "ไม่ทราบยอดเดิม" : currency.format(value);

function Failure({ notice, retry }) {
  return <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
    <p>{notice}</p><button type="button" className="mt-2 underline" onClick={retry}>ลองอีกครั้ง</button>
  </div>;
}

function ApplicationDetail({ id, mode }) {
  const { user, authenticatedFetch } = useAuth();
  const { id: profileId } = useParams();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useFinancialRefresh(setAttempt);
  const [now, setNow] = useState(() => Date.now());
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const busy = useRef(false);
  const cancelStorageKey = `eventhub:vendor-cancel:${user.id}:${id}`;
  const cancelKey = useRef(readReservationRequest(cancelStorageKey));

  useEffect(() => {
    const controller = new AbortController();
    getVendorApplication(authenticatedFetch, id, controller.signal).then(
      application => {
        if (!controller.signal.aborted) {
          setNow(Date.now());
          setResult({ application });
        }
      },
      error => { if (!controller.signal.aborted) setResult({ error: error.message }); },
    );
    return () => controller.abort();
  }, [authenticatedFetch, id, attempt]);

  const app = result?.application;
  const deadline = app?.status === "PENDING_PAYMENT" && app.paymentDueAt ? Date.parse(app.paymentDueAt) : null;
  useEffect(() => {
    if (deadline == null) return undefined;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setTimeout(() => setAttempt(value => value + 1), Math.max(deadline - Date.now(), 0));
    return () => {
      clearInterval(tick);
      clearTimeout(refresh);
    };
  }, [deadline]);

  async function cancel() {
    if (busy.current || deadline == null || Date.now() >= deadline || !window.confirm("ยืนยันยกเลิกการจองบูธนี้หรือไม่")) return;
    busy.current = true;
    setCancelling(true);
    setCancelError("");
    cancelKey.current ??= crypto.randomUUID();
    saveReservationRequest(cancelStorageKey, cancelKey.current);
    try {
      await cancelVendorApplication(authenticatedFetch, id, cancelKey.current);
      saveReservationRequest(cancelStorageKey, null);
      cancelKey.current = null;
      setAttempt(value => value + 1);
    } catch (error) {
      setCancelError(error.code === "RESERVATION_EXPIRED" ? "การถือบูธหมดเวลาแล้ว" : error.message);
      setAttempt(value => value + 1);
    } finally {
      busy.current = false;
      setCancelling(false);
    }
  }

  if (!result) return <p role="status">กำลังโหลดรายละเอียดใบสมัคร…</p>;
  if (!app) return <Failure notice={result.error} retry={() => setAttempt(value => value + 1)} />;
  const seconds = deadline == null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000));
  const countdown = [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
  const status = deadline != null && !seconds ? "PAYMENT_EXPIRED" : app.status;
  return (
    <section aria-label="รายละเอียดใบสมัคร" className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="break-words text-2xl font-bold">{app.event.title}</h2>
        <StatusBadge status={status} />
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt>หมายเลขใบสมัคร</dt><dd>#{app.id}</dd></div>
        <div><dt>บูธ</dt><dd>{app.boothCode || "—"} {app.boothName}</dd></div>
        <div><dt>ยอดที่บันทึกเมื่อจอง</dt><dd className="font-semibold">{amountLabel(app.amount)}</dd></div>
        <div><dt>กำหนดถือบูธ</dt><dd>{app.reservationExpiresAt ? date.format(new Date(app.reservationExpiresAt)) : "ไม่ทราบกำหนดเดิม"}</dd></div>
        {app.paymentStatus && <div><dt>สถานะรายการชำระ</dt><dd>{paymentLabels[app.paymentStatus]}</dd></div>}
        {app.entitlementRefundStatus && <div><dt>สถานะคืนเงินค่าบูธ Sandbox</dt><dd>{paymentLabels[app.entitlementRefundStatus]}</dd></div>}
        {app.entitlementState === "REFUND_HOLD" && <div><dt>สถานะบูธ</dt><dd>ถือบูธระหว่างคืนเงิน</dd></div>}
        {app.reviewedAt && <div><dt>ตรวจสอบใบสมัคร</dt><dd>{date.format(new Date(app.reviewedAt))}</dd></div>}
      </dl>
      {deadline != null && seconds > 0 && <p className="tabular-nums font-bold" aria-label="เวลาถือบูธที่เหลือ">{countdown}</p>}
      {status === "PAYMENT_EXPIRED" && <p role="status">เวลาถือบูธหมดแล้ว</p>}
      {app.event.status === "CANCELLED" && <p role="status">อีเวนต์ถูกยกเลิก</p>}
      {app.rejectionReason && <p className="break-words">{app.rejectionReason}</p>}
      {!app.paymentSandboxEnabled && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">การชำระเงินค่าบูธปิดชั่วคราว</p>}
      {status === "PAID_PENDING_REVIEW" && app.paymentSandboxEnabled && (
        <p role="status">ชำระค่าบูธผ่านระบบ Sandbox สำเร็จแล้ว กรุณารอ Organizer ตรวจสอบใบสมัคร</p>
      )}
      {mode === "payment" ? <>
        <SandboxPayment kind="vendorApplicationId" parentId={id} paymentId={app.paymentId} enabled={app.paymentSandboxEnabled}
          live={app.event.status !== "CANCELLED" && status === "PENDING_PAYMENT" && seconds > 0} refreshParent={setAttempt} />
        {app.compensationPaymentIds?.map(paymentId => <SandboxPayment key={paymentId} kind="vendorApplicationId" parentId={id}
          paymentId={paymentId} enabled={app.paymentSandboxEnabled} readOnly />)}
      </> : app.paymentSandboxEnabled && (status === "PENDING_PAYMENT" || app.paymentId) && (
        <Link className="eh-primary inline-block" to={`/vendors/${profileId}/payment?applicationId=${id}`}>ดูการชำระเงินค่าบูธ</Link>
      )}
      <div className="flex flex-wrap gap-4">
        {app.event.slug && <Link className="text-indigo-800 underline" to={`/vendor/events/${encodeURIComponent(app.event.slug)}`}>กลับไปดูบูธในอีเวนต์</Link>}
        <button type="button" className="text-indigo-800 underline" onClick={() => setAttempt(value => value + 1)}>ตรวจสอบสถานะล่าสุด</button>
        {app.canCancel && status === "PENDING_PAYMENT" && seconds > 0 && (
          <button type="button" disabled={cancelling} className="text-red-700 underline disabled:opacity-50" onClick={cancel}>
            {cancelling ? "กำลังยกเลิก…" : "ยกเลิกการจองบูธ"}
          </button>
        )}
      </div>
      {cancelError && <p role="alert" className="text-red-700">{cancelError}</p>}
    </section>
  );
}

function VendorApplicationPage({ mode }) {
  const { authenticatedFetch, user } = useAuth();
  const { id: profileId } = useParams();
  const [params, setParams] = useSearchParams();
  const applicationId = params.get("applicationId");
  const status = params.get("status") ?? (mode === "reservation" ? "PENDING_PAYMENT" : "");
  const eventId = params.get("eventId") || "";
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useFinancialRefresh(setAttempt);
  const key = JSON.stringify([user.id, status, eventId, page, attempt, applicationId]);

  useEffect(() => {
    if (applicationId) return undefined;
    const controller = new AbortController();
    getMyVendorApplications(authenticatedFetch, { status, eventId, page, pageSize: 12, signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ key, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [authenticatedFetch, key, status, eventId, page, applicationId]);

  function update(values) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(values)) {
      if (value == null) next.delete(name);
      else next.set(name, value);
    }
    setParams(next);
  }

  const current = result?.key === key ? result : null;
  return (
    <SidebarLayout>
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        <h1 className="text-3xl font-bold text-slate-900">{titles[mode]}</h1>
        {mode === "payment" && !applicationId && current?.data && !current.data.meta.paymentSandboxEnabled && (
          <p className="rounded-xl bg-amber-50 p-4 text-amber-900">การชำระเงินค่าบูธปิดชั่วคราว</p>
        )}
        {applicationId ? (
          <>
            <button type="button" className="text-indigo-800 underline" onClick={() => update({ applicationId: null })}>กลับไปยังรายการใบสมัคร</button>
            <ApplicationDetail key={applicationId} id={applicationId} mode={mode} />
          </>
        ) : (
          <>
            <form className="flex flex-wrap items-end gap-4" key={status + eventId} onSubmit={event => {
              event.preventDefault();
              const filters = new FormData(event.currentTarget);
              update({ status: filters.get("status"), eventId: filters.get("eventId") || null, page: null });
            }}>
              <label className="grid gap-1">สถานะใบสมัคร
                <select name="status" defaultValue={status} className="rounded-lg border bg-white p-2">
                  <option value="">ทุกสถานะ</option>
                  {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1">รหัสอีเวนต์
                <input name="eventId" inputMode="numeric" pattern="[1-9][0-9]*" defaultValue={eventId} className="rounded-lg border bg-white p-2" />
              </label>
              <button type="submit" className="eh-primary">กรองรายการ</button>
            </form>
            {!current && <p role="status">กำลังโหลดรายการใบสมัคร…</p>}
            {current?.error && <Failure notice={current.error} retry={() => setAttempt(value => value + 1)} />}
            {current?.data && (
              <>
                {!current.data.data.length && <p role="status" className="rounded-xl bg-white p-5">ไม่พบใบสมัครตามตัวกรอง</p>}
                <div className="grid gap-4 md:grid-cols-2">
                  {current.data.data.map(row => (
                    <article key={row.id} className="min-w-0 space-y-2 rounded-xl bg-white p-5 shadow">
                      <h2 className="break-words text-xl font-bold">{row.event.title}</h2>
                      <p>บูธ {row.boothCode || "—"} · ใบสมัคร #{row.id}</p>
                      <StatusBadge status={row.status} />
                      <p>ยอดจอง {amountLabel(row.amount)}</p>
                      {row.paymentStatus && <p>การชำระ · {paymentLabels[row.paymentStatus]}</p>}
                      {row.event.status === "CANCELLED" && <p>อีเวนต์ถูกยกเลิก</p>}
                      {row.entitlementRefundStatus && <p>คืนเงินค่าบูธ Sandbox · {paymentLabels[row.entitlementRefundStatus]}</p>}
                      <p className="text-sm text-slate-600">{date.format(new Date(row.createdAt))}</p>
                      <button type="button" className="text-indigo-800 underline" onClick={() => update({ applicationId: row.id })}>ดูรายละเอียดใบสมัคร</button>
                    </article>
                  ))}
                </div>
                {(page > 1 || page < current.data.meta.totalPages) && <nav aria-label="แบ่งหน้าใบสมัคร" className="flex items-center gap-4">
                  <button type="button" className="underline" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>ก่อนหน้า</button>
                  <span>หน้า {page}</span>
                  <button type="button" className="underline" disabled={page >= current.data.meta.totalPages} onClick={() => update({ page: page + 1 })}>ถัดไป</button>
                </nav>}
              </>
            )}
          </>
        )}
        {mode !== "history" && <Link className="text-indigo-800 underline" to={`/vendors/${profileId}/history`}>ดูประวัติการจองบูธ</Link>}
      </div>
    </SidebarLayout>
  );
}

export default function VendorApplications({ mode }) {
  const { user } = useAuth();
  return <VendorApplicationPage key={user.id} mode={mode} />;
}
