import { useParams } from "react-router-dom";

import OrganizerSummaryCards from "../../components/OrganizerSummaryCards.jsx";
import SidebarLayout from "../../components/sidebarLayout.jsx";
import {
  mockPayments,
  mockRefunds,
  mockVendorApplications,
} from "../../../../backend/src/mocks/vendorMock.js";

const formatDateTime = (value) =>
  value
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok",
      }).format(new Date(value))
    : "—";

const paymentStatusLabels = {
  PENDING: "รอชำระ",
  PAID: "ชำระแล้ว",
  FAILED: "ไม่สำเร็จ",
  EXPIRED: "หมดอายุ",
  CANCELLED: "ยกเลิก",
};

const refundStatusLabels = {
  PENDING: "รอดำเนินการ",
  PROCESSING: "กำลังดำเนินการ",
  COMPLETED: "คืนเงินแล้ว",
  FAILED: "คืนเงินไม่สำเร็จ",
  CANCELLED: "ยกเลิก",
};

export default function VendorPayment() {
  const { id } = useParams();
  const applications = mockVendorApplications.filter(
    (application) => application.vendorProfileId === id,
  );
  const applicationsById = new Map(
    applications.map((application) => [application.id, application]),
  );
  const payments = mockPayments
    .filter((payment) => applicationsById.has(payment.vendorApplicationId))
    .sort(
      (first, second) =>
        new Date(second.createdAt).getTime() -
        new Date(first.createdAt).getTime(),
    );
  const paymentIds = new Set(payments.map((payment) => payment.id));
  const refunds = mockRefunds.filter((refund) =>
    paymentIds.has(refund.paymentId),
  );

  const paidPayments = payments.filter((payment) => payment.status === "PAID");
  const pendingPayments = payments.filter(
    (payment) => payment.status === "PENDING",
  );
  const processingRefunds = refunds.filter((refund) =>
    ["PENDING", "PROCESSING"].includes(refund.status),
  );
  const completedRefunds = refunds.filter(
    (refund) => refund.status === "COMPLETED",
  );
  const paidTotal = paidPayments.reduce(
    (total, payment) => total + payment.amount,
    0,
  );
  const pendingTotal = pendingPayments.reduce(
    (total, payment) => total + payment.amount,
    0,
  );
  const processingRefundTotal = processingRefunds.reduce(
    (total, refund) => total + refund.amount,
    0,
  );
  const completedRefundTotal = completedRefunds.reduce(
    (total, refund) => total + refund.amount,
    0,
  );

  const summaryCards = [
    {
      label: "ยอดชำระสำเร็จ",
      value: `${paidTotal.toLocaleString("th-TH")} บาท`,
      detail: `จาก ${paidPayments.length} รายการ`,
      color: "text-blue-700",
    },
    {
      label: "ยอดรอชำระ",
      value: `${pendingTotal.toLocaleString("th-TH")} บาท`,
      detail: `จาก ${pendingPayments.length} รายการ`,
      color: "text-amber-600",
    },
    {
      label: "ยอดคืนเงินที่กำลังดำเนินการ",
      value: `${processingRefundTotal.toLocaleString("th-TH")} บาท`,
      detail: `จาก ${processingRefunds.length} รายการ`,
      color: "text-violet-600",
    },
    {
      label: "ยอดสุทธิที่จ่ายจริง",
      value: `${(paidTotal - completedRefundTotal).toLocaleString("th-TH")} บาท`,
      detail: "หักเฉพาะยอดคืนเงินที่สำเร็จแล้ว",
      color: "text-emerald-700",
    },
  ];

  return (
    <SidebarLayout>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-7">
          <h1 className="text-4xl font-bold text-gray-900">My Payments</h1>
          <p className="text-sm text-gray-600">
            รายการชำระค่าบูธและคืนเงินของร้าน
          </p>
        </div>

        <OrganizerSummaryCards cards={summaryCards} />

        <hr className="my-7 border-t border-gray-300" />

        <div className="mb-5">
          <h2 className="text-xl font-semibold text-slate-900">
            รายการชำระเงินค่าบูธ
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            แสดงรายการที่เชื่อมกับใบจองบูธของร้านนี้
          </p>
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-[1150px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">เลขอ้างอิง</th>
                  <th className="px-4 py-3 font-medium">อีเวนต์ / ใบจอง</th>
                  <th className="px-4 py-3 font-medium">บูธ</th>
                  <th className="px-4 py-3 font-medium">ยอด (THB)</th>
                  <th className="px-4 py-3 font-medium">วิธีชำระ</th>
                  <th className="px-4 py-3 font-medium">วันที่สร้าง</th>
                  <th className="px-4 py-3 font-medium">วันที่ชำระ</th>
                  <th className="px-4 py-3 font-medium">สถานะชำระ</th>
                  <th className="px-4 py-3 font-medium">การคืนเงิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length > 0 ? (
                  payments.map((payment) => {
                    const application = applicationsById.get(
                      payment.vendorApplicationId,
                    );
                    const paymentRefunds = refunds.filter(
                      (refund) => refund.paymentId === payment.id,
                    );

                    return (
                      <tr key={payment.id} className="align-top hover:bg-slate-50">
                        <td className="px-4 py-4 font-medium text-slate-900">
                          {payment.paymentNo}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          <p>{application?.event?.title ?? "—"}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            ใบจอง #{application?.id ?? "—"}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {application?.boothCode ?? "—"}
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
                          {paymentStatusLabels[payment.status] ??
                            payment.status}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {paymentRefunds.length > 0 ? (
                            paymentRefunds.map((refund) => (
                              <div key={refund.id} className="mb-2 last:mb-0">
                                <p className="font-medium">
                                  {refundStatusLabels[refund.status] ??
                                    refund.status}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {refund.refundNo} ·{" "}
                                  {refund.amount.toLocaleString("th-TH")} บาท
                                </p>
                              </div>
                            ))
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      ยังไม่มีรายการชำระเงินค่าบูธ
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </SidebarLayout>
  );
}
