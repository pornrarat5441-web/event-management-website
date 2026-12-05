import { useEffect, useMemo, useState } from "react";

import { useAuth } from "../../api/AuthProvider.jsx";
import { getVendorApplicationsDetail } from "../../api/vendorApi.js";
import OrganizerSummaryCards from "../../components/OrganizerSummaryCards.jsx";
import SidebarLayout from "../../components/sidebarLayout.jsx";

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
  const { authenticatedFetch } = useAuth();
  const [applications, setApplications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");

    getVendorApplicationsDetail(authenticatedFetch, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setApplications(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message || "โหลดรายการชำระเงินไม่สำเร็จ");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [authenticatedFetch]);

  const { payments, refunds } = useMemo(() => {
    const flatPayments = [];
    const flatRefunds = [];

    for (const app of applications) {
      for (const payment of app.payments ?? []) {
        const numericAmount = Number(payment.amount ?? 0);
        flatPayments.push({
          ...payment,
          amount: numericAmount,
          application: app,
        });
        for (const refund of payment.refunds ?? []) {
          flatRefunds.push({
            ...refund,
            amount: Number(refund.amount ?? 0),
            paymentId: payment.id,
          });
        }
      }
    }

    flatPayments.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return { payments: flatPayments, refunds: flatRefunds };
  }, [applications]);

  const paidPayments = payments.filter((p) => p.status === "PAID");
  const pendingPayments = payments.filter((p) => p.status === "PENDING");
  const processingRefunds = refunds.filter((r) =>
    ["PENDING", "PROCESSING"].includes(r.status),
  );
  const completedRefunds = refunds.filter((r) => r.status === "COMPLETED");

  const paidTotal = paidPayments.reduce((sum, p) => sum + p.amount, 0);
  const pendingTotal = pendingPayments.reduce((sum, p) => sum + p.amount, 0);
  const processingRefundTotal = processingRefunds.reduce(
    (sum, r) => sum + r.amount,
    0,
  );
  const completedRefundTotal = completedRefunds.reduce(
    (sum, r) => sum + r.amount,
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

        {isLoading ? (
          <p role="status" className="text-gray-600">
            กำลังโหลดข้อมูลการชำระเงิน...
          </p>
        ) : error ? (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </p>
        ) : (
          <>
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
                <table className="w-full min-w-[1150px] text-left text-sm">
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
                        const application = payment.application;
                        const paymentRefunds = payment.refunds ?? [];

                        return (
                          <tr
                            key={payment.id}
                            className="align-top hover:bg-slate-50"
                          >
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
                                  <div
                                    key={refund.id}
                                    className="mb-2 last:mb-0"
                                  >
                                    <p className="font-medium">
                                      {refundStatusLabels[refund.status] ??
                                        refund.status}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      {refund.refundNo} ·{" "}
                                      {Number(refund.amount).toLocaleString(
                                        "th-TH",
                                      )}{" "}
                                      บาท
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
          </>
        )}
      </main>
    </SidebarLayout>
  );
}
