import { useParams } from "react-router-dom";

import OgSidebarLayout from "../../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../../components/OrganizerNavbar.jsx";
import OrganizerSummaryCards from "../../../../components/OrganizerSummaryCards.jsx";
import {
  mockEvents,
  mockPayments,
  mockRefunds,
  mockTicketOrders,
  mockVendorApplications,
} from "../../../../../../backend/src/mocks/vendorMock.js";

const formatDateTime = (value) =>
  value
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";

const refundStatusLabels = {
  PENDING: "รอดำเนินการ",
  PROCESSING: "กำลังดำเนินการ",
  COMPLETED: "คืนเงินแล้ว",
  FAILED: "ไม่สำเร็จ",
  CANCELLED: "ยกเลิก",
};

export default function OrganizerRefunds() {
  const { id } = useParams();
  const event = mockEvents.find((item) => item.id === id);

  if (!event) {
    return (
      <>
        <OrganizerNavbar />
        <OgSidebarLayout>
          <main className="mx-auto max-w-4xl px-6 py-8">
            <p className="text-gray-600">ไม่พบอีเวนต์นี้</p>
          </main>
        </OgSidebarLayout>
      </>
    );
  }

  const eventPayments = mockPayments.filter((payment) => {
    if (payment.ticketOrderId) {
      return mockTicketOrders.some(
        (order) =>
          order.id === payment.ticketOrderId &&
          order.eventId === event.id
      );
    }

    const application = mockVendorApplications.find(
      (item) => item.id === payment.vendorApplicationId
    );

    return application?.eventId === event.id;
  });

  const eventPaymentIds = new Set(eventPayments.map((payment) => payment.id));

  const eventRefunds = mockRefunds.filter((refund) =>
    eventPaymentIds.has(refund.paymentId)
  );

  const processingRefunds = eventRefunds.filter((refund) =>
    ["PENDING", "PROCESSING"].includes(refund.status)
  );
  const completedRefunds = eventRefunds.filter(
    (refund) => refund.status === "COMPLETED"
  );
  const failedRefunds = eventRefunds.filter(
    (refund) => refund.status === "FAILED"
  );
  const totalRefundAmount = eventRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );
  const processingRefundAmount = processingRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );
  const completedRefundAmount = completedRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );
  const failedRefundAmount = failedRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );

  const paymentsById = new Map(
    eventPayments.map((payment) => [payment.id, payment])
  );
  const refundRows = eventRefunds.map((refund) => ({
    ...refund,
    payment: paymentsById.get(refund.paymentId),
    processedAt:
      refund.completedAt ?? refund.failedAt ?? refund.processingAt,
  }));

  const summaryCards = [
    {
      label: "ยอด Refund ทั้งหมด",
      value: `${totalRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: `${eventRefunds.length} รายการทุกสถานะ`,
      color: "text-blue-700",
    },
    {
      label: "ยอดคืนที่กำลังดำเนินการ",
      value: `${processingRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: `${processingRefunds.length} รายการ`,
      color: "text-emerald-600",
    },
    {
      label: "ยอดคืนสำเร็จ",
      value: `${completedRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: `${completedRefunds.length} รายการ`,
      color: "text-violet-600",
    },
    {
      label: "ยอดคืนไม่สำเร็จ",
      value: `${failedRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: `${failedRefunds.length} รายการ · ไม่รวมรายการที่ยกเลิก`,
      color: "text-rose-600",
    },
  ];



  return (
    <>
      <OrganizerNavbar organizerProfileId={event?.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event?.organizerProfileId}>
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-4xl font-bold text-gray-900">My Events &gt; {event.title} &gt; Refunds</h1>
              <p className="text-sm text-gray-600">การจัดการคืนเงินของงานนี้</p>
            </div>
          </div>

          <OrganizerSummaryCards cards={summaryCards} />

          <hr className="my-7 border-t border-gray-300" />

          <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-900">
              ประวัติการคืนเงิน
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              รายการ Refund และ Payment ต้นทางของอีเวนต์นี้
            </p>
          </div>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-[900px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">เลข Refund</th>
                    <th className="px-4 py-3 font-medium">Payment ที่เกี่ยวข้อง</th>
                    <th className="px-4 py-3 text-right font-medium">จำนวนเงิน</th>
                    <th className="px-4 py-3 font-medium">เหตุผล</th>
                    <th className="px-4 py-3 font-medium">วันที่ร้องขอ</th>
                    <th className="px-4 py-3 font-medium">วันที่ดำเนินการ</th>
                    <th className="px-4 py-3 font-medium">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {refundRows.length > 0 ? (
                    refundRows.map((refund) => (
                      <tr key={refund.id} className="hover:bg-slate-50">
                        <td className="px-4 py-4 font-medium text-slate-900">
                          {refund.refundNo}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {refund.payment ? (
                            <>
                              <span className="block font-medium text-slate-900">
                                {refund.payment.paymentNo}
                              </span>
                              <span className="mt-1 block text-xs text-slate-500">
                                ID: {refund.payment.id}
                              </span>
                            </>
                          ) : (
                            `ไม่พบ Payment (ID: ${refund.paymentId})`
                          )}
                        </td>
                        <td className="px-4 py-4 text-right font-medium text-slate-900">
                          {refund.amount.toLocaleString("th-TH")} บาท
                        </td>
                        <td className="max-w-xs px-4 py-4 text-slate-700">
                          {refund.reason}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {formatDateTime(refund.requestedAt)}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {formatDateTime(refund.processedAt)}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {refundStatusLabels[refund.status] ?? refund.status}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        ยังไม่มีรายการ Refund สำหรับอีเวนต์นี้
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

        </main>
      </OgSidebarLayout>
    </>
  )
}