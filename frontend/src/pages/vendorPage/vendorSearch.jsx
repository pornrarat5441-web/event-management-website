import { useState } from "react";
import {
  mockEvents,
  mockVendorApplications,
} from "../../../../backend/src/mocks/vendorMock.js";
import { CapacityBar } from "../../components/capacityBar.jsx";

const eventDateFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});

export default function VendorSearch() {
  const [searchQuery, setSearchQuery] = useState("");

  // กรองเฉพาะอีเวนต์ที่ชื่อ (title) ตรงกับคำที่พิมพ์
  const filteredEvents = mockEvents.filter((event) =>
    event.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Hero & Liquid Glass Search Bar Section */}
      {/* Hero & Liquid Glass Search Bar Section */}
      <section
          className="eh-hero"
          aria-labelledby="home-title"
      >
          <h1 id="home-title">
              ค้นหาอีเวนต์ที่คุณสนใจ
          </h1>

      </section>
      <section className="relative flex p-7 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#3C5DA0] via-[#6B7BB8] to-[#A99DD0]">
        {/* แสงฟุ้ง (Ambient Glow) ด้านหลังเพื่อให้เอฟเฟกต์ Liquid Glass ดูมีมิติ */}
        <div className="pointer-events-none absolute -top-16 left-1/4 h-56 w-56 rounded-full bg-white/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 right-1/4 h-56 w-56 rounded-full bg-[#3C5DA0]/40 blur-3xl" />

        {/* กรอบ Liquid Glass ความกว้างเท่ากับ Grid ด้านล่าง (max-w-6xl px-6) */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-6">
          <div className="relative flex items-center rounded-2xl border border-white/40 bg-white/20 p-1.5 shadow-[0_8px_32px_0_rgba(31,38,135,0.25)] backdrop-blur-xl transition-all duration-300 focus-within:border-white/70 focus-within:bg-white/30 focus-within:shadow-[0_8px_32px_0_rgba(255,255,255,0.25)]">
            {/* ไอคอนแว่นขยาย */}
            <svg
              className="ml-3.5 h-5 w-5 shrink-0 text-white/90"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 104.5 4.5a7.5 7.5 0 0012.15 12.15z"
              />
            </svg>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="พิมพ์ชื่ออีเวนต์ที่ต้องการค้นหา..."
              className="w-full bg-transparent px-3.5 py-2.5 text-base text-white placeholder:text-white/75 focus:outline-none"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mr-1 shrink-0 rounded-xl border border-white/30 bg-white/25 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/40"
              >
                ล้างค่า
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Event List Section */}
      <section className="w-full bg-white">
        <div className="mx-auto max-w-6xl p-6">
          <div className="flex flex-wrap items-end justify-between gap-2 py-7">
            <div>
              <p className="text-4xl font-bold text-gray-900">Upcoming Events</p>
              <p className="text-sm text-gray-600">
                สมัครเข้าร่วมอิเวนต์ที่คุณต้องการได้ที่นี่!
              </p>
            </div>
            {searchQuery.trim() !== "" && (
              <p className="text-sm text-gray-500">
                ผลการค้นหา "{searchQuery.trim()}" พบ{" "}
                <span className="font-semibold text-[#3C5DA0]">
                  {filteredEvents.length}
                </span>{" "}
                งาน
              </p>
            )}
          </div>

          {mockEvents.length === 0 ? (
            <p role="status">ยังไม่มีงานอีเวนต์</p>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 py-16 text-center">
              <p className="text-lg font-medium text-gray-600">
                ไม่พบงานอีเวนต์ที่ชื่อตรงกับ "{searchQuery}"
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-3 rounded-lg bg-[#3C5DA0] px-4 py-2 text-sm font-medium text-white hover:bg-[#2F4A80]"
              >
                แสดงอีเวนต์ทั้งหมด
              </button>
            </div>
          ) : (
            <div className="grid auto-rows-fr grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredEvents.map((event) => {
                const applicationCount = mockVendorApplications.filter(
                  (application) => application.eventId === event.id
                ).length;

                return (
                  <article
                    key={event.id}
                    className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="relative">
                      <img
                        className="block aspect-video w-full object-cover"
                        src={event.coverImageUrl}
                        alt={event.title}
                      />
                      <span className="absolute bottom-3 right-3 rounded-full bg-gray-200/90 px-3 py-1 text-sm font-semibold text-gray-700">
                        Drinks
                      </span>
                    </div>
                    <div className="flex-1 px-6 py-4">
                      <h2 className="mb-2 min-h-14 line-clamp-2 text-xl font-bold text-gray-900">
                        {event.title}
                      </h2>
                      <p className="text-base text-gray-700">
                        {eventDateFormatter.format(new Date(event.startAt))} -{" "}
                        {eventDateFormatter.format(new Date(event.endAt))}
                      </p>
                      <p className="min-h-12 line-clamp-2 text-base text-gray-700">
                        {event.venueName}
                      </p>
                    </div>
                    <hr className="border-t border-gray-300" />
                    <div className="px-6 py-4">
                      <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                        <p className="mb-1 text-base text-gray-700">
                          โควตาร้านค้า
                        </p>
                        <CapacityBar
                          max={event.maxVendors}
                          current={applicationCount}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}