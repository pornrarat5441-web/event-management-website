import { useFinancialRefresh } from "../api/useFinancialRefresh.js";
import AdmissionNotice from "../components/AdmissionNotice.jsx";
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';
import { getMyTickets } from '../api/myTicketsApi.js';

import TicketStatusBadge from '../components/TicketStatusBadge.jsx';

const filters = [
    { value: '', label: 'ทั้งหมด' },
    { value: 'ACTIVE', label: 'พร้อมใช้งาน' },
    { value: 'USED', label: 'ใช้แล้ว' },
    { value: 'EXPIRED', label: 'หมดอายุ' },
    { value: 'CANCELLED', label: 'ยกเลิก' },
    { value: 'REFUNDED', label: 'คืนเงินแล้ว' },
];

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Bangkok',
});

export default function MyTickets() {
    const { user } = useAuth();

    const [params, setParams] = useSearchParams();

    const requestedStatus = params.get('status') ?? '';

    const status = filters.some(
        (item) => item.value === requestedStatus,
    ) ? requestedStatus : '';

    const requestedPage = Number(params.get('page'));

    const page = Number.isSafeInteger(requestedPage)
        && requestedPage > 0
        ? requestedPage
        : 1;

    function changeFilter(nextStatus, nextPage = 1) {
        const next = new URLSearchParams();

        if (nextStatus) {
            next.set('status', nextStatus);
        }

        if (nextPage > 1) {
            next.set('page', String(nextPage));
        }

        setParams(next);
    }

    return (
        <section className="mx-auto min-h-[65vh] max-w-5xl px-4 py-12">
            <h1 className="text-3xl font-bold text-slate-900">
                ตั๋วของฉัน
            </h1>

            <p className="mt-2 text-slate-500">
                ดูรายละเอียดตั๋วและแสดง QR Code สำหรับเข้างาน
            </p>

            <div className="my-8 flex flex-wrap gap-2">
                {filters.map((filter) => (
                    <button
                        key={filter.value}
                        type="button"
                        aria-pressed={status === filter.value}
                        onClick={() => changeFilter(filter.value)}
                        className={`
                            rounded-full px-4 py-2 text-sm font-medium
                            ${status === filter.value
                                ? 'bg-[#3C5DA0] text-white'
                                : 'border border-slate-200 bg-white text-slate-600'
                            }
                        `}
                    >
                        {filter.label}
                    </button>
                ))}
            </div>

            <TicketList
                key={`${user?.id}-${status}-${page}`}
                status={status}
                page={page}
                search={params.toString()}
                onPageChange={(nextPage) =>
                    changeFilter(status, nextPage)
                }
            />
        </section>
    );
}

function TicketList({
    status,
    page,
    search,
    onPageChange,
}) {
    const { authenticatedFetch } = useAuth();

    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    useFinancialRefresh(setRetry);

    useEffect(() => {
        const controller = new AbortController();

        async function loadTickets() {
            try {
                const response = await getMyTickets(
                    authenticatedFetch,
                    {
                        page,
                        status,
                        signal: controller.signal,
                    },
                );

                if (!controller.signal.aborted) {
                    setResult(response);
                    setError('');
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err.message);
                }
            }
        }

        loadTickets();

        return () => controller.abort();
    }, [authenticatedFetch, page, status, retry]);

    if (error) {
        return (
            <div role="alert">
                <p className="text-red-600">{error}</p>

                <button
                    type="button"
                    className="eh-primary mt-4"
                    onClick={() => {
                        setError('');
                        setResult(null);
                        setRetry((value) => value + 1);
                    }}
                >
                    ลองอีกครั้ง
                </button>
            </div>
        );
    }

    if (!result) {
        return <p role="status">กำลังโหลดตั๋ว…</p>;
    }

    const { data: tickets, meta } = result;

    return (
        <>
            <p className="mb-5 text-sm text-slate-500">
                พบทั้งหมด {meta.totalItems} ใบ
            </p>

            {tickets.length === 0 ? (
                <div className="rounded-3xl bg-white p-12 text-center">
                    <h2 className="text-xl font-semibold">
                        {status
                            ? 'ไม่พบตั๋วในสถานะนี้'
                            : 'ยังไม่มีตั๋วในหน้านี้'}
                    </h2>

                    <Link to="/events" className="eh-primary mt-5">
                        ค้นหาอีเวนต์
                    </Link>
                </div>
            ) : (
                <ul className="grid gap-5 md:grid-cols-2">
                    {tickets.map((ticket) => (
                        <li
                            key={ticket.id}
                            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
                        >
                            <TicketStatusBadge
                                status={ticket.status}
                            />
                            <AdmissionNotice record={ticket} />

                            <h2 className="mt-4 text-xl font-bold">
                                {ticket.eventTitle}
                            </h2>

                            <p className="mt-2 text-slate-600">
                                {ticket.ticketTypeName}
                            </p>

                            <p className="mt-4 text-sm text-slate-500">
                                เลขที่ตั๋ว {ticket.ticketCode}
                            </p>

                            <p className="text-sm text-slate-500">
                                วันที่ออกตั๋ว{' '}
                                {dateFormatter.format(
                                    new Date(ticket.issuedAt),
                                )}
                            </p>

                            <div className="mt-5 border-t border-dashed border-slate-200 pt-5">
                                <Link
                                    to={`/my-tickets/${ticket.id}`}
                                    state={{ ticketSearch: search }}
                                    className="eh-primary"
                                >
                                    ดูรายละเอียดตั๋ว
                                </Link>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {(meta.totalPages > 1 || page > 1) && (
                <div className="mt-8 flex items-center justify-center gap-5">
                    <button
                        type="button"
                        disabled={page <= 1}
                        className="disabled:opacity-40"
                        onClick={() => onPageChange(page - 1)}
                    >
                        ก่อนหน้า
                    </button>

                    <span>หน้า {page}</span>

                    <button
                        type="button"
                        disabled={page >= meta.totalPages}
                        className="disabled:opacity-40"
                        onClick={() => onPageChange(page + 1)}
                    >
                        ถัดไป
                    </button>
                </div>
            )}
        </>
    );
}