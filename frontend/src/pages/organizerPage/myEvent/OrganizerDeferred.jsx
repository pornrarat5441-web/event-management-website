import { Link } from "react-router-dom";
import { EventWorkspace } from "../OrganizerWorkspace.jsx";

export default function OrganizerDeferred({ title, financeLinks = false }) {
  return (
    <EventWorkspace title={title}>
      {event => (
        <section className="rounded-xl border bg-white p-5">
          <p role="status">ข้อมูลส่วนนี้จะพร้อมใช้งานเมื่อเชื่อมระบบในขั้นตอนถัดไป</p>
          {financeLinks && (
            <nav aria-label="ข้อมูลการเงิน" className="mt-4 flex flex-wrap gap-4">
              {[["payments", "รายการชำระเงิน"], ["refunds", "รายการคืนเงิน"], ["payouts", "เงินโอนให้ผู้จัดงาน"]].map(([path, label]) => (
                <Link key={path} className="text-indigo-800 underline" to={`/organizer/event/details/payments/${path}/${event.id}`}>{label}</Link>
              ))}
            </nav>
          )}
        </section>
      )}
    </EventWorkspace>
  );
}
