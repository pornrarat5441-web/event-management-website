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
const subtitles = {
  reservation: "ติดตามใบสมัครและเวลาที่เหลือสำหรับชำระค่าบูธ",
  history: "ตรวจสอบสถานะและรายละเอียดการจองบูธย้อนหลัง",
  payment: "ตรวจสอบยอดจองและสถานะการชำระเงินผ่านระบบ Sandbox",
};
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
    <section aria-label="รายละเอียดใบสมัคร" className="min-w-0 space-y-5 rounded-2xl border border-[#E2E1EF] bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E1EF] pb-4">
        <h2 className="min-w-0 break-words text-2xl font-bold text-[#272459]">{app.event.title}</h2>
        <StatusBadge status={status} />
      </div>
      <dl className="grid gap-4 rounded-xl bg-[#FAFAFF] p-4 text-sm sm:grid-cols-2 [&_dd]:mt-1 [&_dd]:break-words [&_dd]:font-medium [&_dt]:text-[#62627B]">
        <div><dt>หมายเลขใบสมัคร</dt><dd>#{app.id}</dd></div>
        <div><dt>บูธ</dt><dd>{app.boothCode || "—"} {app.boothName}</dd></div>
        <div><dt>ยอดที่บันทึกเมื่อจอง</dt><dd className="font-semibold">{amountLabel(app.amount)}</dd></div>
        <div><dt>กำหนดถือบูธ</dt><dd>{app.reservationExpiresAt ? date.format(new Date(app.reservationExpiresAt)) : "ไม่ทราบกำหนดเดิม"}</dd></div>
        {app.paymentStatus && <div><dt>สถานะรายการชำระ</dt><dd>{paymentLabels[app.paymentStatus]}</dd></div>}
        {app.entitlementRefundStatus && <div><dt>สถานะคืนเงินค่าบูธ Sandbox</dt><dd>{paymentLabels[app.entitlementRefundStatus]}</dd></div>}
        {app.entitlementState === "REFUND_HOLD" && <div><dt>สถานะบูธ</dt><dd>ถือบูธระหว่างคืนเงิน</dd></div>}
        {app.reviewedAt && <div><dt>ตรวจสอบใบสมัคร</dt><dd>{date.format(new Date(app.reviewedAt))}</dd></div>}
      </dl>
      {deadline != null && seconds > 0 && <p className="rounded-xl border border-[#E2E1EF] bg-[#EEEBF8] p-4 text-center text-3xl font-bold tabular-nums text-[#373785]" aria-label="เวลาถือบูธที่เหลือ">{countdown}</p>}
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
      <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E1EF] pt-4">
        {app.event.slug && <Link className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 text-sm font-medium text-[#373785] transition hover:bg-[#EEEBF8]" to={`/vendor/events/${encodeURIComponent(app.event.slug)}`}>กลับไปดูบูธในอีเวนต์</Link>}
        <button type="button" className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 text-sm font-medium text-[#373785] transition hover:bg-[#EEEBF8]" onClick={() => setAttempt(value => value + 1)}>ตรวจสอบสถานะล่าสุด</button>
        {app.canCancel && status === "PENDING_PAYMENT" && seconds > 0 && (
          <button type="button" disabled={cancelling} className="rounded-full border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50" onClick={cancel}>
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
      <div className="mx-auto w-full max-w-6xl min-w-0 space-y-6 px-4 py-8 text-[#222544] sm:px-6 lg:py-10">
        <header className="rounded-2xl border border-[#E2E1EF] bg-gradient-to-br from-[#EEF3FF] to-[#EAE5F8] p-5 sm:p-7">
          <h1 className="text-3xl font-bold tracking-tight text-[#272459] sm:text-4xl">{titles[mode]}</h1>
          <p className="mt-2 text-sm text-[#62627B]">{subtitles[mode]}</p>
        </header>
        {mode === "payment" && !applicationId && current?.data && !current.data.meta.paymentSandboxEnabled && (
          <p className="rounded-xl bg-amber-50 p-4 text-amber-900">การชำระเงินค่าบูธปิดชั่วคราว</p>
        )}
        {applicationId ? (
          <>
            <button type="button" className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 text-sm font-medium text-[#373785] transition hover:bg-[#EEEBF8]" onClick={() => update({ applicationId: null })}>กลับไปยังรายการใบสมัคร</button>
            <ApplicationDetail key={applicationId} id={applicationId} mode={mode} />
          </>
        ) : (
          <>
            <form className="grid items-end gap-4 rounded-2xl border border-[#E2E1EF] bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]" key={status + eventId} onSubmit={event => {
              event.preventDefault();
              const filters = new FormData(event.currentTarget);
              update({ status: filters.get("status"), eventId: filters.get("eventId") || null, page: null });
            }}>
              <label className="grid min-w-0 gap-1 text-sm font-medium text-[#454568]">สถานะใบสมัคร
                <select name="status" defaultValue={status} className="min-w-0 rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 outline-none focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40">
                  <option value="">ทุกสถานะ</option>
                  {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid min-w-0 gap-1 text-sm font-medium text-[#454568]">รหัสอีเวนต์
                <input name="eventId" inputMode="numeric" pattern="[1-9][0-9]*" defaultValue={eventId} className="min-w-0 rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 outline-none focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40" />
              </label>
              <button type="submit" className="eh-primary">กรองรายการ</button>
            </form>
            {!current && <p role="status">กำลังโหลดรายการใบสมัคร…</p>}
            {current?.error && <Failure notice={current.error} retry={() => setAttempt(value => value + 1)} />}
            {current?.data && (
              <>
                {!current.data.data.length && <p role="status" className="rounded-2xl border border-dashed border-[#DCDCED] bg-white p-8 text-center text-[#62627B]">ไม่พบใบสมัครตามตัวกรอง</p>}
                <div className="grid gap-4 md:grid-cols-2">
                  {current.data.data.map(row => (
                    <article key={row.id} className="flex min-w-0 flex-col items-start gap-3 rounded-2xl border border-[#E2E1EF] bg-white p-5 shadow-sm transition hover:shadow-md">
                      <h2 className="min-w-0 break-words text-xl font-bold text-[#272459]">{row.event.title}</h2>
                      <p className="text-sm text-[#62627B]">บูธ {row.boothCode || "—"} · ใบสมัคร #{row.id}</p>
                      <StatusBadge status={row.status} />
                      <p className="w-full rounded-xl bg-[#F1EEF9] p-3 text-sm">ยอดจอง <span className="ml-2 font-bold text-[#373785]">{amountLabel(row.amount)}</span></p>
                      {row.paymentStatus && <p>การชำระ · {paymentLabels[row.paymentStatus]}</p>}
                      {row.event.status === "CANCELLED" && <p>อีเวนต์ถูกยกเลิก</p>}
                      {row.entitlementRefundStatus && <p>คืนเงินค่าบูธ Sandbox · {paymentLabels[row.entitlementRefundStatus]}</p>}
                      <p className="text-sm text-slate-600">{date.format(new Date(row.createdAt))}</p>
                      <button type="button" className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 text-sm font-medium text-[#373785] transition hover:bg-[#EEEBF8]" onClick={() => update({ applicationId: row.id })}>ดูรายละเอียดใบสมัคร</button>
                    </article>
                  ))}
                </div>
                {(page > 1 || page < current.data.meta.totalPages) && <nav aria-label="แบ่งหน้าใบสมัคร" className="flex flex-wrap items-center justify-center gap-4 text-sm text-[#373785]">
                  <button type="button" className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 hover:bg-[#EEEBF8] disabled:opacity-50" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>ก่อนหน้า</button>
                  <span>หน้า {page}</span>
                  <button type="button" className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 hover:bg-[#EEEBF8] disabled:opacity-50" disabled={page >= current.data.meta.totalPages} onClick={() => update({ page: page + 1 })}>ถัดไป</button>
                </nav>}
              </>
            )}
          </>
        )}
        {mode !== "history" && <Link className="rounded-full border border-[#DCDCED] bg-white px-4 py-2 text-sm font-medium text-[#373785] transition hover:bg-[#EEEBF8]" to={`/vendors/${profileId}/history`}>ดูประวัติการจองบูธ</Link>}
      </div>
    </SidebarLayout>
  );
}

export default function VendorApplications({ mode }) {
  const { user } = useAuth();
  return <VendorApplicationPage key={user.id} mode={mode} />;
}
