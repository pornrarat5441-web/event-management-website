import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import TicketBadge from "../../../components/badges/ticketStatusBadge.jsx";
import {
  mockBooths,
  mockEvents,
  mockTicketTypes,
  mockTicketOrders,
  mockPayments,
  mockRefunds,
  mockVendorApplications,
} from "../../../../../backend/src/mocks/vendorMock.js";

const applicationStatusConfig = [
  { value: "PENDING_PAYMENT", label: "รอชำระเงิน", barClass: "bg-amber-500" },
  { value: "PAYMENT_EXPIRED", label: "หมดเวลาชำระ", barClass: "bg-slate-400" },
  {
    value: "PAID_PENDING_REVIEW",
    label: "รอตรวจสอบ",
    barClass: "bg-violet-500",
  },
  { value: "CONFIRMED", label: "ยืนยันแล้ว", barClass: "bg-emerald-500" },
  { value: "REJECTED", label: "ไม่อนุมัติ", barClass: "bg-rose-500" },
  { value: "CANCELLED", label: "ยกเลิก", barClass: "bg-slate-500" },
];

const boothStatusConfig = [
  { value: "AVAILABLE", label: "ว่าง", barClass: "bg-emerald-500" },
  { value: "PAYMENT_HOLD", label: "รอชำระเงิน", barClass: "bg-amber-500" },
  {
    value: "RESERVED_PENDING_REVIEW",
    label: "รอตรวจสอบ",
    barClass: "bg-violet-500",
  },
  { value: "RESERVED", label: "จองแล้ว", barClass: "bg-blue-600" },
  { value: "REFUND_HOLD", label: "รอคืนเงิน", barClass: "bg-orange-500" },
  { value: "UNAVAILABLE", label: "ไม่พร้อมใช้งาน", barClass: "bg-slate-400" },
];

function BreakdownCard({ title, rows }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <span className="text-sm text-slate-500">{total} รายการ</span>
      </div>
      {total > 0 ? (
        <ul className="mt-5 space-y-4">
          {rows.map((row) => (
            <li key={row.value}>
              <div className="mb-1.5 flex justify-between gap-3 text-sm">
                <span className="text-slate-600">{row.label}</span>
                <span className="font-medium text-slate-900">{row.count}</span>
              </div>
              <div
                role="meter"
                aria-label={row.label}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={row.count}
                className="h-2 overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className={`h-full rounded-full ${row.barClass}`}
                  style={{ width: `${(row.count / total) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
          ยังไม่มีข้อมูล
        </p>
      )}
    </article>
  );
}

export default function OrganizerEventAnalytics() {
  const { id } = useParams();
  const event = mockEvents.find((item) => item.id === id);
  const applications = event
    ? mockVendorApplications.filter(
        (application) => application.eventId === event.id,
      )
    : [];
  const booths = event
    ? mockBooths.filter((booth) => booth.eventId === event.id)
    : [];
  const ticketTypes = event
    ? mockTicketTypes.filter((ticket) => ticket.eventId === event.id)
    : [];
  const ticketOrders = event
    ? mockTicketOrders.filter((order) => order.eventId === event.id)
    : [];
  const ticketOrderIds = new Set(ticketOrders.map((order) => order.id));
  const ticketPayments = mockPayments.filter(
    (payment) =>
      payment.ticketOrderId && ticketOrderIds.has(payment.ticketOrderId),
  );
  const paidTicketPayments = ticketPayments.filter(
    (payment) => payment.status === "PAID",
  );
  const paidTicketPaymentIds = new Set(
    paidTicketPayments.map((payment) => payment.id),
  );
  const completedTicketRefunds = mockRefunds.filter(
    (refund) =>
      paidTicketPaymentIds.has(refund.paymentId) &&
      refund.status === "COMPLETED",
  );

  if (!event) {
    return (
      <>
        <OrganizerNavbar />
        <OgSidebarLayout>
          <main className="mx-auto max-w-6xl px-6 py-8">
            <p role="alert" className="text-red-700">
              ไม่พบอีเวนต์รหัส {id}
            </p>
          </main>
        </OgSidebarLayout>
      </>
    );
  }

  const confirmedApplications = applications.filter(
    (application) => application.status === "CONFIRMED",
  ).length;
  const reservedBooths = booths.filter((booth) =>
    ["PAYMENT_HOLD", "RESERVED_PENDING_REVIEW", "RESERVED", "REFUND_HOLD"].includes(
      booth.status,
    ),
  ).length;
  const availableBooths = booths.filter(
    (booth) => booth.status === "AVAILABLE",
  ).length;
  const totalTicketAllocation = ticketTypes.reduce(
    (total, ticket) => total + ticket.quantityTotal,
    0,
  );
  const soldTicketOrders = ticketOrders.filter(
    (order) =>
      order.status === "CONFIRMED" &&
      paidTicketPayments.some((payment) => payment.ticketOrderId === order.id),
  );
  const ticketSalesByType = ticketTypes.map((ticket) => {
    const items = soldTicketOrders.flatMap((order) =>
      order.items.filter((item) => item.ticketTypeId === ticket.id),
    );

    return {
      ticket,
      soldQuantity: items.reduce((total, item) => total + item.quantity, 0),
      revenue: items.reduce((total, item) => total + item.subtotal, 0),
    };
  });
  const soldTicketCount = ticketSalesByType.reduce(
    (total, row) => total + row.soldQuantity,
    0,
  );
  const grossTicketRevenue = paidTicketPayments.reduce(
    (total, payment) => total + payment.amount,
    0,
  );
  const completedTicketRefundAmount = completedTicketRefunds.reduce(
    (total, refund) => total + refund.amount,
    0,
  );
  const netTicketRevenue = grossTicketRevenue - completedTicketRefundAmount;
  const applicationRows = applicationStatusConfig.map((status) => ({
    ...status,
    count: applications.filter(
      (application) => application.status === status.value,
    ).length,
  }));
  const boothRows = boothStatusConfig.map((status) => ({
    ...status,
    count: booths.filter((booth) => booth.status === status.value).length,
  }));
  const formatDate = (value) =>
    new Intl.DateTimeFormat("th-TH", {
      dateStyle: "medium",
      timeZone: "Asia/Bangkok",
    }).format(new Date(value));

  const summaryCards = [
    {
      label: "ใบสมัครร้านค้า",
      value: applications.length,
      detail: "ใบสมัครทั้งหมดในอีเวนต์",
      color: "text-blue-700",
    },
    {
      label: "ร้านที่ยืนยันแล้ว",
      value: confirmedApplications,
      detail: `จาก ${applications.length} ใบสมัคร`,
      color: "text-emerald-600",
    },
    {
      label: "สถานะบูธ",
      value: `${reservedBooths} / ${booths.length}`,
      detail: `จอง/กันไว้ · ว่าง ${availableBooths} บูธ`,
      color: "text-violet-600",
    },
    {
      label: "จำนวนบัตรที่กำหนดขาย",
      value: totalTicketAllocation.toLocaleString("th-TH"),
      detail: `${ticketTypes.length} ประเภทบัตรที่จัดสรรไว้`,
      color: "text-indigo-600",
    },
    {
      label: "ขายบัตรแล้ว",
      value: soldTicketCount.toLocaleString("th-TH"),
      detail: `จาก ${soldTicketOrders.length} คำสั่งซื้อที่ยืนยันและชำระแล้ว`,
      color: "text-amber-600",
    },
    {
      label: "รายได้สุทธิจากบัตร",
      value: `฿${netTicketRevenue.toLocaleString("th-TH")}`,
      detail: `รับชำระ ฿${grossTicketRevenue.toLocaleString("th-TH")} · คืนสำเร็จ ฿${completedTicketRefundAmount.toLocaleString("th-TH")}`,
      color: "text-emerald-600",
    },
  ];

  return (
    <>
      <OrganizerNavbar organizerProfileId={event.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event.organizerProfileId}>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Link
          to={`/organizer/event/details/${event.id}`}
          className="text-sm font-medium text-blue-800 hover:underline"
        >
          กลับไปหน้าภาพรวม
        </Link>

        <div className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-slate-900">
              Analytics ของงาน {event.title}
            </h1>
            <p className="text-sm text-slate-500">
              {event.venueName} · {formatDate(event.startAt)} –{" "}
              {formatDate(event.endAt)}
            </p>
          </div>
        </div>

        <section
          aria-label="สรุปสถิติ"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {summaryCards.map((card) => (
            <article
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className={`mt-2 text-3xl font-bold ${card.color}`}>
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
            </article>
          ))}
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <BreakdownCard title="สถานะใบสมัครร้านค้า" rows={applicationRows} />
          <BreakdownCard title="สถานะบูธ" rows={boothRows} />
        </section>

        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">
                ยอดขายและรายได้บัตรแยกตามประเภท
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                นับเฉพาะคำสั่งซื้อที่ชำระแล้วและยืนยันแล้ว
              </p>
            </div>
            <span className="text-sm font-medium text-slate-600">
              ขายแล้ว {soldTicketCount.toLocaleString("th-TH")} /{" "}
              {totalTicketAllocation.toLocaleString("th-TH")} ใบ
            </span>
          </div>

          {ticketTypes.length > 0 ? (
            <div className="mt-5 space-y-5">
              {ticketSalesByType.map(({ ticket, soldQuantity, revenue }) => (
                <div key={ticket.id}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {ticket.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        ขายแล้ว {soldQuantity.toLocaleString("th-TH")} /{" "}
                        {ticket.quantityTotal.toLocaleString("th-TH")} ใบ ·
                        รายได้ ฿{revenue.toLocaleString("th-TH")}
                      </p>
                    </div>
                    <TicketBadge status={ticket.status} />
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{
                        width: `${
                          ticket.quantityTotal > 0
                            ? Math.min(
                                (soldQuantity / ticket.quantityTotal) * 100,
                                100,
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
              ยังไม่มีประเภทบัตรสำหรับอีเวนต์นี้
            </p>
          )}
        </section>
      </main>
      </OgSidebarLayout>
    </>
  );
}