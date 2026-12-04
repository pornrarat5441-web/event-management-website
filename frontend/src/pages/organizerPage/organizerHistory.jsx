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
            .filter((event) => event.status === 'COMPLETED' &&
            event.endAt &&
            new Date(event.endAt).toDateString() !== new Date().toDateString())
            .map((event) => (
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
    </>
  );
}