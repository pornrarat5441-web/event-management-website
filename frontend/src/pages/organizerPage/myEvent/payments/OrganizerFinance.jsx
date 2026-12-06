import { Link, NavLink, useSearchParams } from "react-router-dom";
import { organizerEventPath } from "../../../../api/organizerApi.js";
import { useOrganizerResource } from "../../../../api/useOrganizerResource.js";
import { EventWorkspace, LoadState, PageControls, displayDate, money } from "../../OrganizerWorkspace.jsx";

const headings = { overview: "การชำระเงิน", payments: "รายการชำระเงิน", refunds: "รายการคืนเงิน", payouts: "ยอดจ่ายให้ผู้จัดงาน" };
const statuses = {
  PENDING: "รอดำเนินการ", READY: "พร้อมส่งยอดจ่าย", PROCESSING: "กำลังดำเนินการ", FAILED: "ต้องตรวจสอบ",
  COMPLETED: "เสร็จสิ้น", PAID: "ยืนยันแล้ว", EXPIRED: "หมดอายุ", CANCELLED: "ยกเลิกแล้ว",
  NO_TRANSFER: "ปิดยอดโดยไม่จ่ายเงิน", INVALIDATED: "ยกเลิกยอดที่เตรียมไว้",
};
const filters = {
  payments: ["PENDING", "PAID", "FAILED", "EXPIRED", "CANCELLED"],
  refunds: ["PENDING", "PROCESSING", "COMPLETED", "FAILED", "CANCELLED"],
  payouts: ["PENDING", "READY", "PROCESSING", "PAID", "FAILED"],
};
const outcomes = { FULFILLED: "ให้สิทธิ์แล้ว", COMPENSATE: "ชดเชยยอดรับเงิน", PENDING: "รอตรวจสอบ", REVIEW: "ต้องตรวจสอบ" };
const effects = { RELEASE_BOOTH: "คืนสิทธิ์บูธ", REVOKE_TICKET: "ระงับสิทธิ์ตั๋ว", NONE: "ชดเชยยอดรับเงิน" };
const reasons = {
  ORGANIZER_REJECTION: "ใบสมัครไม่ได้รับอนุมัติ", EVENT_CANCELLED: "อีเวนต์ถูกยกเลิก",
  DUPLICATE_CAPTURE: "ยอดชำระส่วนเกิน", LATE_CAPTURE: "ชำระเกินเวลา", LATE_CONFIRMATION: "ยืนยันเกินเวลา",
  CANCELLED_RESERVATION: "การจองถูกยกเลิก", EXPIRED_RESERVATION: "การจองหมดอายุ",
};
const href = (eventId, kind) => `/organizer/event/details/payments/${kind === "overview" ? "" : kind + "/"}${eventId}`;
const label = (labels, value) => labels[value] ?? value ?? "—";

function Summary({ summary }) {
  const metrics = [
    ["ยอดรับที่ตรวจสอบแล้ว", summary.verifiedGrossReceipts], ["คืนเงินสำเร็จ", summary.completedRefunds],
    ["ยอดคืนเงินค้าง", summary.outstandingRefundObligations], ["ยอดรับสุทธิ", summary.netVerifiedReceipts],
    ["ยอดที่เข้าเกณฑ์จ่าย", summary.settlementEligibleAmount], ["ยอดจ่ายที่ยืนยันแล้ว", summary.previouslySettledAmount],
  ];
  return (
    <section aria-label="สรุปการเงิน" className="space-y-3 rounded-2xl bg-white p-4 shadow">
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {metrics.map(([title, amount]) => <div key={title}><dt>{title}</dt><dd className="font-semibold">{money.format(amount)}</dd></div>)}
      </dl>
      {summary.currentPayoutStatus && <p>สถานะยอดจ่ายล่าสุด · {label(statuses, summary.currentPayoutStatus)}</p>}
      {summary.unresolvedExceptions > 0 && <p role="status">รายการที่ทีม EventHub ต้องตรวจสอบ {summary.unresolvedExceptions} รายการ</p>}
    </section>
  );
}

function PayoutDetail({ eventId, payoutId, back }) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("allocationPage"), 10) || 1));
  const resource = useOrganizerResource(`${organizerEventPath(eventId, `payouts/${encodeURIComponent(payoutId)}`)}?page=${page}`);
  return (
    <section className="space-y-4">
      <Link to={back} className="text-indigo-800 underline">กลับไปยังรายการยอดจ่าย</Link>
      <LoadState resource={resource} notFound="ไม่พบรายการยอดจ่าย">
        {({ data }) => (
          <>
            <div className="rounded-2xl bg-white p-4 shadow">
              <h2 className="break-words text-xl font-bold">{data.payoutNo}</h2>
              <p>{label(statuses, data.outcome)} · {data.paidAt ? displayDate(data.paidAt) : displayDate(data.createdAt)}</p>
              <p>ยอดรับ {money.format(data.grossAmount)} · ยอดคืน {money.format(data.refundAmount)}</p>
              <p>ค่าธรรมเนียม {money.format(data.platformFeeAmount)} · สุทธิ {money.format(data.netAmount)}</p>
            </div>
            <h3 className="font-bold">ยอดรับที่จัดสรร {data.allocationCount} รายการ</h3>
            {data.allocations.length === 0 && <p role="status">ไม่มีรายการจัดสรรในหน้านี้</p>}
            <ul className="divide-y rounded-xl bg-white">
              {data.allocations.map(row => (
                <li className="p-3" key={row.captureId}>
                  รายการ #{row.paymentId} · ยอดรับ #{row.captureId} · {label(outcomes, row.outcome)} · {money.format(row.grossAmount)} · คืน {money.format(row.refundAmount)}
                  {row.releasedAt && <p>ยกเลิกการจัดสรร {displayDate(row.releasedAt)}</p>}
                </li>
              ))}
            </ul>
            <PageControls page={data.allocationMeta.page} hasNextPage={data.allocationMeta.page < data.allocationMeta.totalPages}
              onChange={value => { const next = new URLSearchParams(params); next.set("allocationPage", value); setParams(next); }} />
          </>
        )}
      </LoadState>
    </section>
  );
}

function FinanceRows({ event, kind }) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page"), 10) || 1));
  const status = filters[kind]?.includes(params.get("status")) ? params.get("status") : "";
  const payoutId = kind === "payouts" ? params.get("payoutId") : null;
  const query = new URLSearchParams({ page, pageSize: kind === "overview" ? 1 : 20 });
  if (status) query.set("status", status);
  const resource = useOrganizerResource(payoutId ? null : `${organizerEventPath(event.id, kind === "overview" ? "payments" : kind)}?${query}`);
  const nextParams = new URLSearchParams(params);
  nextParams.delete("payoutId");
  nextParams.delete("allocationPage");
  if (payoutId) return <PayoutDetail eventId={event.id} payoutId={payoutId} back={`?${nextParams}`} />;
  return (
    <LoadState resource={resource}>
      {({ data, meta, summary }) => (
        <>
          <Summary summary={summary} />
          {kind !== "overview" && (
            <>
              <label className="grid max-w-xs gap-1">สถานะ
                <select className="rounded-lg border bg-white p-2" value={status} onChange={change => {
                  const next = new URLSearchParams();
                  if (change.target.value) next.set("status", change.target.value);
                  setParams(next);
                }}>
                  <option value="">ทุกสถานะ</option>
                  {filters[kind].map(value => <option key={value} value={value}>{statuses[value]}</option>)}
                </select>
              </label>
              {data.length === 0 ? <p role="status">ไม่พบรายการตามตัวกรอง</p> : (
                <div className="overflow-x-auto rounded-2xl bg-white shadow">
                  <table className="w-full min-w-[34rem] text-left text-sm">
                    <thead className="bg-slate-100"><tr>{["รายการ", "สถานะ", "ยอดเงิน", "วันที่"].map(text => <th className="p-3" scope="col" key={text}>{text}</th>)}</tr></thead>
                    <tbody>
                      {data.map(row => {
                        const detail = new URLSearchParams(params);
                        detail.set("payoutId", row.id);
                        return (
                          <tr className="border-t align-top" key={row.id}>
                            <th scope="row" className="p-3">
                              {kind === "payouts" ? <Link className="text-indigo-800 underline" to={`?${detail}`}>{row.payoutNo}</Link> : row.paymentNo ?? row.refundNo}
                              <p className="font-normal">{row.mode === "sandbox" ? "Sandbox" : "ประวัติเดิม"}</p>
                            </th>
                            <td className="p-3">
                              {label(statuses, row.outcome ?? row.status)}
                              {row.reason && <p className="break-words">{label(reasons, row.reason)}</p>}
                              {row.effect && <p>{label(effects, row.effect)}</p>}
                            </td>
                            <td className="p-3">
                              {money.format(row.netAmount ?? row.amount)}
                              {row.captures?.map(capture => <p key={capture.id}>{label(outcomes, capture.outcome)} · {capture.currency === "THB" ? money.format(capture.amount) : `${capture.amount} ${capture.currency}`}</p>)}
                            </td>
                            <td className="p-3">{displayDate(row.paidAt ?? row.completedAt ?? row.createdAt ?? row.requestedAt)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <PageControls page={meta.page} hasNextPage={meta.page < meta.totalPages} onChange={value => {
                const next = new URLSearchParams(params);
                next.set("page", value);
                setParams(next);
              }} />
            </>
          )}
        </>
      )}
    </LoadState>
  );
}

export default function OrganizerFinance({ kind }) {
  return <EventWorkspace title={headings[kind]}>{event => (
    <>
      <nav aria-label="เมนูการเงิน" className="flex flex-wrap gap-3">
        {Object.entries(headings).map(([key, title]) => <NavLink key={key} end className="text-indigo-800 underline" to={href(event.id, key)}>{key === "overview" ? "สรุปการเงิน" : title}</NavLink>)}
      </nav>
      <p className="text-sm text-slate-600">รายการ Sandbox เป็นการจำลองการรับเงิน คืนเงิน และจ่ายยอดให้ผู้จัดงาน</p>
      <FinanceRows event={event} kind={kind} />
    </>
  )}</EventWorkspace>;
}
