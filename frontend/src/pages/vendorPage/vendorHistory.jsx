import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../../api/AuthProvider.jsx";
import { getVendorApplicationsDetail } from "../../api/vendorApi.js";
import StatusBadge from "../../components/badges/vendorApplicationBadge";
import SidebarLayout from "../../components/sidebarLayout";

const dateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});

const moneyFormatter = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
});

export default function VendorHistory() {
  const { authenticatedFetch } = useAuth();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");

    getVendorApplicationsDetail(authenticatedFetch, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setHistory(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message || "โหลดประวัติการจองไม่สำเร็จ");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [authenticatedFetch]);

  const filteredHistory =
    statusFilter === "ALL"
      ? history
      : history.filter((application) => application.status === statusFilter);

  return (
    <SidebarLayout>
      <section className="w-full bg-slate-100">
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-4xl font-bold text-gray-900">
                Booking History
              </h1>
              <p className="text-sm text-gray-600">ประวัติการจองบูธของฉัน</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              สถานะ
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="PENDING_PAYMENT">รอชำระเงิน</option>
                <option value="PAYMENT_EXPIRED">เกินกำหนดชำระ</option>
                <option value="PAID_PENDING_REVIEW">รอผู้จัดตรวจสอบ</option>
                <option value="CONFIRMED">อนุมัติแล้ว</option>
                <option value="REJECTED">ไม่ผ่านการอนุมัติ</option>
                <option value="CANCELLED">ยกเลิกแล้ว</option>
              </select>
            </label>
          </div>

          {isLoading ? (
            <p role="status" className="text-gray-600">
              กำลังโหลดประวัติการจอง...
            </p>
          ) : error ? (
            <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
              {error}
            </p>
          ) : history.length === 0 ? (
            <p role="status" className="rounded-xl bg-white p-6 text-gray-600">
              คุณยังไม่เคยจองบูธในอีเวนต์ใด ๆ
            </p>
          ) : filteredHistory.length === 0 ? (
            <p role="status" className="rounded-xl bg-white p-6 text-gray-600">
              ไม่พบประวัติการจองในสถานะนี้
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {filteredHistory.map((reservation) => {
                const event = reservation.event;
                const booth = reservation.booth;
                const zone = booth?.zone || "ไม่ระบุโซน";
                const sizeText =
                  booth?.widthM && booth?.depthM
                    ? `${booth.widthM} × ${booth.depthM} ม.`
                    : "ไม่ระบุขนาด";
                const price = Number(booth?.price ?? 0);

                return (
                  <article
                    key={reservation.id}
                    className="rounded-xl border border-gray-100 bg-white p-6 shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-2xl font-semibold text-gray-900">
                        {event?.title ?? "ไม่พบข้อมูลงาน"}
                      </h2>
                      <StatusBadge status={reservation.status} />
                    </div>

                    <p className="mt-2 text-sm text-gray-500">
                      เลขที่การจอง #{reservation.id} · สมัครเมื่อ{" "}
                      {dateFormatter.format(new Date(reservation.createdAt))}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-gray-700">
                      <p>
                        Booth{" "}
                        <span className="ml-1 rounded-full bg-purple-600 px-3 py-1 text-white">
                          {reservation.boothCode}
                        </span>
                      </p>
                      <p>
                        Zone{" "}
                        <span className="ml-1 rounded-full bg-blue-600 px-3 py-1 text-white">
                          {zone}
                        </span>
                      </p>
                      <p>{event?.venueName ?? "ไม่ระบุสถานที่"}</p>
                    </div>

                    <p className="mt-3 text-sm text-gray-600">
                      {event?.startAt && event?.endAt
                        ? `${dateFormatter.format(new Date(event.startAt))} - ${dateFormatter.format(new Date(event.endAt))}`
                        : "ไม่ระบุวันจัดงาน"}
                    </p>

                    <div className="my-4 rounded-lg bg-gray-100 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="font-medium text-gray-900">
                            การชำระเงิน
                          </h3>
                          <p className="mt-1 text-sm text-gray-600">
                            {reservation.paidAt
                              ? `ชำระเมื่อ ${dateFormatter.format(new Date(reservation.paidAt))}`
                              : "ยังไม่มีข้อมูลการชำระเงิน"}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-sm ${
                            reservation.paidAt
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {reservation.paidAt ? "ชำระแล้ว" : "ยังไม่ชำระ"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-gray-600">
                        ขนาดบูธ {sizeText}
                      </p>
                      <p className="text-sm text-gray-600">
                        ราคา {moneyFormatter.format(price)}
                      </p>
                    </div>

                    {reservation.rejectionReason && (
                      <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        เหตุผลที่ไม่อนุมัติ: {reservation.rejectionReason}
                      </p>
                    )}

                    {event?.slug && (
                      <Link
                        to={`/vendor/events/${encodeURIComponent(event.slug)}`}
                        className="inline-block text-sm font-medium text-[#1242A3] hover:underline"
                      >
                        ดูรายละเอียดอีเวนต์ →
                      </Link>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </section>
    </SidebarLayout>
  );
}
