import { Link, useParams } from "react-router-dom";
import OgSidebarLayout from "../../components/ogSidebarLayout.jsx";

import {
  mockEvents,
  mockOrganizerProfiles,
} from "../../../../backend/src/mocks/vendorMock.js";

export default function OrganizerMyEvents() {
  const { id } = useParams();
  const organizer = mockOrganizerProfiles.find(
    (profile) => profile.id === id,
  );

  if (!organizer) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8">
        <p role="alert" className="text-red-700">
          ไม่พบข้อมูลผู้จัดงาน
        </p>
      </main>
    );
  }

  const events = mockEvents.filter(
    (event) => event.organizerProfileId === organizer.id,
  );

  return (
    <OgSidebarLayout>
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold text-gray-900">My Events</h1>
          <p className="text-sm text-gray-600">จัดการงานทั้งหมดของคุณ</p>
        </div>
        <button
          type="button"
          className="flex items-center gap-2 rounded-full border bg-blue-800 px-5 py-2 text-sm font-medium text-white transition hover:bg-blue-900 active:scale-[0.99]"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 5v14m-7-7h14"
            />
          </svg>
          สร้างอีเวนต์ใหม่
        </button>
      </div>

      {events.length === 0 ? (
        <p role="status" className="text-gray-600">
          ยังไม่มีอีเวนต์
        </p>
      ) : (
        <div className="grid auto-rows-fr grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <Link
              key={event.id}
              to={`/organizer/event/details/${event.id}`}
              className="block h-full"
            >
              <article
                className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
              >
                <div className="mx-auto w-full max-w-72 px-6 py-7">
                  <div className="mb-4 aspect-square w-full overflow-hidden rounded-lg bg-gray-300">
                    <img
                      src={event.coverImageUrl}
                      alt={event.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <h2 className="mb-2 text-center text-xl font-bold text-gray-900">
                    {event.title}
                  </h2>
                  <p className="text-base text-gray-700">
                    {event.shortDescription}
                  </p>
                </div>
              </article>
            </Link>
          ))}
        </div>
      )}
    </main>
    </OgSidebarLayout>
  );
}
