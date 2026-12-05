import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import {
  mockBooths,
  mockEvents,
  mockVendorApplications,
} from "../../../../../backend/src/mocks/vendorMock.js";

const boothStatusConfig = {
  AVAILABLE: {
    label: "ว่าง",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  PAYMENT_HOLD: {
    label: "รอชำระเงิน",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  RESERVED_PENDING_REVIEW: {
    label: "รอตรวจสอบ",
    className: "bg-violet-50 text-violet-700 border-violet-200",
  },
  RESERVED: {
    label: "จองแล้ว",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  REFUND_HOLD: {
    label: "รอคืนเงิน",
    className: "bg-orange-50 text-orange-700 border-orange-200",
  },
  UNAVAILABLE: {
    label: "ไม่พร้อมใช้งาน",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export default function OrganizerEventBoothManagement() {
  const { id } = useParams();
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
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
  const zones = [
    ...new Map(
      booths
        .filter((booth) => booth.zone)
        .map((booth) => [booth.zone.id, booth.zone]),
    ).values(),
  ].sort((a, b) => a.sortOrder - b.sortOrder);
  const boothRows = booths.map((booth) => ({
    booth,
    application: mockVendorApplications.find(
      (application) =>
        application.boothId === booth.id ||
        application.id === booth.heldByApplicationId,
    ),
  }));
  const filteredBoothRows = boothRows.filter(({ booth, application }) => {
    const searchText = search.trim().toLocaleLowerCase();
    const matchesSearch =
      !searchText ||
      [
        booth.boothCode,
        booth.boothName,
        booth.zone?.name,
        booth.boothType?.name,
        application?.vendorProfile?.shopName,
      ]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase().includes(searchText));

    return (
      matchesSearch &&
      (!zoneFilter || booth.zoneId === zoneFilter) &&
      (!statusFilter || booth.status === statusFilter)
    );
  });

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
    <>
      <OrganizerNavbar organizerProfileId={event?.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event?.organizerProfileId}>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {event ? (
          <>
            <Link
              to={`/organizer/event/details/${event.id}`}
              className="text-sm font-medium text-blue-800 hover:underline"
            >
              กลับไปหน้าภาพรวม
            </Link>
            
            <div className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold text-gray-900">
                  Booth management
                </h1>
                <p className="text-sm text-gray-600">
                  {event.title} · บูธทั้งหมด {booths.length} บูธ
                </p>
              </div>
              <Link
                to={`/organizer/event/details/map/${event.id}`}
                className="rounded-full border border-blue-800 px-5 py-2 text-sm font-medium text-blue-800 transition hover:bg-blue-50"
              >
                ดูแผนผัง
              </Link>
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

            <section className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    รายการบูธ
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    แสดง {filteredBoothRows.length} จาก {booths.length} บูธ
                  </p>
                </div>
              </div>

              <div className="grid gap-3 border-b border-slate-200 p-5 md:grid-cols-[minmax(0,1fr)_220px_220px]">
                <label className="block">
                  <span className="sr-only">ค้นหาบูธ</span>
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="ค้นหารหัสบูธ ชื่อบูธ หรือร้านค้า"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </label>

                <label className="block">
                  <span className="sr-only">กรองตามโซน</span>
                  <select
                    value={zoneFilter}
                    onChange={(event) => setZoneFilter(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="">ทุกโซน</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="sr-only">กรองตามสถานะ</span>
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="">ทุกสถานะ</option>
                    {Object.entries(boothStatusConfig).map(
                      ([status, config]) => (
                        <option key={status} value={status}>
                          {config.label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </div>

              {filteredBoothRows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-[900px] w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-medium">บูธ</th>
                        <th className="px-5 py-3 font-medium">โซน</th>
                        <th className="px-5 py-3 font-medium">ประเภท / ขนาด</th>
                        <th className="px-5 py-3 font-medium">ร้านค้า</th>
                        <th className="px-5 py-3 font-medium">ราคา</th>
                        <th className="px-5 py-3 font-medium">สถานะ</th>
                        <th className="px-5 py-3 font-medium">แผนผัง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBoothRows.map(({ booth, application }) => {
                        const status =
                          boothStatusConfig[booth.status] ?? {
                            label: booth.status,
                            className:
                              "bg-slate-100 text-slate-700 border-slate-200",
                          };
                        const boothSize =
                          booth.boothType?.widthM && booth.boothType?.depthM
                            ? `${booth.boothType.widthM} × ${booth.boothType.depthM} m`
                            : "—";

                        return (
                          <tr key={booth.id} className="hover:bg-slate-50">
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-900">
                                {booth.boothCode}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {booth.boothName ?? "ยังไม่ได้ตั้งชื่อ"}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-slate-700">
                              {booth.zone?.name ?? "ไม่ระบุโซน"}
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-slate-700">
                                {booth.boothType?.name ?? "ไม่ระบุประเภท"}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {boothSize}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-slate-700">
                              {application?.vendorProfile?.shopName ??
                                "ยังไม่มีผู้จอง"}
                            </td>
                            <td className="px-5 py-4 font-medium text-slate-900">
                              {booth.boothType?.price != null
                                ? `฿${booth.boothType.price.toLocaleString("th-TH")}`
                                : "—"}
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${status.className}`}
                              >
                                {status.label}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <Link
                                to={`/organizer/event/details/map/${event.id}`}
                                className="font-medium text-blue-700 hover:underline"
                              >
                                ดูแผนผัง
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="p-6 text-sm text-slate-500">
                  ไม่พบบูธที่ตรงกับเงื่อนไขการค้นหา
                </p>
              )}
            </section>
          </>
        ) : (
          <p role="alert" className="text-red-700">
            ไม่พบอีเวนต์รหัส {id}
          </p>
        )}
      </main>
      </OgSidebarLayout>
    </>
  );
}