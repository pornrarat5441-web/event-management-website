import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import {
  mockBooths,
  mockBoothZones,
  mockEvents,
} from "../../../../../backend/src/mocks/vendorMock.js";

const boothStatusConfig = {
  AVAILABLE: {
    label: "ว่าง",
    className: "border-green-500 bg-green-500 text-white",
  },
  PAYMENT_HOLD: {
    label: "รอชำระเงิน",
    className: "border-amber-500 bg-amber-500 text-white",
  },
  RESERVED_PENDING_REVIEW: {
    label: "รอตรวจสอบ",
    className: "border-violet-500 bg-violet-500 text-white",
  },
  RESERVED: {
    label: "จองแล้ว",
    className: "border-red-500 bg-red-500 text-white",
  },
  REFUND_HOLD: {
    label: "รอคืนเงิน",
    className: "border-indigo-500 bg-indigo-500 text-white",
  },
  UNAVAILABLE: {
    label: "ไม่พร้อมใช้งาน",
    className: "border-slate-400 bg-slate-400 text-white",
  },
};

export default function OrganizerEventMap() {
  const { id } = useParams();
  const [selectedBoothId, setSelectedBoothId] = useState(null);
  const event = mockEvents.find((item) => item.id === id);
  const zones = event
    ? mockBoothZones
        .filter((zone) => zone.eventId === event.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    : [];
  const booths = event
    ? mockBooths.filter((booth) => booth.eventId === event.id)
    : [];
  const selectedBooth = booths.find((booth) => booth.id === selectedBoothId);
  const selectedZone = selectedBooth
    ? zones.find((zone) => zone.id === selectedBooth.zoneId)
    : null;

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
              Floor Map · แผนผังบูธ
            </h1>
            <p className="text-sm text-slate-600">แผนผังบูธงาน {event.title}</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {Object.entries(boothStatusConfig).map(([status, config]) => (
              <span
                key={status}
                className="inline-flex items-center gap-1.5 text-xs text-slate-600"
              >
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-sm ${config.className}`}
                />
                {config.label}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm bg-indigo-500"
              />
              เลือกอยู่
            </span>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            {zones.length > 0 && booths.length > 0 && (
              <div className="mb-7 flex justify-center">
                <div className="rounded-xl bg-slate-900 px-7 py-2 text-xs font-bold tracking-widest text-white">
                  MAIN STAGE
                </div>
              </div>
            )}
            {zones.length > 0 ? (
              <div className="space-y-6">
                {zones.map((zone) => {
                  const zoneBooths = booths
                    .filter((booth) => booth.zoneId === zone.id)
                    .sort((a, b) =>
                      a.boothCode.localeCompare(b.boothCode, undefined, {
                        numeric: true,
                      }),
                    );

                  return (
                    <section
                      key={zone.id}
                      className="border-b border-slate-100 pb-5 last:border-0 last:pb-0"
                    >
                      <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                        {zone.name}
                      </h2>

                      {zoneBooths.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
                          {zoneBooths.map((booth) => {
                            const status =
                              boothStatusConfig[booth.status] ?? {
                                label: booth.status,
                                className:
                                  "border-slate-400 bg-slate-400 text-white",
                              };
                            const isSelected =
                              selectedBoothId === booth.id;
                            const boothSize =
                              booth.boothType?.widthM && booth.boothType?.depthM
                                ? `${booth.boothType.widthM}×${booth.boothType.depthM} m`
                                : null;

                            return (
                              <button
                                key={booth.id}
                                type="button"
                                aria-pressed={isSelected}
                                aria-label={`${booth.boothCode}: ${booth.boothName ?? "ยังไม่ได้ตั้งชื่อ"}, ${zone.name}, ${status.label}`}
                                onClick={() => setSelectedBoothId(booth.id)}
                                className={`flex aspect-square w-full flex-col items-center justify-center rounded-xl border p-2 text-center text-white transition hover:brightness-95 ${
                                  isSelected
                                    ? "border-indigo-600 bg-indigo-500"
                                    : status.className
                                }`}
                              >
                                <span className="text-sm font-bold sm:text-base">
                                  {booth.boothCode}
                                </span>
                                {boothSize && (
                                  <span className="mt-1 text-[10px] opacity-90">
                                    {boothSize}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
                          ยังไม่มีบูธในโซนนี้
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-6 text-sm text-slate-600">
                อีเวนต์นี้ยังไม่มีข้อมูลโซนและบูธ
              </p>
            )}
          </section>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-6">
            {selectedBooth ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Booth {selectedBooth.boothCode}
                  </h2>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      boothStatusConfig[selectedBooth.status]?.className ??
                      "border-slate-400 bg-slate-400 text-white"
                    }`}
                  >
                    {boothStatusConfig[selectedBooth.status]?.label ??
                      selectedBooth.status}
                  </span>
                </div>
                <dl className="mt-5 space-y-4 text-sm">
                  <div>
                    <dt className="text-slate-500">ชื่อบูธ</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {selectedBooth.boothName ?? "ยังไม่ได้ตั้งชื่อ"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">โซน</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {selectedZone?.name ?? "ไม่ระบุโซน"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">ขนาด</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {selectedBooth.boothType?.widthM &&
                      selectedBooth.boothType?.depthM
                        ? `${selectedBooth.boothType.widthM}×${selectedBooth.boothType.depthM} m`
                        : "ไม่ระบุ"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">ราคา</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {selectedBooth.boothType?.price != null
                        ? `฿${selectedBooth.boothType.price.toLocaleString("th-TH")}`
                        : "ไม่ระบุ"}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-slate-900">
                  รายละเอียดบูธ
                </h2>
                <p className="mt-3 text-sm leading-6 text-slate-500">
                  เลือกบล็อกบูธบนแผนผัง เพื่อดูชื่อ โซน ขนาด และราคา
                </p>
              </>
            )}
          </aside>
        </div>
      </main>
      </OgSidebarLayout>
    </>
  );
}