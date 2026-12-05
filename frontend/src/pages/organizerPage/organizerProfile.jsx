import { useParams } from "react-router-dom";
import { useOrganizerResource } from "../../api/useOrganizerResource.js";
import { EventImage, OrganizerFrame, LoadState } from "./OrganizerWorkspace.jsx";

export default function OrganizerProfile() {
  const { id } = useParams();
  const profile = useOrganizerResource("/api/me/organizer-profile");

  return (
    <OrganizerFrame profileId={profile.result?.data.id}>
      <h1 className="text-3xl font-bold text-slate-900">โปรไฟล์ผู้จัดงาน</h1>
      <LoadState resource={profile} notFound="ไม่พบข้อมูลผู้จัดงาน">
        {({ data }) => data.id !== id ? <p role="alert">ไม่พบข้อมูลผู้จัดงาน</p> : (
          <section aria-label="ข้อมูลโปรไฟล์องค์กร" className="max-w-4xl rounded-2xl bg-white p-6 shadow">
            <div className="mb-5 flex flex-wrap items-center gap-5">
              <EventImage src={data.logoUrl} alt="" className="h-24 w-24 rounded-full object-cover text-xs" />
              <div>
                <h2 className="break-words text-2xl font-bold">{data.organizationName}</h2>
                <p>{data.organizationDescription}</p>
              </div>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              {[
                ["ผู้ติดต่อ", data.contactName], ["อีเมล", data.contactEmail],
                ["โทรศัพท์", data.contactPhone], ["เว็บไซต์", data.websiteUrl],
              ].map(([label, value]) => (
                <div key={label}><dt className="text-slate-600">{label}</dt><dd className="break-words">{value || "ยังไม่ได้ระบุ"}</dd></div>
              ))}
            </dl>
          </section>
        )}
      </LoadState>
    </OrganizerFrame>
  );
}
