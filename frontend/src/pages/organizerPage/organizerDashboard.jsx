import { Link, useParams } from "react-router-dom";
import OgSidebarLayout from "../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../components/OrganizerNavbar.jsx";

import {
  mockEvents,
  mockOrganizerProfiles,
} from "../../../../backend/src/mocks/vendorMock.js";

const eventStatus = {
  DRAFT: {
    label: "ฉบับร่าง",
    className: "bg-slate-100 text-slate-700",
  },
  PUBLISHED: {
    label: "เผยแพร่แล้ว",
    className: "bg-blue-100 text-blue-800",
  },
  VENDOR_OPEN: {
    label: "เปิดรับร้านค้า",
    className: "bg-emerald-100 text-emerald-800",
  },
  COMPLETED: {
    label: "เสร็จสิ้น",
    className: "bg-violet-100 text-violet-800",
  },
};

const formatDate = (value) =>
  new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));

export default function OrganizerDashboard() {
  const { id } = useParams();
  const organizer = mockOrganizerProfiles.find(
    (profile) => profile.id === id,
  );

  if (!organizer) {
    return (
      <>
        <OrganizerNavbar />
        <OgSidebarLayout>
          <main className="mx-auto max-w-6xl px-6 py-8">
            <p role="alert" className="text-red-700">
              ไม่พบข้อมูลผู้จัดงาน
            </p>
          </main>
        </OgSidebarLayout>
      </>
    );
  }

  const events = mockEvents
    .filter((event) => event.organizerProfileId === organizer.id)
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const now = Date.now();
  const upcomingEvents = events.filter((event) => {
    const startAt = Date.parse(event.startAt);
    return (
      Number.isFinite(startAt) &&
      startAt > now &&
      event.status !== "DRAFT" &&
      event.status !== "COMPLETED"
    );
  });
  const completedEvents = events.filter(
    (event) => event.status === "COMPLETED",
  );
  const draftEvents = events.filter((event) => event.status === "DRAFT");
  const nextEvent = upcomingEvents[0];

  const summaryCards = [
    {
      label: "อีเวนต์ทั้งหมด",
      value: events.length,
      detail: "ทุกสถานะ",
      valueClass: "text-blue-800",
    },
    {
      label: "กำลังจะมาถึง",
      value: upcomingEvents.length,
      detail: "เริ่มในอนาคต",
      valueClass: "text-emerald-700",
    },
    {
      label: "เสร็จสิ้นแล้ว",
      value: completedEvents.length,
      detail: "อิงตามสถานะอีเวนต์",
      valueClass: "text-violet-700",
    },
    {
      label: "ฉบับร่าง",
      value: draftEvents.length,
      detail: "ยังไม่เผยแพร่",
      valueClass: "text-slate-700",
    },
  ];

  return (
    <>
      <OrganizerNavbar organizerProfileId={organizer.id} />
      <OgSidebarLayout organizerProfileId={organizer.id}>
        <main className="mx-auto max-w-6xl px-6 py-8">
          <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-blue-800">
                Organizer Dashboard
              </p>
              <h1 className="mt-1 text-4xl font-bold text-gray-900">
                Dashboard รวม
              </h1>
              <p className="mt-1 text-gray-600">
                ภาพรวมอีเวนต์ของ {organizer.organizationName}
              </p>
            </div>
            <Link
              to={`/organizer/events/${organizer.id}`}
              className="rounded-full bg-blue-800 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-900"
            >
              จัดการอีเวนต์ทั้งหมด
            </Link>
          </header>

          <section
            aria-label="ภาพรวมอีเวนต์"
            className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {summaryCards.map((card) => (
              <article
                key={card.label}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <p className="text-sm text-slate-500">{card.label}</p>
                <p className={`mt-2 text-3xl font-bold ${card.valueClass}`}>
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.detail}</p>
              </article>
            ))}
          </section>

          {nextEvent && (
            <section
              aria-label="อีเวนต์ถัดไป"
              className="mb-8 rounded-2xl border border-blue-100 bg-blue-50 p-6"
            >
              <div className="mb-4">
                <p className="text-sm font-semibold text-blue-800">
                  อีเวนต์ถัดไป
                </p>
                <h2 className="mt-1 text-xl font-bold text-gray-900">
                  {nextEvent.title}
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  {formatDate(nextEvent.startAt)} – {formatDate(nextEvent.endAt)}
                  {" · "}
                  {nextEvent.venueName}
                </p>
              </div>
              <Link
                to={`/organizer/event/details/${nextEvent.id}`}
                className="text-sm font-semibold text-blue-800 hover:underline"
              >
                เปิดหน้าจัดการอีเวนต์
              </Link>
            </section>
          )}

          <section aria-label="อีเวนต์ทั้งหมด">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">
                  อีเวนต์ทั้งหมด
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  ดูกำหนดการและไปยังหน้าจัดการของแต่ละงาน
                </p>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-gray-600">ยังไม่มีอีเวนต์</p>
                <Link
                  to={`/organizer/events/${organizer.id}`}
                  className="mt-3 inline-block text-sm font-semibold text-blue-800 hover:underline"
                >
                  ไปยังหน้าจัดการอีเวนต์
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {events.map((event) => {
                  const status = eventStatus[event.status] ?? {
                    label: event.status || "ไม่ระบุสถานะ",
                    className: "bg-slate-100 text-slate-700",
                  };

                  return (
                    <article
                      key={event.id}
                      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                    >
                      <img
                        src={event.coverImageUrl}
                        alt=""
                        className="h-24 w-full rounded-lg object-cover sm:w-36"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {event.title}
                          </h3>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-gray-600">
                          {formatDate(event.startAt)} – {formatDate(event.endAt)}
                        </p>
                        <p className="mt-1 truncate text-sm text-gray-500">
                          {event.venueName}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-3">
                        <Link
                          to={`/organizer/event/details/${event.id}`}
                          className="text-sm font-semibold text-blue-800 hover:underline"
                        >
                          จัดการ
                        </Link>
                        <Link
                          to={`/organizer/event/details/analytics/${event.id}`}
                          className="text-sm font-semibold text-slate-600 hover:underline"
                        >
                          Analytics
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </OgSidebarLayout>
    </>
  );
}