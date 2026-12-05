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
import { createTicketOrder } from '../api/ticketOrdersApi.js';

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

    const [createdOrder, setCreatedOrder] = useState(null);

    // ป้องกันการกดจองซ้ำระหว่างรอ Backend
    const submittingRef = useRef(false);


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

    }, [slug]);


    const selectedTicket = tickets.find(
        (ticket) =>
            ticket.id === selectedId &&
            ticket.canBook,
    );

    async function handleBooking() {

        if (
            submittingRef.current ||
            !selectedTicket ||
            !event ||
            createdOrder
        ) {
            return;
        }

        if (!user) {
            navigate('/login', {
                state: {
                    returnTo: `/events/${encodeURIComponent(slug)}/tickets`,
                },
            });

            return;
        }

        if (user.role !== 'VISITOR') {
            setBookingError(
                'เฉพาะบัญชีผู้เข้าชมเท่านั้นที่สามารถจองตั๋วได้',
            );

            return;
        }

        submittingRef.current = true;

        setIsSubmitting(true);
        setBookingError('');

        const storageKey =
            `eventhub:ticket-order:${user.id}:${event.id}:${selectedTicket.id}`;

        try {

            // ใช้ Key เดิมเมื่อส่งคำขอจองเดิมซ้ำ
            // เช่น อินเทอร์เน็ตหลุดระหว่างรอผล
            let idempotencyKey =
                sessionStorage.getItem(storageKey);

            if (!idempotencyKey) {

                idempotencyKey = crypto.randomUUID();

                sessionStorage.setItem(
                    storageKey,
                    idempotencyKey,
                );
            }

            const order = await createTicketOrder(
                authenticatedFetch,
                {
                    eventId: event.id,
                    ticketTypeId: selectedTicket.id,
                    idempotencyKey,
                },
            );

            // ได้รับผลการสร้างคำสั่งซื้อเรียบร้อยแล้ว
            setCreatedOrder(order);

            sessionStorage.removeItem(storageKey);

            // ตั๋วที่ยืนยันแล้วให้ไปหน้าตั๋วของฉัน
            if (order.status === 'CONFIRMED') {

                navigate('/my-tickets', {
                    replace: true,
                });

            } else if (order.status === 'PENDING_PAYMENT') {

                navigate(`/orders/${order.id}`, {
                    replace: true,
                });
            }

        } catch (err) {

            // เมื่อทราบแน่ชัดว่า Request ไม่ผ่านการตรวจข้อมูล
            // สามารถเริ่มคำขอใหม่ได้
            if ([400, 403, 404, 415, 422].includes(err.status)) {
                sessionStorage.removeItem(storageKey);
            }

            setBookingError(
                err.message ||
                'ไม่สามารถยืนยันผลการจองได้ กรุณาลองอีกครั้ง',
            );

        } finally {

            submittingRef.current = false;

            setIsSubmitting(false);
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
                    disabled={isSubmitting || Boolean(createdOrder)}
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

                        {selectedTicket ? (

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
                                to="/orders"
                                className="mt-2 inline-block underline"
                            >
                                ตรวจสอบคำสั่งซื้อของฉัน
                            </Link>
                        </div>
                    )}


                    {/* ปุ่มยืนยันการจอง */}
                    {!createdOrder && (
                        <button
                            type="button"
                            disabled={!selectedTicket || isSubmitting}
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
                                : selectedTicket?.price === 0
                                    ? 'ยืนยันการจองตั๋วฟรี'
                                    : 'ยืนยันการสั่งซื้อ'}
                        </button>
                    )}


                    {/* แสดงผลคำสั่งซื้อที่รอชำระเงิน */}
                    {createdOrder?.status === 'PENDING_PAYMENT' && (
                        <div
                            role="status"
                            className="
                                mt-6 rounded-2xl border border-amber-200
                                bg-amber-50 p-5
                            "
                        >
                            <h3 className="font-bold text-amber-800">
                                สร้างคำสั่งซื้อสำเร็จ
                            </h3>

                            <p className="mt-2 text-sm">
                                สถานะ รอชำระเงิน
                            </p>

                            <p className="mt-3 break-all text-sm">
                                เลขที่คำสั่งซื้อ {createdOrder.orderNo}
                            </p>

                            <p className="mt-3 text-lg font-bold">
                                {formatPrice(createdOrder.totalAmount)}
                            </p>

                            {createdOrder.paymentDueAt && (
                                <p className="mt-2 text-sm">
                                    กรุณาชำระเงินภายใน{' '}
                                    {dateFormatter.format(
                                        new Date(createdOrder.paymentDueAt),
                                    )}
                                </p>
                            )}

                            <Link
                                to="/orders"
                                className="
                                    mt-5 block rounded-xl bg-indigo-600
                                    px-4 py-3 text-center font-semibold text-white
                                "
                            >
                                ดูคำสั่งซื้อของฉัน
                            </Link>
                        </div>
                    )}

                    {createdOrder &&
                        !['PENDING_PAYMENT', 'CONFIRMED'].includes(createdOrder.status) && (
                            <p role="status" className="mt-5">
                                กรุณาตรวจสอบสถานะล่าสุดในหน้าคำสั่งซื้อของฉัน
                            </p>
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