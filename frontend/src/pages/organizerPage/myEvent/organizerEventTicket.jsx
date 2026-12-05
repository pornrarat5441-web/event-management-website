import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import {
  mockEvents,
  mockTicketTypes,
} from "../../../../../backend/src/mocks/vendorMock.js";
import TicketBadge from "../../../components/badges/ticketStatusBadge.jsx";


export default function OrganizerEventTicket() {
  const { id } = useParams();
  const event = mockEvents.find((item) => item.id === id);

  const tickets = event
    ? mockTicketTypes.filter((ticket) => ticket.eventId === event.id)
    : [];

  return (
    <>
      <OrganizerNavbar organizerProfileId={event?.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event?.organizerProfileId}>
      <main className="mx-auto max-w-6xl px-6 py-8">
        {event && (
          <Link
            to={`/organizer/event/details/${event.id}`}
            className="text-sm font-medium text-blue-800 hover:underline"
          >
            กลับไปหน้าภาพรวม
          </Link>
        )}

        <div className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-gray-900">Ticket types</h1>
            <p className="text-sm text-gray-600">แสดงตัวอย่างประเภทตั๋ว การสร้าง แก้ไข ลบ และเปลี่ยนสถานะการขายยังไม่เปิดใช้งาน</p>
          </div>
        </div>

        <div className="grid auto-rows-fr grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-2">
          {tickets.map((ticket) => (
            <article
              key={ticket.id}
              className="flex h-full flex-col rounded-xl border border-gray-100 bg-white p-6 shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-2xl font-semibold text-gray-900">
                    {ticket.name}
                  </h2>
                  <TicketBadge status={ticket.status} />
                </div>
                <p className="mt-1 max-w-3xs text-sm text-gray-600">
                  {ticket.description}
                </p>
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-6">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm text-gray-500">ราคา</span>
                  <span className="text-2xl font-bold text-gray-900">
                    {ticket.price === 0
                      ? "ฟรี"
                      : `฿${ticket.price.toLocaleString("th-TH")}`}
                  </span>
                  {ticket.price > 0 && (
                    <span className="text-sm text-gray-500">/ ใบ</span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>

      </main>
      </OgSidebarLayout>
    </>
  )
}