import { Link, useParams } from "react-router-dom";

import OgSidebarLayout from "../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../components/OrganizerNavbar.jsx";
import OrganizerSummaryCards from "../../../components/OrganizerSummaryCards.jsx";
import {
  mockEvents,
  mockPayments,
  mockRefunds,
  mockPayouts,
  mockTicketOrders,
  mockVendorApplications,
} from "../../../../../backend/src/mocks/vendorMock.js";


export default function OrganizerEventPayment() {
  const { id } = useParams();
  const event = mockEvents.find((item) => item.id === id);

  if (!event) {
    return (
      <>
        <OrganizerNavbar />
        <OgSidebarLayout>
          <main className="mx-auto max-w-4xl px-6 py-8">
            <p className="text-gray-600">ไม่พบอีเวนต์นี้</p>
          </main>
        </OgSidebarLayout>
      </>
    );
  }

  const eventPayments = mockPayments.filter((payment) => {
    if (payment.ticketOrderId) {
      return mockTicketOrders.some(
        (order) =>
          order.id === payment.ticketOrderId &&
          order.eventId === event.id
      );
    }

    const application = mockVendorApplications.find(
      (item) => item.id === payment.vendorApplicationId
    );

    return application?.eventId === event.id;
  });

  const successfulPayments = eventPayments.filter(
    (payment) => payment.status === "PAID"
  );
  const pendingPayments = eventPayments.filter(
    (payment) => payment.status === "PENDING"
  );
  const paidAmount = successfulPayments.reduce(
    (sum, payment) => sum + payment.amount,
    0
  );
  const paidAmountWaiting = pendingPayments.reduce(
    (sum, payment) => sum + payment.amount,
    0
  );

    

  const eventPaymentIds = new Set(
  eventPayments.map((payment) => payment.id)
  );

  const eventRefunds = mockRefunds.filter((refund) =>
    eventPaymentIds.has(refund.paymentId)
  );

  const processingRefunds = eventRefunds.filter((refund) =>
      ["PENDING", "PROCESSING"].includes(refund.status)
  );
  const processingRefundAmount = processingRefunds.reduce(
    (sum, refund) => sum + refund.amount,
    0
  );


  const eventPayouts = mockPayouts.filter(
    (payout) => payout.eventId === event.id
  );

  const paidPayouts = eventPayouts.filter(
    (payout) => payout.status === "PAID"
  );
  const paidOutAmount = paidPayouts.reduce(
    (sum, payout) => sum + payout.netAmount,
    0
  );


  const summaryCards = [
    {
      label: "ยอดชำระสำเร็จ",
      value: `${paidAmount.toLocaleString("th-TH")} บาท`,
      detail: `จากการชำระสำเร็จ ${successfulPayments.length} รายการ`,
      color: "text-blue-700",
    },
    {
      label: "ยอดรอชำระ",
      value: `${paidAmountWaiting.toLocaleString("th-TH")} บาท`,
      detail: `มี ${pendingPayments.length} รายการกำลังรอชำระ`,
      color: "text-emerald-600",
    },
    {
      label: "ยอดคืนที่ดำเนินการ",
      value: `${processingRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: `${processingRefunds.length} รายการรอดำเนินการหรือกำลังดำเนินการ`,
      color: "text-violet-600",
    },
    {
      label: "ยอดโอนถึงแล้ว",
      value: `${paidOutAmount.toLocaleString("th-TH")} บาท`,
      detail: `จาก ${paidPayouts.length} รอบการโอนที่สำเร็จ`,
      color: "text-violet-600",
    },
  ];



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
                  <h1 className="text-4xl font-bold text-gray-900">My Events &gt; {event.title} &gt; Payments</h1>
                  <p className="text-sm text-gray-600">การจัดการการด้านเงินของงานนี้</p>
                </div>
              </div>

              <OrganizerSummaryCards cards={summaryCards} />

              <hr className="my-7 border-t border-gray-300" />

              <h1 className="text-3xl font-semibold text-gray-900 mb-5">ดูการเงินของงานแบบแยกตามประเภท</h1>
              <div className="grid auto-rows-fr grid-cols-3 gap-6">
                <Link
                  key="payments"
                  to={`/organizer/event/details/payments/payments/${event.id}`}
                  className="block h-full"
                >
                  <article
                    className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="mx-auto w-full max-w-72 px-6 py-7">
                      <div className="mb-4 flex justify-center text-violet-700" aria-hidden="true">
                        <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h3" />
                        </svg>
                      </div>
                      <h2 className="mb-2 text-center text-xl font-bold text-gray-900">
                        Payment
                      </h2>
                      <p className="text-base text-gray-700 text-center ">
                        รายได้
                      </p>
                    </div>
                  </article>
                </Link>
      
                <Link
                  key="refunds"
                  to={`/organizer/event/details/payments/refunds/${event.id}`}
                  className="block h-full"
                >
                  <article
                    className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="mx-auto w-full max-w-72 px-6 py-7">
                      <div className="mb-4 flex justify-center text-amber-600" aria-hidden="true">
                        <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 11a8 8 0 0 1 13.66-5.66L19 7m0-4v4h-4M21 13a8 8 0 0 1-13.66 5.66L5 17m0 4v-4h4" />
                        </svg>
                      </div>
                      <h2 className="mb-2 text-center text-xl font-bold text-gray-900">
                        Refund
                      </h2>
                      <p className="text-base text-gray-700 text-center">
                        การคืนเงิน
                      </p>
                    </div>
                  </article>
                </Link>

                <Link
                  key="payouts"
                  to={`/organizer/event/details/payments/payouts/${event.id}`}
                  className="block h-full"
                >
                  <article
                    className="flex h-full flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg transition hover:-translate-y-1 hover:shadow-xl"
                  >
                    <div className="mx-auto w-full max-w-72 px-6 py-7">
                      <div className="mb-4 flex justify-center text-emerald-700" aria-hidden="true">
                        <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M5 10V7l7-4 7 4v3M5 10v10m4-10v10m6-10v10m4-10v10M3 20h18" />
                        </svg>
                      </div>
                      <h2 className="mb-2 text-center text-xl font-bold text-gray-900">
                        Payouts
                      </h2>
                      <p className="text-base text-gray-700 text-center">
                        รายรับทั้งหมด
                      </p>
                    </div>
                  </article>
                </Link>
              </div>
        </main>
      </OgSidebarLayout>
    </>
  )
}