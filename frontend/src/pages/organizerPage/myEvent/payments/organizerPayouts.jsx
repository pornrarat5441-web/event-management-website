import { useParams } from "react-router-dom";

import OgSidebarLayout from "../../../../components/ogSidebarLayout.jsx";
import OrganizerNavbar from "../../../../components/OrganizerNavbar.jsx";
import OrganizerSummaryCards from "../../../../components/OrganizerSummaryCards.jsx";
import {
  mockEvents,
  mockPayouts,
} from "../../../../../../backend/src/mocks/vendorMock.js";

const formatDateTime = (value) =>
  value
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";

const payoutStatusLabels = {
  PENDING: "รอดำเนินการ",
  READY: "พร้อมโอน",
  PROCESSING: "กำลังโอน",
  PAID: "โอนแล้ว",
  FAILED: "โอนไม่สำเร็จ",
};

export default function OrganizerPayouts() {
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

  const eventPayouts = mockPayouts.filter(
    (payout) => payout.eventId === event.id
  );
  const paidPayouts = eventPayouts.filter(
    (payout) => payout.status === "PAID"
  );
  const totalGrossAmount = eventPayouts.reduce(
    (sum, payout) => sum + payout.grossAmount,
    0
  );
  const totalRefundAmount = eventPayouts.reduce(
    (sum, payout) => sum + payout.refundAmount,
    0
  );
  const totalPlatformFeeAmount = eventPayouts.reduce(
    (sum, payout) => sum + payout.platformFeeAmount,
    0
  );
  const paidNetAmount = paidPayouts.reduce(
    (sum, payout) => sum + payout.netAmount,
    0
  );

  const summaryCards = [
    {
      label: "ยอดรับเข้าในรอบทั้งหมด",
      value: `${totalGrossAmount.toLocaleString("th-TH")} บาท`,
      detail: `${eventPayouts.length} รอบจ่าย`,
      color: "text-blue-700",
    },
    {
      label: "ยอดคืนรวม",
      value: `${totalRefundAmount.toLocaleString("th-TH")} บาท`,
      detail: "ยอดคืนที่บันทึกในรอบจ่าย",
      color: "text-emerald-600",
    },
    {
      label: "ค่าธรรมเนียมรวม",
      value: `${totalPlatformFeeAmount.toLocaleString("th-TH")} บาท`,
      detail: "ค่าธรรมเนียมที่หักจากรอบจ่าย",
      color: "text-violet-600",
    },
    {
      label: "ยอดสุทธิที่โอนแล้ว",
      value: `${paidNetAmount.toLocaleString("th-TH")} บาท`,
      detail: `จาก ${paidPayouts.length} รอบที่โอนสำเร็จ`,
      color: "text-emerald-600",
    },
  ];

  return (
    <>
      <OrganizerNavbar organizerProfileId={event?.organizerProfileId} />
      <OgSidebarLayout organizerProfileId={event?.organizerProfileId}>
        <main className="mx-auto max-w-6xl px-6 py-8">
              <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-4xl font-bold text-gray-900">My Events &gt; {event.title} &gt; Payout</h1>
                  <p className="text-sm text-gray-600">การจัดการการด้านเงินของงานนี้</p>
                </div>
              </div>

              <OrganizerSummaryCards cards={summaryCards} />

              <hr className="my-7 border-t border-gray-300" />

              <div className="mb-6">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    ประวัติรอบจ่าย
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    แสดงยอดรับเข้า ยอดคืน ค่าธรรมเนียม และยอดสุทธิของแต่ละรอบ
                  </p>
                </div>
              </div>

              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-[900px] w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">เลขรอบจ่าย</th>
                        <th className="px-4 py-3 text-right font-medium">ยอดรับเข้าในรอบ</th>
                        <th className="px-4 py-3 text-right font-medium">ยอดคืน</th>
                        <th className="px-4 py-3 text-right font-medium">ค่าธรรมเนียม</th>
                        <th className="px-4 py-3 text-right font-medium">ยอดสุทธิ</th>
                        <th className="px-4 py-3 font-medium">กำหนดโอน</th>
                        <th className="px-4 py-3 font-medium">วันที่โอน</th>
                        <th className="px-4 py-3 font-medium">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {eventPayouts.length > 0 ? (
                        eventPayouts.map((payout) => (
                          <tr key={payout.id} className="hover:bg-slate-50">
                            <td className="px-4 py-4 font-medium text-slate-900">
                              {payout.payoutNo}
                            </td>
                            <td className="px-4 py-4 text-right text-slate-700">
                              {payout.grossAmount.toLocaleString("th-TH")} บาท
                            </td>
                            <td className="px-4 py-4 text-right text-slate-700">
                              {payout.refundAmount.toLocaleString("th-TH")} บาท
                            </td>
                            <td className="px-4 py-4 text-right text-slate-700">
                              {payout.platformFeeAmount.toLocaleString("th-TH")} บาท
                            </td>
                            <td className="px-4 py-4 text-right font-medium text-slate-900">
                              {payout.netAmount.toLocaleString("th-TH")} บาท
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {formatDateTime(payout.scheduledAt)}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {formatDateTime(payout.paidAt)}
                            </td>
                            <td className="px-4 py-4 text-slate-700">
                              {payoutStatusLabels[payout.status] ??
                                payout.status}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-4 py-10 text-center text-slate-500"
                          >
                            ยังไม่มีข้อมูลรอบจ่ายสำหรับอีเวนต์นี้
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
        </main>
      </OgSidebarLayout>
    </>
  )
}