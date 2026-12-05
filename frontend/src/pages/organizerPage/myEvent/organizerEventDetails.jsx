import { useState } from 'react';
import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import {
  mockEvents,
  mockVendorApplications,
} from "../../../../../backend/src/mocks/vendorMock.js";

export default function OrganizerEventDetails() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const { id } = useParams();
  const event = mockEvents.find((item) => item.id === id);
  
  const bannerLinks = event
    ? mockEvents
        .filter((item) => item.organizerProfileId === event.organizerProfileId)
        .map((item) => ({
          label: item.title,
          to: `/organizer/event/details/${item.id}`,
        }))
    : [];
  const applications = event
    ? mockVendorApplications.filter(
        (application) => application.eventId === event.id,
      )
    : [];
  const pendingApplications = applications.filter(
    (application) => application.status === "PENDING",
  );
  const confirmedApplications = applications.filter(
    (application) => application.status === "CONFIRMED",
  );
  const unpaidApplications = confirmedApplications.filter(
    (application) => !application.paidAt,
  );
  const remainingBooths = event?.maxVendors
    ? Math.max(event.maxVendors - confirmedApplications.length, 0)
    : null;
  const latestApplications = [...applications]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 4);

  const formatDate = (date) =>
    new Intl.DateTimeFormat("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Bangkok",
    }).format(new Date(date));

  const getApplicationStatusLabel = (status) => {
    if (status === "CONFIRMED") return "ยืนยันแล้ว";
    if (status === "PENDING") return "รอตรวจสอบ";
    if (status === "REJECTED") return "ไม่อนุมัติ";
    return status;
  };

  return (
    <>
      <OrganizerNavbar organizerProfileId={event?.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event?.organizerProfileId}>
      <main className="max-w-4xl px-6 pt-8">
        {event ? (
          <>
            <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold text-gray-900">My Events &gt; {event.title}</h1>
              </div>
            </div>
          </>
        ) : (
          <p role="alert" className="text-red-700">
            ไม่พบอีเวนต์ที่ต้องการ
          </p>
        )}
      </main>
      
      {event && (
        <div className="relative min-h-[240px] overflow-hidden shadow-lg md:min-h-[320px]">
          <img
            src={event.coverImageUrl}
            alt={event.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
          />
          <div className="relative z-10 flex min-h-[240px] flex-col justify-between gap-6 px-8 py-6 text-white md:min-h-[320px] md:flex-row md:items-baseline">
            <div>
              <h1 className="text-3xl font-bold">{event.title}</h1>
            </div>

            {/* กล่อง Dropdown */}
            <div className="relative w-full md:w-auto">
              <button
                type="button"
                aria-expanded={isDropdownOpen}
                aria-haspopup="menu"
                onClick={() => setIsDropdownOpen((isOpen) => !isOpen)}
                className="flex w-full cursor-pointer items-center justify-between rounded-4xl bg-white px-5 py-3 font-bold text-blue-700 shadow transition hover:bg-gray-50 md:w-64"
              >
                <span>เลือกอีเวนต์</span>
                <span
                  aria-hidden="true"
                  className={`transition-transform duration-200 ${
                    isDropdownOpen ? "rotate-180" : ""
                  }`}
                >
                  ▼
                </span>
              </button>

              {isDropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-gray-100 bg-white py-2 text-gray-800 shadow-xl md:w-64"
                >
                  {bannerLinks.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      onClick={() => setIsDropdownOpen(false)}
                      className="block truncate px-4 py-2.5 text-sm font-medium transition hover:bg-blue-50 hover:text-blue-600"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <section className='mx-auto max-w-6xl px-6 pt-8'>
        <div className='flex justify-between '>
          <div className='flex text-base bg-black text-white rounded-4xl px-5 py-2'>ภาพรวม</div>
          {event && (
            <Link
              to={`/organizer/event/details/booths/${event.id}`}
              className='flex text-base bg-indigo-700 text-white rounded-4xl px-5 py-2'
            >
              จัดการบูธ
            </Link>
          )}
          {event && (
            <Link
              to={`/organizer/event/details/vendors/${event.id}`}
              className='flex text-base bg-indigo-700 text-white rounded-4xl px-5 py-2'
            >
              ร้านที่สมัคร
            </Link>
          )}
          {event && (
            <Link
              to={`/organizer/event/details/tickets/${event.id}`}
              className='flex text-base bg-indigo-700 text-white rounded-4xl px-5 py-2'
            >
              บัตรเข้าชม
            </Link>
          )}
          {event && (
            <Link
              to={`/organizer/event/details/payments/${event.id}`}
              className='flex text-base bg-indigo-700 text-white rounded-4xl px-5 py-2'
            >
              การชำระเงิน
            </Link>
          )}
          {event && (
            <Link
              to={`/organizer/event/details/map/${event.id}`}
              className='flex text-base bg-indigo-700 text-white rounded-4xl px-5 py-2'
            >
              แผนผัง
            </Link>
          )}
          {event && (
            <Link
              to={`/organizer/event/details/analytics/${event.id}`}
              className='flex text-base bg-indigo-700 text-white rounded-4xl px-5 py-2'
            >
              Analytics
            </Link>
          )}
        </div>
      </section>

      {event && (
        <section className="mx-auto max-w-6xl px-6 pb-10 pt-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">ร้านที่สมัคร</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {applications.length}
              </p>
              <p className="mt-1 text-sm text-slate-500">ใบสมัครทั้งหมด</p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">รอตรวจสอบ</p>
              <p className="mt-2 text-3xl font-bold text-amber-600">
                {pendingApplications.length}
              </p>
              <p className="mt-1 text-sm text-slate-500">ใบสมัครที่ต้องพิจารณา</p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">บูธที่ยืนยันแล้ว</p>
              <p className="mt-2 text-3xl font-bold text-emerald-600">
                {confirmedApplications.length}
                <span className="text-base font-medium text-slate-500">
                  {" "}
                  / {event.maxVendors ?? "-"}
                </span>
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {remainingBooths === null
                  ? "ยังไม่มีข้อมูลจำนวนบูธ"
                  : `เหลือ ${remainingBooths} บูธ`}
              </p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">รอชำระเงิน</p>
              <p className="mt-2 text-3xl font-bold text-rose-600">
                {unpaidApplications.length}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                ร้านที่ยืนยันแล้วแต่ยังไม่ชำระ
              </p>
            </article>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">
                ข้อมูลงาน
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {event.shortDescription}
              </p>
              <dl className="mt-5 space-y-3 text-sm">
                <div>
                  <dt className="font-medium text-slate-500">สถานที่</dt>
                  <dd className="mt-1 text-slate-900">{event.venueName}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">วันที่จัดงาน</dt>
                  <dd className="mt-1 text-slate-900">
                    {formatDate(event.startAt)} – {formatDate(event.endAt)}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">สถานะ</dt>
                  <dd className="mt-1 text-slate-900">
                    {event.status.replaceAll("_", " ")}
                  </dd>
                </div>
              </dl>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-slate-900">
                  ร้านที่สมัครล่าสุด
                </h2>
                <span className="text-sm text-slate-500">
                  {applications.length} ร้าน
                </span>
              </div>
              {latestApplications.length > 0 ? (
                <ul className="mt-4 divide-y divide-slate-100">
                  {latestApplications.map((application) => (
                    <li
                      key={application.id}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {application.vendorProfile.shopName}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          สมัครเมื่อ {formatDate(application.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                          application.status === "CONFIRMED"
                            ? "bg-emerald-100 text-emerald-700"
                            : application.status === "PENDING"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {getApplicationStatusLabel(application.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                  ยังไม่มีร้านสมัครเข้าร่วมอีเวนต์นี้
                </p>
              )}
            </article>
          </div>
        </section>
      )}
      </OgSidebarLayout>
    </>
  );
}
