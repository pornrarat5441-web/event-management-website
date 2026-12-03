import { useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import { mockBooths, mockEvents } from "../../../../../backend/src/mocks/vendorMock.js";

export default function OrganizerEventBoothManagement() {
  const { id } = useParams();
  const event = mockEvents.find((item) => item.id === id);
  const booths = event
    ? mockBooths.filter((booth) => booth.eventId === event.id)
    : [];
  const countByStatus = (...statuses) =>
    booths.filter((booth) => statuses.includes(booth.status)).length;

  const availableBooths = countByStatus("AVAILABLE");
  const confirmedBooths = countByStatus("RESERVED");
  const pendingReviewBooths = countByStatus("RESERVED_PENDING_REVIEW");
  const paymentHoldBooths = countByStatus("PAYMENT_HOLD");
  const unavailableBooths = countByStatus("UNAVAILABLE");
  const refundHoldBooths = countByStatus("REFUND_HOLD");

  const summaryCards = [
    {
      label: "ว่าง",
      value: availableBooths,
      detail: "พร้อมให้จอง",
      color: "text-emerald-600",
    },
    {
      label: "จองแล้ว",
      value: confirmedBooths + pendingReviewBooths,
      detail: `${confirmedBooths} ยืนยันแล้ว · ${pendingReviewBooths} รอตรวจสอบ`,
      color: "text-blue-700",
    },
    {
      label: "รอชำระเงิน",
      value: paymentHoldBooths,
      detail: "กำลังถือสิทธิ์รอชำระ",
      color: "text-amber-600",
    },
    {
      label: "ไม่พร้อมใช้งาน",
      value: unavailableBooths + refundHoldBooths,
      detail: `${unavailableBooths} ปิดใช้งาน · ${refundHoldBooths} รอคืนเงิน`,
      color: "text-slate-600",
    },
  ];

  return (
    <OgSidebarLayout>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {event ? (
          <>
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold text-gray-900">
                  Booth management
                </h1>
                <p className="text-sm text-gray-600">
                  {event.title} · บูธทั้งหมด {booths.length} บูธ
                </p>
              </div>
            </div>

            <section
              aria-label="สรุปสถานะบูธ"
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
          </>
        ) : (
          <p role="alert" className="text-red-700">
            ไม่พบอีเวนต์รหัส {id}
          </p>
        )}
      </main>
    </OgSidebarLayout>
  );
}