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
            <p className="text-sm text-gray-600">ประเภทตั๋วของอีเวนท์นี้</p>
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
            สร้างตั๋วประเภทใหม่
          </button>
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

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditProduct(product)}
                    className="flex rounded-full border bg-indigo-700 px-3 py-2.5 text-center text-sm font-medium text-white transition hover:bg-gray-50 active:scale-[0.99]"
                  >
                    เปิดขาย
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditProduct(product)}
                    className="flex rounded-full border bg-indigo-700 px-3 py-2.5 text-center text-sm font-medium text-white transition hover:bg-gray-50 active:scale-[0.99]"
                  >
                    ปิดการขาย
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditProduct(product)}
                    className="flex rounded-full border border-gray-300 bg-white px-3 py-2.5 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50 active:scale-[0.99]"
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product.id)}
                    aria-label="ลบสินค้า"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EB1414] text-white shadow-sm transition hover:bg-red-700 active:scale-95"
                  >
                    {/* ไอคอนถังขยะ */}
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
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