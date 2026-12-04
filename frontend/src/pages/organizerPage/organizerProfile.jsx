import { useParams } from "react-router-dom";
import OgSidebarLayout from "../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../components/OrganizerNavbar.jsx";

import { mockOrganizerProfiles } from "../../../../backend/src/mocks/vendorMock.js";

export default function OrganizerProfile() {
  const { id } = useParams();
  const organizer = mockOrganizerProfiles.find(
    (profile) => profile.id === id,
  );

  return (
    <>
      <OrganizerNavbar organizerProfileId={organizer?.id} />
      <OgSidebarLayout organizerProfileId={organizer?.id}>
        <main className="mx-auto max-w-6xl px-6 py-8">
          {organizer ? (
            <>
              <header className="mb-7">
                <h1 className="text-4xl font-bold text-gray-900">
                  My Profile
                </h1>
                <p className="text-sm text-gray-600">โปรไฟล์ขององค์กร</p>
              </header>

              <section
                aria-label="ข้อมูลโปรไฟล์องค์กร"
                className="max-w-4xl rounded-2xl bg-white p-8 shadow-lg"
              >
                <div className="eh-organizer-profile-summary flex items-center gap-5">
                  <img
                    src={organizer.logoUrl}
                    alt={`โลโก้ ${organizer.organizationName}`}
                    className="h-2sm w-2sm rounded-full border border-gray-200 object-cover mr-3"
                  />
                  <div className="px-7">
                    <h2 className="text-2xl font-bold text-gray-900">
                      {organizer.organizationName}
                    </h2>
                    <p className="mt-1 text-gray-600">
                      {organizer.organizationDescription}
                    </p>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm font-medium text-gray-500">
                      ผู้ติดต่อ
                    </dt>
                    <dd className="mt-1 text-gray-900">
                      {organizer.contactName || "ยังไม่ได้ระบุ"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">
                      อีเมล
                    </dt>
                    <dd className="mt-1 text-gray-900">
                      {organizer.contactEmail || "ยังไม่ได้ระบุ"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">
                      เบอร์โทรศัพท์
                    </dt>
                    <dd className="mt-1 text-gray-900">
                      {organizer.contactPhone || "ยังไม่ได้ระบุ"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-gray-500">
                      เว็บไซต์
                    </dt>
                    <dd className="mt-1">
                      {organizer.websiteUrl ? (
                        <a
                          href={organizer.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-800 hover:underline"
                        >
                          {organizer.websiteUrl}
                        </a>
                      ) : (
                        <span className="text-gray-900">ยังไม่ได้ระบุ</span>
                      )}
                    </dd>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <p role="alert" className="text-red-700">
              ไม่พบข้อมูลองค์กร
            </p>
          )}
        </main>
      </OgSidebarLayout>
    </>
  );
}
