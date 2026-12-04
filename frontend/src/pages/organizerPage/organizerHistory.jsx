import { Link, useParams } from "react-router-dom";
import OgSidebarLayout from "../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../components/OrganizerNavbar.jsx";

import {
  mockEvents,
  mockOrganizerProfiles,
} from "../../../../backend/src/mocks/vendorMock.js";

export default function OrganizerHistory() {
  const { id } = useParams();
  const organizer = mockOrganizerProfiles.find(
    (profile) => profile.id === id,
  );

  const formatDate = (date) =>
    new Intl.DateTimeFormat("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Bangkok",
    }).format(new Date(date));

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
  const now = Date.now();

  return (
    <>
      <OrganizerNavbar organizerProfileId={organizer.id} />
      <OgSidebarLayout organizerProfileId={organizer.id}>
      <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold text-gray-900">History</h1>
          <p className="text-sm text-gray-600">ประวัติการจัดงานของคุณ</p>
        </div>
      </div>

      {events.length === 0 ? (
        <p role="status" className="text-gray-600">
          ที่ผ่านมาคุณยังไม่เคยจัดงานใด ๆ
        </p>
      ) : (
        <div className="grid auto-rows-fr grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events
            .filter((event) => {
              const endAt = Date.parse(event.endAt);
              return (
                event.status === "COMPLETED" &&
                Number.isFinite(endAt) &&
                endAt < now
              );
            })
            .map((event) => (
              <div key={event.id}>
                <p className="mb-3 text-xl font-bold text-gray-600 flex">
                  {formatDate(event.startAt)} - {formatDate(event.endAt)}
                </p>
                <Link
                  to={`/organizer/event/details/${event.id}`}
                  className="block h-full"
                >
                  <article
                    className="flex flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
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
                      <p className="mb-7 text-base text-gray-700">
                        {event.shortDescription}
                      </p>
                      <hr className="mb-7 border-t border-gray-300" />
                      <div
                        aria-hidden="true"
                        className="mx-auto flex w-fit items-center justify-center rounded-4xl bg-violet-800 p-2 text-white my-3"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"
                          />
                          <circle cx="12" cy="10" r="2.5" />
                        </svg>
                      </div>
                      <div className="text-base text-gray-700 text-center">
                        {event.venueName}
                      </div>
                    </div>
                  </article>
                </Link>
              </div>
          ))}
        </div>
      )}
      </main>
      </OgSidebarLayout>
    </>
  );
}