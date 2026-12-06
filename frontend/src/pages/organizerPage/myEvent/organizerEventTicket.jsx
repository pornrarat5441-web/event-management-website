import CheckInPanel from "./CheckInPanel.jsx";
import AttendeeList from "./AttendeeList.jsx";
import { useState } from "react";
import { organizerEventPath } from "../../../api/organizerApi.js";
import { useOrganizerResource } from "../../../api/useOrganizerResource.js";
import { EventWorkspace, LoadState, PageControls, displayDate, money } from "../OrganizerWorkspace.jsx";

const statusLabels = { DRAFT: "ฉบับร่าง", ON_SALE: "เปิดขาย", SOLD_OUT: "เต็มแล้ว", CLOSED: "ปิดขาย" };

function TicketList({ event }) {
  const [page, setPage] = useState(1);
  const resource = useOrganizerResource(organizerEventPath(event.id, "ticket-types") + "?page=" + page);
  return (
    <LoadState resource={resource}>
      {({ data, meta }) => (
        <>
          {data.length === 0 && <p role="status">ยังไม่มีประเภทบัตร</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            {data.map(ticket => (
              <article key={ticket.id} className="space-y-2 rounded-2xl bg-white p-5 shadow">
                <h2 className="break-words text-xl font-bold">{ticket.name}</h2>
                <p>{money.format(ticket.price)} · {statusLabels[ticket.status]}</p>
                {ticket.storedStatus !== ticket.status && <p>การตั้งค่าการขาย · {statusLabels[ticket.storedStatus]}</p>}
                {ticket.description && <p className="break-words">{ticket.description}</p>}
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  {[
                    ["จำนวนรวม", ticket.quantityTotal], ["ยืนยันแล้ว", ticket.confirmedQuantity],
                    ["กำลังถือสิทธิ์", ticket.pendingQuantity], ["คงเหลือประเภทนี้", ticket.availableQuantity],
                    ["คงเหลือทั้งงาน", ticket.eventAvailableQuantity ?? "ไม่ได้กำหนด"],
                    ["สูงสุดต่อคำสั่งซื้อ", ticket.maxPerOrder],
                    ["เริ่มขาย", displayDate(ticket.saleStartAt)], ["ปิดขาย", displayDate(ticket.saleEndAt)],
                  ].map(([label, value]) => <div key={label}><dt className="text-slate-600">{label}</dt><dd>{value}</dd></div>)}
                </dl>
              </article>
            ))}
          </div>
          <PageControls page={meta.page} hasNextPage={meta.page < meta.totalPages} onChange={setPage} />
        </>
      )}
    </LoadState>
  );
}

function TicketWorkspace({ event }) {
  const [revision, setRevision] = useState(0);
  return (
    <>
      <CheckInPanel eventId={event.id} onResult={() => setRevision(value => value + 1)} />
      <AttendeeList eventId={event.id} revision={revision} />
      <TicketList event={event} />
    </>
  );
}

export default function OrganizerEventTicket() {
  return <EventWorkspace title="ประเภทบัตรเข้าชม">{event => <TicketWorkspace key={event.id} event={event} />}</EventWorkspace>;
}
