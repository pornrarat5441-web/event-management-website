import {
    useEffect,
    useRef,
    useState,
} from 'react';

import {
    Link,
    useNavigate,
    useParams,
} from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';
import { getEventDetail } from '../api/eventDetailApi.js';
import { getTicketTypes } from '../api/ticketsApi.js';
import { createTicketOrder, recoverTicketBooking } from '../api/ticketOrdersApi.js';
import { getOrderDetail } from '../api/orderHistoryApi.js';

const replayWindowMs = 24 * 60 * 60 * 1000;

// จัดรูปแบบราคาเงินบาท
const priceFormatter = new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
});


// จัดรูปแบบวันและเวลา
const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
});


function formatPrice(price) {
    return price === 0
        ? 'ฟรี'
        : priceFormatter.format(price);
}


// ตรวจสอบข้อความสถานะสำหรับแสดงบนหน้าเว็บ
function getTicketStatus(ticket, event) {

    const now = Date.now();

    if (ticket.canBook) {
        return 'เปิดขาย';
    }

    if (
        ticket.status === 'CLOSED' ||
        Date.parse(event.startAt) <= now ||
        (ticket.saleEndAt && Date.parse(ticket.saleEndAt) <= now) ||
        (event.ticketSaleEndAt && Date.parse(event.ticketSaleEndAt) <= now)
    ) {
        return 'สิ้นสุดการขาย';
    }

    if (
        (ticket.saleStartAt && Date.parse(ticket.saleStartAt) > now) ||
        (event.ticketSaleStartAt && Date.parse(event.ticketSaleStartAt) > now)
    ) {
        return 'ยังไม่เปิดขาย';
    }

    if (
        ticket.status === 'SOLD_OUT' ||
        ticket.availableQuantity === 0 ||
        ticket.eventAvailableQuantity === 0
    ) {
        return 'ตั๋วหมด';
    }

    return 'ไม่เปิดให้จอง';
}


// การ์ดแสดงประเภทตั๋ว
function TicketCard({
    ticket,
    event,
    selected,
    onSelect,
}) {

    const available = ticket.eventAvailableQuantity === null
        ? ticket.availableQuantity
        : Math.min(
            ticket.availableQuantity,
            ticket.eventAvailableQuantity,
        );

    return (
        <label
            className={`
                block rounded-2xl border p-5 transition
                ${
                    selected
                        ? 'border-indigo-600 bg-indigo-50'
                        : 'border-slate-200 bg-white'
                }
                ${
                    ticket.canBook
                        ? 'cursor-pointer hover:border-indigo-400'
                        : 'cursor-not-allowed opacity-60'
                }
            `}
        >

            <div className="flex items-start gap-4">

                <input
                    type="radio"
                    name="ticketType"
                    value={ticket.id}
                    checked={selected}
                    disabled={!ticket.canBook}
                    onChange={() => onSelect(ticket.id)}
                    className="mt-1 h-5 w-5 accent-indigo-600"
                />

                <div className="flex-1">

                    <div className="flex flex-wrap items-start justify-between gap-3">

                        <h2 className="text-lg font-semibold">
                            {ticket.name}
                        </h2>

                        <span className="text-xl font-bold text-indigo-700">
                            {formatPrice(ticket.price)}
                        </span>

                    </div>

                    {ticket.description && (
                        <p className="mt-2 text-sm text-slate-600">
                            {ticket.description}
                        </p>
                    )}

                    {ticket.saleEndAt && (
                        <p className="mt-3 text-sm text-slate-500">
                            ปิดขายตามกำหนดประเภทตั๋ว{' '}
                            {dateFormatter.format(
                                new Date(ticket.saleEndAt),
                            )}
                        </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-3">

                        <span
                            className={`
                                rounded-full px-3 py-1
                                text-xs font-semibold
                                ${
                                    ticket.canBook
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-slate-100 text-slate-600'
                                }
                            `}
                        >
                            {getTicketStatus(ticket, event)}
                        </span>

                        {ticket.canBook && (
                            <span className="text-sm text-slate-500">
                                เหลือ {available.toLocaleString('th-TH')} ใบ
                            </span>
                        )}

                    </div>

                </div>

            </div>

        </label>
    );
}


// หน้าหลักสำหรับเลือกประเภทตั๋ว
function TicketSelection({ slug }) {

    const navigate = useNavigate();

    const {
        user,
        authenticatedFetch,
    } = useAuth();

    const [isSubmitting, setIsSubmitting] = useState(false);

    const [bookingError, setBookingError] = useState('');

    const storageKey = `eventhub:ticket-booking:${user.id}:${slug}`;
    const [pendingBooking, setPendingBooking] = useState(() => {
        try {
            const saved = JSON.parse(sessionStorage.getItem(storageKey));
            return saved?.eventId && saved.ticketTypeId && saved.idempotencyKey ? saved : null;
        } catch {
            return null;
        }
    });
    const [attempt, setAttempt] = useState(0);
    const [completed, setCompleted] = useState(false);

    // ป้องกันการกดจองซ้ำระหว่างรอ Backend
    const submittingRef = useRef(false);
    const mutation = useRef(null);
    const [cooldown, setCooldown] = useState(0);

    useEffect(() => () => mutation.current?.abort(), []);
    useEffect(() => {
        if (!cooldown) return undefined;
        const timer = setTimeout(() => setCooldown(0), cooldown);
        return () => clearTimeout(timer);
    }, [cooldown]);


    const [event, setEvent] = useState(null);

    const [tickets, setTickets] = useState([]);

    const [selectedId, setSelectedId] = useState(null);

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState('');


    // โหลดรายละเอียดอีเวนต์และประเภทตั๋ว
    useEffect(() => {

        const controller = new AbortController();

        async function loadTickets() {

            try {

                const eventData = await getEventDetail(
                    slug,
                    controller.signal,
                );

                if (!eventData) {
                    throw new Error('ไม่พบอีเวนต์');
                }

                const ticketData = await getTicketTypes(
                    eventData.id,
                    controller.signal,
                );

                if (!controller.signal.aborted) {

                    setEvent(eventData);

                    setTickets(ticketData);
                }

            } catch (err) {

                if (!controller.signal.aborted) {
                    setError(
                        err.message || 'โหลดข้อมูลไม่สำเร็จ',
                    );
                }

            } finally {

                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        loadTickets();

        return () => controller.abort();

    }, [slug, attempt]);


    const selectedTicket = tickets.find(
        (ticket) =>
            ticket.id === selectedId &&
            ticket.canBook,
    );

    function updatePendingBooking(booking) {
        setPendingBooking(booking);
        try {
            if (booking) sessionStorage.setItem(storageKey, JSON.stringify(booking));
            else sessionStorage.removeItem(storageKey);
        } catch {
            // ยังใช้คำขอเดิมได้จาก React state เมื่อ browser ปิดการใช้ storage
        }
    }

    async function handleBooking() {
        if (submittingRef.current || completed || cooldown || (!pendingBooking && !selectedTicket)) return;

        const now = Date.now();
        const age = now - pendingBooking?.requestedAt;
        const expired = pendingBooking && (!Number.isFinite(age) || age < 0 || age >= replayWindowMs);
        const controller = new AbortController();
        mutation.current = controller;
        const { signal } = controller;
        submittingRef.current = true;
        setIsSubmitting(true);
        setBookingError('');

        const booking = pendingBooking ?? {
            eventId: event.id,
            ticketTypeId: selectedTicket.id,
            idempotencyKey: crypto.randomUUID(),
            requestedAt: now,
        };
        updatePendingBooking(booking);

        async function showOrder(id) {
            let current;
            try {
                ({ data: current } = await getOrderDetail(authenticatedFetch, id, signal));
            } catch {
                if (!signal.aborted) setBookingError('พบเลขคำสั่งซื้อแล้ว แต่ยังตรวจสอบสถานะล่าสุดไม่ได้ กรุณาตรวจสอบคำขอเดิมอีกครั้ง');
                return;
            }
            if (signal.aborted) return;
            setCompleted(true);
            updatePendingBooking(null);
            const destination = current.status === 'CONFIRMED' ? '/my-tickets' : `/orders/${current.id}`;
            navigate(destination, { replace: true });
        }

        async function reconcile(noOrderMessage) {
            const result = await recoverTicketBooking(authenticatedFetch, booking, signal);
            if (signal.aborted) return;
            if (result.orderId) {
                await showOrder(result.orderId);
            } else if (result.outcome === 'NO_ORDER') {
                updatePendingBooking(null);
                setBookingError(noOrderMessage);
            } else {
                setBookingError('ยังยืนยันผลคำขอเดิมไม่ได้ กรุณาดูประวัติคำสั่งซื้อของอีเวนต์นี้');
            }
        }

        function showFailure(error) {
            if (signal.aborted) return;
            const wait = Number(error.retryAfter);
            if (Number.isFinite(wait) && wait > 0) setCooldown(Math.min(wait, 60) * 1000);
            setBookingError(error.message || 'ยังไม่ทราบผลการจอง กรุณาตรวจสอบด้วยคำขอเดิม');
        }

        try {
            if (booking.orderId) {
                await showOrder(booking.orderId);
            } else if (expired) {
                await reconcile('หมดเวลาตรวจสอบคำขอเดิม ระบบตรวจประวัติแล้ว กรุณาเลือกประเภทตั๋วเพื่อจองอีกครั้ง');
            } else {
                let order;
                try {
                    order = await createTicketOrder(authenticatedFetch, { ...booking, signal });
                } catch (error) {
                    if (signal.aborted) return;
                    const definitive = [400, 403, 404, 415, 422].includes(error.status)
                        || (error.status === 409 && error.code !== 'REQUEST_IN_PROGRESS');
                    if (definitive && !pendingBooking && !['TICKET_ALREADY_BOOKED', 'PENDING_ORDER_EXISTS'].includes(error.code)) {
                        updatePendingBooking(null);
                    } else if (definitive) {
                        await reconcile(error.message);
                        return;
                    }
                    showFailure(error);
                    return;
                }
                if (signal.aborted) return;
                updatePendingBooking({ ...booking, orderId: order.id });
                await showOrder(order.id);
            }
        } catch (error) {
            showFailure(error);
        } finally {
            submittingRef.current = false;
            if (!signal.aborted) setIsSubmitting(false);
        }
    }

    if (loading) {
        return (
            <p role="status">
                กำลังโหลดประเภทตั๋ว…
            </p>
        );
    }


    if (error) {
        return (
            <div role="alert">

                <p className="text-red-600">
                    {error}
                </p>

                <button type="button" className="eh-primary mt-3 mr-3" onClick={() => {
                    setError('');
                    setLoading(true);
                    setAttempt(value => value + 1);
                }}>
                    ลองโหลดอีกครั้ง
                </button>
                {pendingBooking && <button type="button" disabled={isSubmitting || Boolean(cooldown)} onClick={handleBooking}>
                    ตรวจสอบผลการจองเดิม
                </button>}
                <Link
                    to="/events"
                    className="mt-4 inline-block text-indigo-700"
                >
                    กลับไปดูอีเวนต์
                </Link>

            </div>
        );
    }


    return (
        <section>

            <Link
                to={`/events/${encodeURIComponent(slug)}`}
                className="text-sm font-medium text-indigo-700"
            >
                ← กลับไปหน้ารายละเอียดอีเวนต์
            </Link>

            <h1 className="mt-6 text-3xl font-bold">
                เลือกประเภทตั๋ว
            </h1>

            <p className="mt-2 text-lg font-medium">
                {event.title}
            </p>

            <p className="mt-1 text-sm text-slate-600">
                {event.venueName}
            </p>

            <p className="mt-1 text-sm text-slate-600">
                {dateFormatter.format(
                    new Date(event.startAt),
                )}
            </p>


            <div className="mt-8 grid items-start gap-8 lg:grid-cols-3">

                {/* รายการประเภทตั๋ว */}
                <fieldset
                    disabled={isSubmitting || completed || Boolean(pendingBooking)}
                    className="min-w-0 space-y-4 lg:col-span-2"
                >

                    <p className="text-sm text-slate-600">
                        จำกัด 1 ใบต่อบัญชีต่ออีเวนต์
                    </p>

                    {tickets.length === 0 && (
                        <div className="rounded-2xl bg-white p-6">
                            ยังไม่มีประเภทตั๋วสำหรับอีเวนต์นี้
                        </div>
                    )}

                    {tickets.map((ticket) => (

                        <TicketCard
                            key={ticket.id}
                            ticket={ticket}
                            event={event}
                            selected={selectedId === ticket.id}
                            onSelect={setSelectedId}
                        />

                    ))}

                </fieldset>


                {/* สรุปรายการ */}
                <aside
                    className="
                        rounded-2xl border border-slate-200
                        bg-white p-6 shadow-sm
                        lg:sticky lg:top-24
                    "
                >

                    <h2 className="text-xl font-bold">
                        สรุปรายการ
                    </h2>

                    <div className="mt-5">

                        {pendingBooking ? (
                            <p className="text-sm text-slate-600">มีคำขอจองค้างอยู่ กรุณาตรวจสอบผลก่อนเริ่มรายการใหม่</p>
                        ) : selectedTicket ? (

                            <>
                                <p className="font-medium">
                                    {selectedTicket.name}
                                </p>

                                <div className="mt-3 flex justify-between text-sm">

                                    <span>จำนวน</span>

                                    <span>1 ใบ</span>

                                </div>
                            </>

                        ) : (

                            <p className="text-sm text-slate-500">
                                กรุณาเลือกประเภทตั๋ว
                            </p>

                        )}

                    </div>

                    <div
                        aria-live="polite"
                        className="
                            mt-6 flex justify-between
                            border-t border-slate-200 pt-5
                            text-lg font-bold
                        "
                    >

                        <span>ยอดรวม</span>

                        <span className="text-indigo-700">
                            {selectedTicket
                                ? formatPrice(selectedTicket.price)
                                : '—'}
                        </span>

                    </div>

                    {/* แสดงข้อผิดพลาดจากการจอง */}
                    {bookingError && (
                        <div
                            role="alert"
                            className="
                                mt-5 rounded-xl border border-red-200
                                bg-red-50 p-4 text-sm text-red-700
                            "
                        >
                            <p>{bookingError}</p>

                            <Link
                                to={`/orders?eventId=${encodeURIComponent(event.id)}`}
                                className="mt-2 inline-block underline"
                            >
                                ตรวจสอบคำสั่งซื้อของฉัน
                            </Link>
                        </div>
                    )}


                    {/* ปุ่มยืนยันการจอง */}
                    {!completed && (
                        <button
                            type="button"
                            disabled={(!pendingBooking && !selectedTicket) || isSubmitting || Boolean(cooldown)}
                            aria-busy={isSubmitting}
                            onClick={handleBooking}
                            className="
                                mt-6 w-full rounded-xl
                                bg-indigo-600 px-5 py-3
                                font-semibold text-white
                                hover:bg-indigo-700
                                disabled:cursor-not-allowed
                                disabled:opacity-50
                            "
                        >
                            {isSubmitting
                                ? 'กำลังสร้างคำสั่งซื้อ…'
                                : pendingBooking
                                    ? 'ตรวจสอบผลการจองเดิม'
                                    : selectedTicket?.price === 0
                                        ? 'ยืนยันการจองตั๋วฟรี'
                                        : 'ยืนยันการสั่งซื้อ'}
                        </button>
                    )}


                </aside>

            </div>

        </section>
    );
}


export default function SelectTicket() {

    const { slug } = useParams();

    const { user } = useAuth();

    return (
        <TicketSelection
            key={`${user?.id ?? 'guest'}-${slug}`}
            slug={slug}
        />
    );
}
