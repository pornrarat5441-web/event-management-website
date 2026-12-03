import { useState } from 'react';
import { mockEvents } from '../../../backend/src/mocks/vendorMock.js';

const demoTickets = [
    {
        id: 'demo-ticket-1',
        ticketCode: 'DEMO-001',
        eventId: '101',
        ticketTypeName: 'General Admission',
        status: 'ACTIVE',
    },
    {
        id: 'demo-ticket-2',
        ticketCode: 'DEMO-002',
        eventId: '102',
        ticketTypeName: 'VIP',
        status: 'ACTIVE',
    },
];

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
});

const filters = [
    { value: 'upcoming', label: 'กำลังจะมาถึง' },
    { value: 'past', label: 'งานที่ผ่านมา' },
];

export default function MyTickets() {
    const [filter, setFilter] = useState('upcoming');
    const now = Date.now();

    const visibleTickets = demoTickets.flatMap((ticket) => {
        const event = mockEvents.find((item) => item.id === ticket.eventId);
        if (!event) return [];

        const hasEnded = Date.parse(event.endAt) <= now;
        const matchesFilter = filter === 'past' ? hasEnded : !hasEnded;

        return matchesFilter ? [{ ticket, event }] : [];
    });

    return (
        <section aria-labelledby="my-tickets-heading">
            <h1
                id="my-tickets-heading"
                className="text-2xl font-semibold text-slate-900 sm:text-3xl"
            >
                บัตรของฉัน
            </h1>

            <p className="mt-2 text-sm text-slate-600">
                ข้อมูลตัวอย่างสำหรับทดสอบหน้าแสดงบัตร
            </p>

            <div
                role="group"
                aria-label="ช่วงเวลาของงาน"
                className="mt-6 inline-flex gap-1 rounded-full border border-slate-200 bg-white p-1"
            >
                {filters.map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        aria-pressed={filter === item.value}
                        onClick={() => setFilter(item.value)}
                        className={`rounded-full px-4 py-2 text-sm font-medium ${
                            filter === item.value
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            {visibleTickets.length === 0 ? (
                <p className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">
                    {filter === 'past'
                        ? 'ยังไม่มีบัตรสำหรับงานที่ผ่านมา'
                        : 'ยังไม่มีบัตรสำหรับงานที่กำลังจะมาถึง'}
                </p>
            ) : (
                <ul className="mt-6 grid gap-4 md:grid-cols-2">
                    {visibleTickets.map(({ ticket, event }) => (
                        <li
                            key={ticket.id}
                            className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                        >
                            <div className="flex">
                                <img
                                    src={event.coverImageUrl}
                                    alt=""
                                    className="w-20 shrink-0 bg-slate-100 object-cover sm:w-28"
                                />

                                <div className="min-w-0 flex-1 p-4">
                                    <h2 className="font-semibold text-slate-900">
                                        {event.title}
                                    </h2>
                                    <p className="mt-1 text-sm text-slate-600">
                                        {dateFormatter.format(new Date(event.startAt))}
                                    </p>
                                    <p className="mt-2 text-sm">
                                        {ticket.ticketTypeName}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 px-4 py-3 text-sm">
                                <span className="text-slate-600">
                                    รหัสบัตร {ticket.ticketCode}
                                </span>
                                <span className="font-medium text-slate-700">
                                    {ticket.status}
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}