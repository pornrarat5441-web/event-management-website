import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getPublicEvents } from '../../api/eventsApi.js';
import { useAuth } from '../../api/AuthProvider.jsx';

const eventDateFormatter = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Bangkok',
});

function formatEventDateRange(startAt, endAt) {
  if (!startAt) return 'ไม่ระบุวันที่จัดงาน';
  const startDate = new Date(startAt);
  if (Number.isNaN(startDate.getTime())) return 'ไม่ระบุวันที่จัดงาน';

  const formattedStart = eventDateFormatter.format(startDate);
  if (!endAt) return formattedStart;

  const endDate = new Date(endAt);
  if (Number.isNaN(endDate.getTime())) return formattedStart;

  return `${formattedStart} - ${eventDateFormatter.format(endDate)}`;
}

export default function VendorSearch() {
  const { authenticatedFetch } = useAuth();

  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // กรองเฉพาะอีเวนต์ที่ชื่อ (title) หรือสถานที่ (venueName) ตรงกับคำที่พิมพ์
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredEvents = events.filter((event) => {
    const titleMatch = (event.title || '').toLowerCase().includes(normalizedQuery);
    const venueMatch = (event.venueName || '').toLowerCase().includes(normalizedQuery);
    return titleMatch || venueMatch;
  });

  useEffect(() => {
    const controller = new AbortController();

    async function loadData() {
      setIsLoading(true);
      setError(null);

      try {
        const result = await getPublicEvents({
          page: 1,
          pageSize: 100,
          bookableForMe: true,
          authenticatedFetch,
          signal: controller.signal,
        });

        if (!Array.isArray(result?.data)) {
          throw new Error('รูปแบบข้อมูลอีเวนต์ไม่ถูกต้อง');
        }

        setEvents(result.data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'โหลดอีเวนต์ไม่สำเร็จ');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadData();
    return () => controller.abort();
  }, [authenticatedFetch]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <p className="text-base font-medium text-gray-600">กำลังโหลดข้อมูลอีเวนต์...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 px-6 py-4 text-red-600">
          เกิดข้อผิดพลาด: {error}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Hero Section */}
      <section className="eh-hero" aria-labelledby="home-title">
        <h1 id="home-title">ค้นหาอีเวนต์ที่คุณสนใจ</h1>
      </section>

      {/* Liquid Glass Search Bar Section */}
      <section className="relative flex w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#3C5DA0] via-[#6B7BB8] to-[#A99DD0] p-7">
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
              aria-hidden="true"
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
              placeholder="พิมพ์ชื่ออีเวนต์หรือสถานที่ที่ต้องการค้นหา..."
              aria-label="ค้นหาอีเวนต์"
              className="w-full bg-transparent px-3.5 py-2.5 text-base text-white placeholder:text-white/75 focus:outline-none"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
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
                สมัครเข้าร่วมอีเวนต์ที่คุณต้องการได้ที่นี่!
              </p>
            </div>
            {normalizedQuery !== '' && (
              <p className="text-sm text-gray-500">
                ผลการค้นหา "{searchQuery.trim()}" พบ{' '}
                <span className="font-semibold text-[#3C5DA0]">
                  {filteredEvents.length}
                </span>{' '}
                งาน
              </p>
            )}
          </div>

          {events.length === 0 ? (
            <p role="status" className="py-12 text-center text-gray-500">
              ยังไม่มีงานอีเวนต์ที่เปิดรับสมัครในขณะนี้
            </p>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 py-16 text-center">
              <p className="text-lg font-medium text-gray-600">
                ไม่พบงานอีเวนต์ที่ตรงกับ "{searchQuery.trim()}"
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 rounded-lg bg-[#3C5DA0] px-4 py-2 text-sm font-medium text-white hover:bg-[#2F4A80]"
              >
                แสดงอีเวนต์ทั้งหมด
              </button>
            </div>
          ) : (
            <div className="grid auto-rows-fr grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredEvents.map((event) => {
                const availableBooths = Number(event.availableBoothCount ?? 0);

                return (
                  <article
                    key={event.id}
                    className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="relative bg-gray-100">
                      {event.coverImageUrl ? (
                        <img
                          className="block aspect-video w-full object-cover"
                          src={event.coverImageUrl}
                          alt={event.title || 'ภาพปกอีเวนต์'}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="flex aspect-video w-full items-center justify-center text-sm text-gray-400">
                          ไม่มีรูปภาพปก
                        </div>
                      )}
                      {event.category && (
                        <span className="absolute bottom-3 right-3 rounded-full bg-gray-200/90 px-3 py-1 text-sm font-semibold text-gray-700">
                          {event.category}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 px-6 py-4">
                      <h2 className="mb-2 min-h-14 line-clamp-2 text-xl font-bold text-gray-900">
                        {event.title}
                      </h2>
                      <p className="text-base text-gray-700">
                        {formatEventDateRange(event.startAt, event.endAt)}
                      </p>
                      <p className="min-h-12 line-clamp-2 text-base text-gray-700">
                        {event.venueName || 'ไม่ระบุสถานที่'}
                      </p>
                    </div>

                    <hr className="border-t border-gray-300" />

                    <div className="px-6 py-4 space-y-3">
                      <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-4">
                        <span className="text-base text-gray-700">
                          บูธที่เปิดรับสมัคร
                        </span>
                        <span
                          className={`text-lg font-bold ${
                            availableBooths > 0 ? 'text-[#3C5DA0]' : 'text-red-500'
                          }`}
                        >
                          {availableBooths > 0 ? `${availableBooths} บูธ` : 'เต็มแล้ว'}
                        </span>
                      </div>

                      <Link
                        to={`/vendor/events/${encodeURIComponent(event.slug)}`}
                        className="block w-full rounded-xl bg-[#3C5DA0] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#2F4A80]"
                      >
                        ดูรายละเอียดและเลือกจองบูธ
                      </Link>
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