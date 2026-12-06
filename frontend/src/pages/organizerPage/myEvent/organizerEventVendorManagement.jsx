import { useState } from "react";
import { organizerEventPath } from "../../../api/organizerApi.js";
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

function ApplicationDetail({ id }) {
  const detail = useOrganizerResource(`/api/vendor-applications/${encodeURIComponent(id)}`);
  return (
    <LoadState resource={detail} notFound="ไม่พบใบสมัคร">
      {({ data }) => (
        <dl className="mt-3 space-y-2">
          {[
            ["ข้อความจากร้านค้า", data.applicationMessage], ["หมายเหตุผู้จัดงาน", data.organizerNote],
            ["เหตุผลที่ไม่ผ่าน", data.rejectionReason], ["เวลาตรวจสอบ", data.reviewedAt && displayDate(data.reviewedAt)],
          ].filter(([, value]) => value).map(([label, value]) => (
            <div key={label}><dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>
          ))}
        </dl>
      )}
    </LoadState>
  );
}

function ApplicationList({ event }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState(null);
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
      <p className="text-sm text-slate-600">การอนุมัติและปฏิเสธใบสมัครจะเปิดในขั้นตอนถัดไป</p>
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
                  {selected === application.id && <ApplicationDetail id={application.id} />}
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
