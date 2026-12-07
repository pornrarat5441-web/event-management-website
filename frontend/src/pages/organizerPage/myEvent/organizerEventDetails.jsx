import { categoryLabel } from '../../../components/categoryLabel.js';
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../../api/AuthProvider.jsx";
import { organizerEventPath, organizerRequest } from "../../../api/organizerApi.js";
import { EventImage, EventWorkspace, displayDate } from "../OrganizerWorkspace.jsx";

function PublishEvent({ event, refresh }) {
  const { user, authenticatedFetch } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const requestKey = useRef(null);
  const busy = useRef(false);

  async function publish() {
    if (busy.current || !window.confirm(
      "เมื่อเผยแพร่แล้ว ผู้เข้าชมทั่วไปจะเห็นรายละเอียดอีเวนต์ ร้านค้ายังจองบูธได้เมื่อช่วงจองเปิดและผ่านเงื่อนไข",
    )) return;

    busy.current = true;
    setSaving(true);
    setError("");
    const storageKey = `eventhub:publish:${user.id}:${event.id}`;
    if (!requestKey.current) {
      try {
        requestKey.current = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
        sessionStorage.setItem(storageKey, requestKey.current);
      } catch {
        requestKey.current ??= crypto.randomUUID();
      }
    }

    try {
      await organizerRequest(authenticatedFetch, organizerEventPath(event.id, "publish"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": requestKey.current },
        body: "{}",
      });
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // การบันทึกบนเซิร์ฟเวอร์สำเร็จแล้ว
      }
      refresh();
    } catch (cause) {
      setError(cause.code === "EVENT_NOT_READY"
        ? "ข้อมูลอีเวนต์ เวลา หรือการตั้งค่าบูธและบัตรยังไม่พร้อม กรุณาติดต่อทีม EventHub"
        : cause.code === "REQUEST_IN_PROGRESS"
          ? "กำลังประมวลผลคำขอก่อนหน้า กรุณาลองอีกครั้ง"
          : "ยังยืนยันผลการเผยแพร่ไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  if (!["DRAFT", "VENDOR_OPEN"].includes(event.status)) return null;
  return (
    <div className="space-y-2">
      <button type="button" className="eh-primary" disabled={saving} aria-busy={saving} onClick={publish}>
        {saving ? "กำลังเผยแพร่…" : "เผยแพร่อีเวนต์"}
      </button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  );
}

export default function OrganizerEventDetails() {
  return (
    <EventWorkspace title="ภาพรวมอีเวนต์">
      {(event, refresh) => (
        <>
          <EventImage src={event.coverImageUrl} alt={event.title} className="aspect-video max-h-88 w-full rounded-2xl object-cover" />
          <section className="space-y-5 rounded-2xl bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap justify-between gap-4">
              <div className="min-w-0">
                <h2 className="break-words text-2xl font-bold">{event.title}</h2>
                {event.categories.length > 0 && <p>{event.categories.map(category => categoryLabel(category.name)).join(", ")}</p>}
                {event.publishedAt && <p>เผยแพร่เมื่อ {displayDate(event.publishedAt)}</p>}
              </div>
              <PublishEvent key={event.id} event={event} refresh={refresh} />
            </div>
            {event.status === "PUBLISHED" && (
              <Link to={`/events/${encodeURIComponent(event.slug)}`} className="text-indigo-800 underline">ดูหน้าสาธารณะ</Link>
            )}
            {(event.description || event.shortDescription) && (
              <p className="whitespace-pre-wrap break-words">{event.description || event.shortDescription}</p>
            )}
            <dl className="grid gap-4 sm:grid-cols-2">
              {[
                ["สถานที่", [event.venueName, event.addressLine, event.district, event.province, event.postalCode].filter(Boolean).join(" ")],
                ["จำนวนผู้เข้าร่วมสูงสุด", event.maxAttendees ?? "ไม่ได้กำหนด"],
                ["วันที่จัดงาน", `${displayDate(event.startAt)} – ${displayDate(event.endAt)}`],
                ["ช่วงจองบูธ", `${displayDate(event.boothBookingStartAt)} – ${displayDate(event.boothBookingEndAt)}`],
                ["ช่วงขายบัตร", `${displayDate(event.ticketSaleStartAt)} – ${displayDate(event.ticketSaleEndAt)}`],
              ].map(([label, value]) => (
                <div key={label}><dt className="font-semibold text-slate-600">{label}</dt><dd>{value || "ยังไม่ได้ระบุ"}</dd></div>
              ))}
            </dl>
            {event.floorPlanImageUrl && <Link className="inline-block text-indigo-800 underline" to={`/organizer/event/details/map/${event.id}`}>ดูแผนผังอีเวนต์</Link>}
          </section>
          {event.images.length > 0 && (
            <section className="grid gap-4 sm:grid-cols-2">
              {event.images.map(image => (
                <EventImage key={image.id} src={image.imageUrl} alt={image.altText || ""} className="aspect-video w-full rounded-xl object-cover" />
              ))}
            </section>
          )}
        </>
      )}
    </EventWorkspace>
  );
}
