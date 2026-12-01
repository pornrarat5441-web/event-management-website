import { useRef } from "react";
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
  const sliderRef = useRef(null);

  function scrollEvents(direction) {
    const slider = sliderRef.current;

    if (slider) {
      slider.scrollBy({
        left: direction * slider.clientWidth,
        behavior: "smooth",
      });
    }
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <section className="w-full bg-white">
        <div className="mx-auto max-w-6xl p-6">
          <div className="block">
            <p className="text-4xl font-bold">Upcoming Events</p>
            <p className="text-sm">สมัครเข้าร่วมอิเวนต์ที่คุณต้องการได้ที่นี่!</p>
          </div>

          {mockEvents.length === 0 ? (
            <p role="status">ยังไม่มีงานอีเวนต์</p>
          ) : (
            <>
              {mockEvents.length > 3 && (
                <div className="mb-4 flex justify-end gap-2">
                  <button className="rounded-full border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100">
                    All
                  </button>
                </div>
              )}
              <div
                ref={sliderRef}
                className="flex snap-x snap-mandatory items-stretch gap-6 overflow-x-auto scroll-smooth pb-2"
              >
                {mockEvents.map((event) => {
                  const applicationCount = mockVendorApplications.filter(
                    (application) => application.eventId === event.id,
                  ).length;

                  return (
                    <article
                      key={event.id}
                      className="flex h-full w-full shrink-0 snap-start flex-col overflow-hidden rounded-xl shadow-lg sm:basis-[calc(50%_-_0.75rem)] lg:basis-[calc(33.333333%_-_1rem)]"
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
                        <h2 className="mb-2 min-h-14 line-clamp-2 text-xl font-bold">
                          {event.title}
                        </h2>
                        <p className="text-base text-gray-700">
                          {eventDateFormatter.format(new Date(event.startAt))} -
                          {eventDateFormatter.format(new Date(event.endAt))}
                        </p>
                        <p className="min-h-12 line-clamp-2 text-base text-gray-700">
                          {event.venueName}
                        </p>
                      </div>
                      <hr className="border-t border-gray-300" />
                      <div className="px-6 py-4">
                        <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                          <p className="text-base text-gray-700">โควตาร้านค้า</p>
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
            </>
          )}
        </div>
      </section>
    </div>
  );
}