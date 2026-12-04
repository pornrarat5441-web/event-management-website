import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import VendorApplicationBadge from "../../../components/badges/vendorApplicationBadge.jsx";
import {
  mockBooths,
  mockEvents,
  mockVendorApplications,
} from "../../../../../backend/src/mocks/vendorMock.js";

const applicationStatusOptions = [
  { value: "PENDING_PAYMENT", label: "รอชำระเงิน" },
  { value: "PAYMENT_EXPIRED", label: "เกินกำหนดชำระ" },
  { value: "PAID_PENDING_REVIEW", label: "รอผู้จัดตรวจสอบ" },
  { value: "CONFIRMED", label: "อนุมัติแล้ว" },
  { value: "REJECTED", label: "ไม่ผ่านการอนุมัติ" },
  { value: "CANCELLED", label: "ยกเลิกแล้ว" },
];

export default function OrganizerEventVendorManagement() {
  const { id } = useParams();
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const event = mockEvents.find((item) => item.id === id);
  const applications = event
    ? mockVendorApplications.filter(
        (application) => application.eventId === event.id,
      )
    : [];
  const applicationRows = applications
    .map((application) => ({
      application,
      booth: mockBooths.find((booth) => booth.id === application.boothId),
    }))
    .sort(
      (a, b) =>
        new Date(b.application.createdAt).getTime() -
        new Date(a.application.createdAt).getTime(),
    );
  const zones = [
    ...new Map(
      applicationRows
        .filter(({ booth }) => booth?.zone)
        .map(({ booth }) => [booth.zone.id, booth.zone]),
    ).values(),
  ].sort((a, b) => a.sortOrder - b.sortOrder);

  const searchText = search.trim().toLocaleLowerCase();
  const filteredRows = applicationRows.filter(({ application, booth }) => {
    const vendor = application.vendorProfile;
    const matchesSearch =
      !searchText ||
      [
        vendor?.shopName,
        vendor?.shopDescription,
        vendor?.contactEmail,
        vendor?.contactPhone,
        booth?.boothCode,
        application.boothCode,
        application.applicationMessage,
      ]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase().includes(searchText));

    return (
      matchesSearch &&
      (!zoneFilter || booth?.zoneId === zoneFilter) &&
      (!statusFilter || application.status === statusFilter)
    );
  });

  const countByStatus = (...statuses) =>
    applications.filter((application) =>
      statuses.includes(application.status),
    ).length;
  const summaryCards = [
    {
      label: "ใบสมัครทั้งหมด",
      value: applications.length,
      detail: "ใบสมัครร้านค้าในอีเวนต์นี้",
      color: "text-slate-900",
    },
    {
      label: "รอชำระเงิน",
      value: countByStatus("PENDING_PAYMENT"),
      detail: "รอร้านค้าชำระค่าบูธ",
      color: "text-amber-600",
    },
    {
      label: "รอตรวจสอบ",
      value: countByStatus("PAID_PENDING_REVIEW"),
      detail: "ชำระแล้ว รอผู้จัดพิจารณา",
      color: "text-violet-700",
    },
    {
      label: "อนุมัติแล้ว",
      value: countByStatus("CONFIRMED"),
      detail: "ร้านค้าที่ได้รับการยืนยัน",
      color: "text-emerald-600",
    },
  ];

  const formatDate = (value) =>
    new Intl.DateTimeFormat("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Bangkok",
    }).format(new Date(value));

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

        <header className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-800">
              Vendor management
            </p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">
              จัดการร้านค้า
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              {event.title} · ใบสมัครทั้งหมด {applications.length} รายการ
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/organizer/event/details/booths/${event.id}`}
              className="rounded-full border border-blue-800 px-5 py-2 text-sm font-medium text-blue-800 transition hover:bg-blue-50"
            >
              จัดการบูธ
            </Link>
            <Link
              to={`/organizer/event/details/map/${event.id}`}
              className="rounded-full bg-blue-800 px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-900"
            >
              ดูแผนผัง
            </Link>
          </div>
        </header>

        <section
          aria-label="สรุปใบสมัครร้านค้า"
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
          <div className="border-b border-slate-200 p-5">
            <h2 className="text-lg font-semibold text-slate-900">
              รายชื่อร้านค้าที่สมัคร
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              แสดง {filteredRows.length} จาก {applications.length} รายการ
            </p>
          </div>

          <div className="grid gap-3 border-b border-slate-200 p-5 md:grid-cols-[minmax(0,1fr)_220px_220px]">
            <label className="block">
              <span className="sr-only">ค้นหาร้านค้า</span>
              <input
                type="search"
                value={search}
                onChange={(inputEvent) => setSearch(inputEvent.target.value)}
                placeholder="ค้นหาชื่อร้าน อีเมล เบอร์โทร หรือบูธ"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </label>

            <label className="block">
              <span className="sr-only">กรองตามโซน</span>
              <select
                value={zoneFilter}
                onChange={(inputEvent) => setZoneFilter(inputEvent.target.value)}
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
              <span className="sr-only">กรองตามสถานะใบสมัคร</span>
              <select
                value={statusFilter}
                onChange={(inputEvent) =>
                  setStatusFilter(inputEvent.target.value)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">ทุกสถานะ</option>
                {applicationStatusOptions.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {filteredRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-237.5 text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">ร้านค้า</th>
                    <th className="px-5 py-3 font-medium">ช่องทางติดต่อ</th>
                    <th className="px-5 py-3 font-medium">บูธ / โซน</th>
                    <th className="px-5 py-3 font-medium">รายละเอียดใบสมัคร</th>
                    <th className="px-5 py-3 font-medium">วันที่สมัคร</th>
                    <th className="px-5 py-3 font-medium">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map(({ application, booth }) => {
                    const vendor = application.vendorProfile;

                    return (
                      <tr
                        key={application.id}
                        className="align-top hover:bg-slate-50"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">
                            {vendor?.shopName ?? "ไม่พบชื่อร้าน"}
                          </p>
                          <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                            {vendor?.shopDescription ?? "ไม่มีคำอธิบายร้านค้า"}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          <p>{vendor?.contactEmail ?? "ไม่ระบุอีเมล"}</p>
                          <p className="mt-1 text-xs">
                            {vendor?.contactPhone ?? "ไม่ระบุเบอร์โทร"}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-medium text-slate-800">
                            {application.boothCode ??
                              booth?.boothCode ??
                              "ยังไม่ระบุบูธ"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {booth?.zone?.name ?? "ไม่ระบุโซน"}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p
                            className="max-w-xs truncate text-slate-600"
                            title={application.applicationMessage ?? ""}
                          >
                            {application.applicationMessage ??
                              "ไม่มีรายละเอียดเพิ่มเติม"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {formatDate(application.createdAt)}
                        </td>
                        <td className="px-5 py-4">
                          <VendorApplicationBadge status={application.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-6 text-sm text-slate-500">
              {applications.length === 0
                ? "ยังไม่มีร้านค้าสมัครอีเวนต์นี้"
                : "ไม่พบร้านค้าที่ตรงกับเงื่อนไขการค้นหา"}
            </p>
          )}
        </section>
      </main>
      </OgSidebarLayout>
    </>
  );
}