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

const ACTIVE_STATUSES = new Set([
  "PENDING_PAYMENT",
  "PAID_PENDING_REVIEW",
  "CONFIRMED",
]);

export default function VendorReserve() {
  const { authenticatedFetch } = useAuth();
  const [applications, setApplications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [floorPlanModal, setFloorPlanModal] = useState(null);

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
          setError(err.message || "โหลดรายการจองไม่สำเร็จ");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [authenticatedFetch]);

  const reservations = applications.filter((app) =>
    ACTIVE_STATUSES.has(app.status),
  );

  return (
    <SidebarLayout>
      <section className="w-full bg-slate-100">
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-4xl font-bold text-gray-900">
                My Reservations
              </h1>
              <p className="text-sm text-gray-600">การจองของฉัน</p>
            </div>
            <Link
              to="/vendor-search-event"
              className="rounded-xl bg-[#1242A3] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900"
            >
              ค้นหาอีเวนต์เพื่อจองบูธ
            </Link>
          </div>

          {isLoading ? (
            <p role="status" className="text-gray-600">
              กำลังโหลดข้อมูลการจอง...
            </p>
          ) : error ? (
            <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
              {error}
            </p>
          ) : reservations.length === 0 ? (
            <p role="status" className="rounded-xl bg-white p-6 text-gray-600">
              ยังไม่มีรายการจองที่กำลังดำเนินการ
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {reservations.map((reservation) => {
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
                        {event?.title ?? "ไม่พบชื่ออีเวนต์"}
                      </h2>
                      <StatusBadge status={reservation.status} />
                    </div>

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
                      <p>{event?.venueName || "ไม่ระบุสถานที่"}</p>
                    </div>

                    {event?.startAt && event?.endAt && (
                      <p className="mt-3 text-sm text-gray-600">
                        {dateFormatter.format(new Date(event.startAt))} -{" "}
                        {dateFormatter.format(new Date(event.endAt))}
                      </p>
                    )}

                    <div className="my-4 rounded-lg bg-gray-100 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-medium text-gray-900">
                          การชำระเงิน
                        </h3>
                        <span className="text-sm font-medium text-gray-700">
                          {reservation.paidAt ? "ชำระแล้ว" : "รอชำระเงิน"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-gray-600">
                        ขนาดบูธ {sizeText}
                      </p>
                      <p className="text-sm text-gray-600">
                        ราคา {moneyFormatter.format(price)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {event?.slug && (
                        <Link
                          to={`/vendor/events/${encodeURIComponent(event.slug)}`}
                          className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50"
                        >
                          {reservation.status === "PENDING_PAYMENT"
                            ? "ไปชำระเงิน / ดูรายละเอียด"
                            : "ดูรายละเอียดงาน"}
                        </Link>
                      )}

                      {event?.floorPlanImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setFloorPlanModal({
                              title: event.title,
                              url: event.floorPlanImageUrl,
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50"
                        >
                          ดูแผนผัง
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </section>

      {floorPlanModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setFloorPlanModal(null)}
        >
          <div
            className="max-h-[90vh] max-w-3xl overflow-auto rounded-2xl bg-white p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold text-gray-900">
                แผนผัง: {floorPlanModal.title}
              </h3>
              <button
                type="button"
                onClick={() => setFloorPlanModal(null)}
                className="rounded-lg px-3 py-1 text-sm font-medium text-gray-600 hover:bg-gray-100"
              >
                ปิด
              </button>
            </div>
            <img
              src={floorPlanModal.url}
              alt={`แผนผัง ${floorPlanModal.title}`}
              className="w-full rounded-xl"
            />
          </div>
        </div>
      )}
    </SidebarLayout>
  );
}
