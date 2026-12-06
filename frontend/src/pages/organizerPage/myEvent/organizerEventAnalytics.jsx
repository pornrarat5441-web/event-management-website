import { organizerEventPath } from "../../../api/organizerApi.js";
import { useOrganizerResource } from "../../../api/useOrganizerResource.js";
import { EventWorkspace, LoadState, money } from "../OrganizerWorkspace.jsx";

const boothLabels = {
  AVAILABLE: "ว่าง", PAYMENT_HOLD: "ถือไว้รอชำระ", RESERVED_PENDING_REVIEW: "รอตรวจใบสมัคร",
  RESERVED: "จองแล้ว", REFUND_HOLD: "ถือไว้ระหว่างคืนเงิน", UNAVAILABLE: "ไม่พร้อมใช้งาน",
};
const percent = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 1 });
const count = new Intl.NumberFormat("th-TH");

function Metrics({ title, entries }) {
  return (
    <section className="space-y-3 rounded-2xl bg-white p-5 shadow">
      <h2 className="text-xl font-bold">{title}</h2>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>
    </section>
  );
}

function DailySeries({ rows }) {
  const fields = [
    ["issuedTickets", "ออกตั๋ว", count], ["checkIns", "เช็กอิน", count], ["receipts", "ยอดรับ", money], ["refunds", "ยอดคืน", money],
  ];
  const maxima = Object.fromEntries(fields.map(([key]) => [key, rows.reduce((max, row) => Math.max(max, row[key]), 0)]));
  return (
    <section className="space-y-3" aria-label="สถิติรายวัน">
      <h2 className="text-xl font-bold">สถิติรายวันตามเวลาไทย</h2>
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl bg-white shadow">
          <table className="w-full min-w-[38rem] text-left text-sm">
            <thead className="bg-slate-100"><tr><th scope="col" className="p-3">วันที่</th>
              {fields.map(([key, label]) => <th key={key} scope="col" className="p-3">{label}</th>)}
            </tr></thead>
            <tbody>{rows.map(row => <tr key={row.date} className="border-t">
              <th scope="row" className="p-3">{row.date}</th>
              {fields.map(([key, , formatter]) => <td key={key} className="min-w-24 space-y-1 p-3">
                <div aria-hidden="true" className="h-2 rounded bg-slate-100">
                  <div className="h-2 rounded bg-indigo-600" style={{ width: `${maxima[key] ? 100 * row[key] / maxima[key] : 0}%` }} />
                </div>
                <span>{formatter.format(row[key])}</span>
              </td>)}
            </tr>)}</tbody>
          </table>
        </div>
      ) : <p role="status">ยังไม่มีรายการสำหรับแสดงสถิติรายวัน</p>}
    </section>
  );
}

function Analytics({ eventId }) {
  const resource = useOrganizerResource(organizerEventPath(eventId, "analytics"));
  return (
    <LoadState resource={resource}>
      {({ data: { booths, attendance, financial, timeseries } }) => (
        <>
          <Metrics title="การใช้งานบูธ" entries={[
            ["บูธทั้งหมด", booths.total], ["บูธที่ยืนยันแล้ว", booths.confirmed], ["ใบสมัครรอตรวจ", booths.pendingReview],
            ["อัตราการจองบูธ", `${percent.format(booths.occupancyRate)}%`],
            ...Object.entries(booths.states).map(([status, value]) => [boothLabels[status], value]),
          ]} />
          <Metrics title="ตั๋วและผู้เข้างาน" entries={[
            ["ตั๋วที่ออกทั้งหมด", attendance.issued], ["ผู้มีสิทธิ์ทั้งหมด", attendance.valid],
            ["มีสิทธิ์และยังไม่เช็กอิน", attendance.validUnused], ["เช็กอินแล้ว", attendance.checkedIn],
            ["อัตราเช็กอิน", `${percent.format(attendance.checkInRate)}%`],
            ["ระงับสิทธิ์", attendance.states.SUSPENDED], ["คืนเงินแล้ว", attendance.states.REFUNDED],
            ["ใช้สิทธิ์ไม่ได้", attendance.states.INVALIDATED],
          ]} />
          <Metrics title="การเงิน" entries={[
            ["ยอดรับที่ตรวจสอบแล้ว", money.format(financial.verifiedGrossReceipts)],
            ["คืนเงินสำเร็จ", money.format(financial.completedRefunds)],
            ["คืนเงินค้าง", money.format(financial.outstandingRefundObligations)],
            ["ยอดรับสุทธิ", money.format(financial.netVerifiedReceipts)],
            ["ยอดที่เข้าเกณฑ์จ่าย", money.format(financial.settlementEligibleAmount)],
            ["ยอดจ่ายที่ยืนยันแล้ว", money.format(financial.previouslySettledAmount)],
            ["จำนวนยอดจ่ายที่ยืนยันแล้ว", financial.paidPayouts],
          ]} />
          {financial.blockers.length > 0 && <p role="status">ยังไม่เข้าเกณฑ์ปิดยอด · พบเงื่อนไขค้าง {financial.blockers.length} รายการ</p>}
          <DailySeries rows={timeseries} />
        </>
      )}
    </LoadState>
  );
}

export default function OrganizerEventAnalytics() {
  return <EventWorkspace title="สถิติอีเวนต์">{event => <Analytics eventId={event.id} />}</EventWorkspace>;
}
