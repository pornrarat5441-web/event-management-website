import { useParams } from "react-router-dom";

import StatusBadge from "../../components/badges/vendorApplicationBadge";
import SidebarLayout from "../../components/sidebarLayout";
import { mockVendorApplications } from "../../../../backend/src/mocks/vendorMock";

const dateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});

export default function VendorReserve() {
  const { id } = useParams();
  const reservations = mockVendorApplications.filter(
    (reservation) => reservation.vendorProfileId === id,
  );

  return (
    <SidebarLayout>
      <section className="w-full bg-slate-100">
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="mb-7">
            <h1 className="text-4xl font-bold text-gray-900">My Reservations</h1>
            <p className="text-sm text-gray-600">การจองของฉัน</p>
          </div>

          {reservations.length === 0 ? (
            <p role="status" className="text-gray-600">
              ยังไม่มีรายการจอง
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {reservations.map((reservation) => {
                const event = reservation.event;
                const zone = reservation.boothCode?.split("-")[0] ?? "—";

                return (
                  <article
                    key={reservation.id}
                    className="rounded-xl border border-gray-100 bg-white p-6 shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-2xl font-semibold text-gray-900">
                        {event.title}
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
                      <p>{event.venueName}</p>
                    </div>

                    <p className="mt-3 text-sm text-gray-600">
                      {dateFormatter.format(new Date(event.startAt))} -{" "}
                      {dateFormatter.format(new Date(event.endAt))}
                    </p>

                    <div className="my-4 rounded-lg bg-gray-100 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-medium text-gray-900">
                          การชำระเงิน
                        </h3>
                        <span className="text-sm text-gray-700">
                          {reservation.paidAt ? "ชำระแล้ว" : "รอชำระเงิน"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-gray-600">
                        ขนาดบูธ 100 x 100
                      </p>
                      <p className="text-sm text-gray-600">ราคา ฿1,000</p>
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50 active:scale-[0.99]"
                      >
                        <svg
                          aria-hidden="true"
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M8 5h8a2 2 0 012 2v12H6V7a2 2 0 012-2zm2-2h4a2 2 0 012 2v2h-8V5a2 2 0 012-2zm-1 8h6m-6 4h6"
                          />
                        </svg>
                        ดูรายละเอียด
                      </button>
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50 active:scale-[0.99]"
                      >
                        <svg
                          aria-hidden="true"
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5zm6-2.5v13.5m6-11V20"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6 9h1m8 1h1m-1 4h1"
                          />
                        </svg>
                        ดูแผนผัง
                      </button>
                    </div>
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
