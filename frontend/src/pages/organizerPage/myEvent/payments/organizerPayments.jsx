import { useParams } from "react-router-dom";
import { useState } from "react";

import OgSidebarLayout from "../../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../../components/OrganizerNavbar.jsx";
import OrganizerSummaryCards from "../../../../components/OrganizerSummaryCards.jsx";
import {
  mockEvents,
  mockPayments,
  mockRefunds,
  mockPayouts,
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

const paymentStatusLabels = {
  PENDING: "รอชำระ",
  PAID: "ชำระแล้ว",
  FAILED: "ไม่สำเร็จ",
  EXPIRED: "หมดอายุ",
  CANCELLED: "ยกเลิก",
};

export default function OrganizerPayments() {
  const [selectedIncome, setSelectedIncome] = useState("ticket");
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

  const selectedPayments = eventPayments.filter((payment) =>
    selectedIncome === "ticket"
      ? Boolean(payment.ticketOrderId)
      : Boolean(payment.vendorApplicationId)
  );

  const successfulPayments = selectedPayments.filter(
    (payment) => payment.status === "PAID"
  );
  const pendingPayments = selectedPayments.filter(
    (payment) => payment.status === "PENDING"
  );
  const paidAmount = successfulPayments.reduce(
    (sum, payment) => sum + payment.amount,
    0
  );
  const paidAmountWaiting = pendingPayments.reduce(
    (sum, payment) => sum + payment.amount,
    0
  );

    

  const eventPaymentIds = new Set(selectedPayments.map((payment) => payment.id));

  const eventRefunds = mockRefunds.filter((refund) =>
    eventPaymentIds.has(refund.paymentId)
  );

  const processingRefunds = eventRefunds.filter((refund) =>
      ["PENDING", "PROCESSING"].includes(refund.status)
  );
  const processingRefundAmount = processingRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );


  const eventPayouts = mockPayouts.filter(
    (payout) => payout.eventId === event.id
  );

  const paidPayouts = eventPayouts.filter(
    (payout) => payout.status === "PAID"
  );
  const paidOutAmount = paidPayouts.reduce(
    (sum, payout) => sum + payout.netAmount,
    0
  );

  const paymentRows = selectedPayments.map((payment) => ({
    ...payment,
    sourceType: payment.ticketOrderId ? "คำสั่งซื้อตั๋ว" : "ใบสมัครบูธ",
    sourceId: payment.ticketOrderId ?? payment.vendorApplicationId,
  }));

  const summaryCards = [
    {
      label: "ยอดชำระสำเร็จ",
      value: `${paidAmount.toLocaleString("th-TH")} บาท`,
      detail: `จากการชำระสำเร็จ ${successfulPayments.length} รายการ`,
      color: "text-blue-700",
    },
    {
      label: "ยอดรอชำระ",
      value: `${paidAmountWaiting.toLocaleString("th-TH")} บาท`,
      detail: `มี ${pendingPayments.length} รายการกำลังรอชำระ`,
      color: "text-emerald-600",
    },
    {
      label: "ยอดคืนที่ดำเนินการ",
      value: `${processingRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: `${processingRefunds.length} รายการรอดำเนินการหรือกำลังดำเนินการ`,
      color: "text-violet-600",
    },
    {
      label: "ยอดโอนถึง Organizer แล้ว (ทั้งงาน)",
      value: `${paidOutAmount.toLocaleString("th-TH")} บาท`,
      detail: `จาก ${paidPayouts.length} รอบที่โอนสำเร็จ · Payout ไม่แยกตามประเภท`,
      color: "text-violet-600",
    },
  ];

  return (
    <>
      <OrganizerNavbar organizerProfileId={event?.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event?.organizerProfileId}>
        <main className="mx-auto max-w-6xl px-6 py-8">
              <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-4xl font-bold text-gray-900">My Events &gt; {event.title} &gt; Payments</h1>
                  <p className="text-sm text-gray-600">การจัดการการด้านเงินของงานนี้</p>
                </div>
              </div>

              <OrganizerSummaryCards cards={summaryCards} />

              <hr className="my-7 border-t border-gray-300" />

              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    รายการชำระเงิน
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    เลือกประเภทข้อมูลที่ต้องการดู
                  </p>
                </div>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">
                    ประเภทรายได้
                  </span>
                  <select
                    value={selectedIncome}
                    onChange={(changeEvent) =>
                      setSelectedIncome(changeEvent.target.value)
                    }
                    className="min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="ticket">Ticket (ตั๋ว)</option>
                    <option value="booth">Booth (บูธ)</option>
                  </select>
                </label>
              </div>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-[1100px] w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">เลขอ้างอิง</th>
                        <th className="px-4 py-3 font-medium">ประเภทต้นทาง</th>
                        <th className="px-4 py-3 font-medium">ID ต้นทาง</th>
                        <th className="px-4 py-3 font-medium">ยอด (THB)</th>
                        <th className="px-4 py-3 font-medium">วิธีชำระ</th>
                        <th className="px-4 py-3 font-medium">วันที่สร้าง</th>
                        <th className="px-4 py-3 font-medium">วันที่ชำระ</th>
                        <th className="px-4 py-3 font-medium">หมดอายุ</th>
                        <th className="px-4 py-3 font-medium">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paymentRows.length > 0 ? (
                        paymentRows.map((payment) => (
                          <tr key={payment.id} className="hover:bg-slate-50">
                            <td className="px-4 py-4 font-medium text-slate-900">
                              {payment.paymentNo}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {payment.sourceType}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {payment.sourceId}
                            </td>
                            <td className="px-4 py-4 font-medium text-slate-900">
                              {payment.amount.toLocaleString("th-TH")}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {payment.method === "PROMPTPAY_QR"
                                ? "PromptPay QR"
                                : payment.method}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {formatDateTime(payment.createdAt)}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {formatDateTime(payment.paidAt)}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {formatDateTime(payment.qrExpiresAt)}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {paymentStatusLabels[payment.status] ??
                                payment.status}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-4 py-10 text-center text-slate-500"
                          >
                            ไม่พบรายการชำระเงินในประเภทนี้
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