import AdmissionNotice from "../components/AdmissionNotice.jsx";
import { useEffect, useState } from 'react';

import {
    Link,
    useLocation,
    useParams,
} from 'react-router-dom';

import { QRCodeSVG } from 'qrcode.react';

import { useAuth } from '../api/AuthProvider.jsx';
import { getTicketDetail } from '../api/myTicketsApi.js';

import TicketStatusBadge from '../components/TicketStatusBadge.jsx';

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
});

export default function TicketDetail() {
    const { ticketId } = useParams();
    const { user } = useAuth();
    const { state } = useLocation();

    const search = typeof state?.ticketSearch === 'string'
        ? state.ticketSearch
        : '';

    return (
        <section className="mx-auto min-h-[65vh] max-w-xl px-4 py-12">
            <Link
                to={{
                    pathname: '/my-tickets',
                    search,
                }}
                className="text-[#3C5DA0]"
            >
                ← กลับไปยังตั๋วของฉัน
            </Link>

            <TicketContent
                key={`${user?.id}-${ticketId}`}
                ticketId={ticketId}
            />
        </section>
    );
}

function TicketContent({ ticketId }) {
    const { authenticatedFetch } = useAuth();

    const [ticket, setTicket] = useState(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        let controller;

        async function loadTicket() {
            controller?.abort();

            controller = new AbortController();

            const { signal } = controller;

            try {
                const result = await getTicketDetail(
                    authenticatedFetch,
                    ticketId,
                    signal,
                );

                if (!signal.aborted) {
                    setTicket(result.data);
                    setError('');
                }
            } catch (err) {
                if (!signal.aborted) {
                    setTicket(null);
                    setError(err.message);
                }
            }
        }

        loadTicket();

        // ตรวจสถานะอีกครั้ง เผื่อเจ้าหน้าที่สแกนตั๋วแล้ว
        const timer = window.setInterval(() => {
            if (!document.hidden) {
                loadTicket();
            }
        }, 30000);

        function handleVisibility() {
            if (!document.hidden) {
                loadTicket();
            }
        }

        document.addEventListener(
            'visibilitychange',
            handleVisibility,
        );

        return () => {
            controller?.abort();
            window.clearInterval(timer);

            document.removeEventListener(
                'visibilitychange',
                handleVisibility,
            );
        };
    }, [authenticatedFetch, ticketId, retry]);

    function refreshTicket() {
        setTicket(null);
        setError('');
        setRetry((value) => value + 1);
    }

    if (error) {
        return (
            <div role="alert" className="mt-8">
                <p className="text-red-600">{error}</p>

                <button
                    type="button"
                    className="eh-primary mt-4"
                    onClick={refreshTicket}
                >
                    ลองอีกครั้ง
                </button>
            </div>
        );
    }

    if (!ticket) {
        return (
            <p role="status" className="mt-8">
                กำลังโหลดรายละเอียดตั๋ว…
            </p>
        );
    }

    // แสดง QR เฉพาะเมื่อ Backend ส่ง Token ที่ใช้งานได้
    const canShowQr =
        ticket.status === 'ACTIVE' &&
        !ticket.checkedInAt &&
        typeof ticket.qrToken === 'string' &&
        ticket.qrToken.length > 0;

    return (
        <article className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
            <header className="bg-gradient-to-r from-[#DAE8FF] to-[#A99DD0] p-7">
                <p className="font-bold text-[#3C5DA0]">
                    EventHub
                </p>

                <h1 className="mt-4 text-2xl font-bold">
                    {ticket.eventTitle}
                </h1>

                <p className="mt-2">
                    {ticket.ticketTypeName}
                </p>

                <div className="mt-4">
                    <TicketStatusBadge status={ticket.status} />
                    <AdmissionNotice record={ticket} />
                </div>
            </header>

            <div className="p-7 text-center">
                {canShowQr ? (
                    <>
                        <h2 className="text-lg font-semibold">
                            QR Code สำหรับเข้างาน
                        </h2>

                        <div className="mx-auto mt-5 w-fit max-w-full rounded-2xl border border-slate-200 bg-white p-3">
                            <QRCodeSVG
                                value={ticket.qrToken}
                                size={256}
                                level="M"
                                marginSize={4}
                                title="QR Code สำหรับตรวจตั๋วเข้างาน"
                                style={{
                                    maxWidth: '100%',
                                    height: 'auto',
                                }}
                            />
                        </div>

                        <p className="mt-4 text-sm text-slate-500">
                            กรุณาแสดง QR Code ให้เจ้าหน้าที่ตรวจสอบ
                        </p>

                        <p className="mt-1 text-xs text-red-600">
                            กรุณาอย่าเผยแพร่ QR Code ให้ผู้อื่น
                        </p>
                    </>
                ) : (
                    <p className="rounded-xl bg-slate-100 p-5 text-slate-600">
                        {ticket.status === 'USED' || ticket.checkedInAt
                            ? 'ตั๋วใบนี้ถูกใช้งานแล้ว'
                            : 'ไม่สามารถแสดง QR Code สำหรับตั๋วใบนี้ได้'}
                    </p>
                )}
            </div>

            <div className="border-t border-dashed border-slate-300 p-7">
                <h2 className="mb-4 text-lg font-semibold">
                    รายละเอียดตั๋ว
                </h2>

                <dl className="space-y-4">
                    <div>
                        <dt className="text-sm text-slate-500">
                            เลขที่ตั๋ว
                        </dt>

                        <dd className="break-all font-semibold">
                            {ticket.ticketCode}
                        </dd>
                    </div>

                    <div>
                        <dt className="text-sm text-slate-500">
                            ชื่อผู้เข้าร่วม
                        </dt>

                        <dd>{ticket.attendeeName || 'ไม่ได้ระบุ'}</dd>
                    </div>

                    <div>
                        <dt className="text-sm text-slate-500">
                            อีเมล
                        </dt>

                        <dd className="break-all">
                            {ticket.attendeeEmail || 'ไม่ได้ระบุ'}
                        </dd>
                    </div>

                    <div>
                        <dt className="text-sm text-slate-500">
                            วันที่ออกตั๋ว
                        </dt>

                        <dd>
                            {dateFormatter.format(
                                new Date(ticket.issuedAt),
                            )}
                        </dd>
                    </div>

                    {ticket.checkedInAt && (
                        <div>
                            <dt className="text-sm text-slate-500">
                                เวลาเข้างาน
                            </dt>

                            <dd>
                                {dateFormatter.format(
                                    new Date(ticket.checkedInAt),
                                )}
                            </dd>
                        </div>
                    )}
                </dl>

                <button
                    type="button"
                    onClick={refreshTicket}
                    className="mt-6 w-full rounded-xl border border-[#3C5DA0] px-4 py-3 font-medium text-[#3C5DA0]"
                >
                    อัปเดตสถานะตั๋ว
                </button>
            </div>
        </article>
    );
}