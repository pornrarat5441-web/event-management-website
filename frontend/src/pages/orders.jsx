import { useFinancialRefresh } from "../api/useFinancialRefresh.js";
import AdmissionNotice from "../components/AdmissionNotice.jsx";
import {
    useEffect,
    useRef,
    useState,
} from 'react';

import {
    Link,
    useParams,
    useSearchParams,
} from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';
import SandboxPayment from '../components/SandboxPayment.jsx';

import {
    getMyOrders,
    getOrderDetail,
    cancelOrder,
} from '../api/orderHistoryApi.js';


// ========================================
// Shared functions
// ========================================

const statusLabels = {

    PENDING_PAYMENT: 'รอชำระเงิน',

    CONFIRMED: 'ยืนยันแล้ว',

    CANCELLED: 'ยกเลิกแล้ว',

    EXPIRED: 'หมดอายุ',

    REFUNDED: 'คืนเงินแล้ว',
};


const statusStyles = {

    PENDING_PAYMENT:
        'bg-amber-100 text-amber-700',

    CONFIRMED:
        'bg-green-100 text-green-700',

    CANCELLED:
        'bg-red-100 text-red-700',

    EXPIRED:
        'bg-gray-100 text-gray-600',

    REFUNDED:
        'bg-blue-100 text-blue-700',
};

const paymentStatusLabels = {
    PENDING: 'รอดำเนินการ',
    PAID: 'บันทึกรับชำระแล้ว',
    FAILED: 'ไม่สำเร็จ',
    EXPIRED: 'หมดอายุ',
    CANCELLED: 'ยกเลิกแล้ว',
};


function StatusBadge({ status }) {

    return (

        <span
            className={`rounded-full px-3 py-1 text-sm font-medium ${
                statusStyles[status] ||
                'bg-gray-100 text-gray-600'
            }`}
        >
            {statusLabels[status] || status}
        </span>
    );
}


function formatMoney(amount) {

    if (amount == null) return '-';

    return new Intl.NumberFormat('th-TH', {

        style: 'currency',

        currency: 'THB',

    }).format(Number(amount));
}


function formatDate(value) {

    if (!value) return '-';

    return new Intl.DateTimeFormat('th-TH', {

        dateStyle: 'medium',

        timeStyle: 'short',

        timeZone: 'Asia/Bangkok',

    }).format(new Date(value));
}


// ========================================
// Orders Page
// ========================================

export default function Orders() {

    const { user, authenticatedFetch } = useAuth();
    const [params] = useSearchParams();
    const eventId = params.get('eventId');

    return (
        <OrdersContent
            key={`${user?.id}:${eventId}`}
            authenticatedFetch={authenticatedFetch}
            eventId={eventId}
        />
    );
}


function OrdersContent({ authenticatedFetch, eventId }) {

    const [orders, setOrders] = useState([]);

    const [status, setStatus] = useState('');

    const [page, setPage] = useState(1);

    const [meta, setMeta] = useState(null);

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState('');

    const [reload, setReload] = useState(0);
    useFinancialRefresh(setReload);


    useEffect(() => {

        const controller = new AbortController();

        setLoading(true);
        setError('');

        getMyOrders(authenticatedFetch, {

            page,

            pageSize: 10,

            status,
            eventId,

            signal: controller.signal,

        })
            .then((result) => {

                if (controller.signal.aborted) return;

                setOrders(result.data);

                setMeta(result.meta);
            })
            .catch((error) => {

                if (controller.signal.aborted) return;

                setError(error.message);
            })
            .finally(() => {

                if (!controller.signal.aborted) {

                    setLoading(false);
                }
            });

        return () => controller.abort();

    }, [
        authenticatedFetch,
        eventId,
        page,
        status,
        reload,
    ]);


    return (

        <main className="mx-auto min-h-screen max-w-5xl px-6 py-10">

            <h1 className="mb-2 text-3xl font-bold">

                ประวัติการสั่งซื้อ

            </h1>

            <p className="mb-8 text-gray-500">

                ตรวจสอบรายการจองและสถานะคำสั่งซื้อ

            </p>

            {eventId && (
                <Link to="/orders" className="mb-5 block text-indigo-700 underline">
                    แสดงคำสั่งซื้อทุกอีเวนต์
                </Link>
            )}

            {/* Status Filter */}

            <select
                aria-label="กรองตามสถานะคำสั่งซื้อ"
                value={status}

                onChange={(event) => {

                    setPage(1);

                    setStatus(event.target.value);
                }}

                className="mb-6 rounded-lg border px-4 py-3"
            >

                <option value="">

                    ทุกสถานะ

                </option>

                {Object.entries(statusLabels).map(
                    ([value, label]) => (

                        <option
                            key={value}
                            value={value}
                        >

                            {label}

                        </option>
                    ),
                )}

            </select>


            {/* Loading */}

            {loading && (

                <p className="py-10 text-center text-gray-500">

                    กำลังโหลดคำสั่งซื้อ...

                </p>
            )}


            {/* Error */}

            {!loading && error && (

                <div className="rounded-lg bg-red-50 p-5 text-red-700">

                    <p>{error}</p>

                    <button

                        onClick={() => setReload(
                            (value) => value + 1,
                        )}

                        className="mt-3 underline"
                    >

                        ลองอีกครั้ง

                    </button>

                </div>
            )}


            {/* Empty State */}

            {!loading && !error && orders.length === 0 && (

                <div className="rounded-xl border p-12 text-center">

                    <p className="text-gray-500">

                        ไม่พบรายการคำสั่งซื้อ

                    </p>

                    <Link
                        to="/"
                        className="mt-4 inline-block text-indigo-600"
                    >

                        ค้นหาอีเวนต์

                    </Link>

                </div>
            )}


            {/* Order Cards */}

            {!loading && !error && (

                <div className="space-y-4">

                    {orders.map((order) => (

                        <article

                            key={order.id}

                            className="rounded-xl border bg-white p-6"
                        >

                            <div className="flex flex-wrap items-center justify-between gap-3">

                                <div>

                                    <p className="text-sm text-gray-500">

                                        {order.orderNo}

                                    </p>

                                    <h2 className="mt-2 text-lg font-semibold">

                                        {order.eventTitle ||
                                            order.event?.title ||
                                            `อีเวนต์ #${order.eventId}`}

                                    </h2>

                                </div>

                                <StatusBadge
                                    status={order.status}
                                />
                                <AdmissionNotice record={order} />

                            </div>


                            <p className="mt-3 text-sm text-gray-500">

                                {formatDate(order.createdAt)}

                            </p>


                            <div className="mt-5 flex items-center justify-between border-t pt-4">

                                <strong>

                                    {formatMoney(order.totalAmount)}

                                </strong>

                                <Link

                                    to={`/orders/${order.id}`}

                                    className="rounded-lg bg-indigo-600 px-4 py-2 text-white"
                                >

                                    ดูรายละเอียด

                                </Link>

                            </div>

                        </article>
                    ))}

                </div>
            )}


            {/* Pagination */}

            {!loading && !error && meta?.totalPages > 1 && (

                <div className="mt-8 flex items-center justify-center gap-4">

                    <button

                        disabled={page <= 1}

                        onClick={() => setPage(
                            (value) => value - 1,
                        )}

                        className="rounded border px-4 py-2 disabled:opacity-40"
                    >

                        ก่อนหน้า

                    </button>

                    <span>

                        {page} / {meta.totalPages}

                    </span>

                    <button

                        disabled={page >= meta.totalPages}

                        onClick={() => setPage(
                            (value) => value + 1,
                        )}

                        className="rounded border px-4 py-2 disabled:opacity-40"
                    >

                        ถัดไป

                    </button>

                </div>
            )}

        </main>
    );
}


// ========================================
// Order Detail Page
// ========================================

export function OrderDetail() {

    const { orderId } = useParams();

    const { user, authenticatedFetch } = useAuth();

    return (
        <OrderDetailContent
            key={`${user?.id}:${orderId}`}
            userId={user.id}
            orderId={orderId}
            authenticatedFetch={authenticatedFetch}
        />
    );
}


function OrderDetailContent({
    userId,
    orderId,
    authenticatedFetch,
}) {

    const [order, setOrder] = useState(null);

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useFinancialRefresh(setAttempt);

    const [cancelError, setCancelError] = useState('');

    const [cancelling, setCancelling] = useState(false);

    const [now, setNow] = useState(Date.now());

    const idempotencyKey = useRef(null);

    const mutationInProgress = useRef(false);


    // โหลดรายละเอียดคำสั่งซื้อ

    useEffect(() => {

        const controller = new AbortController();

        setLoading(true);
        setError('');

        getOrderDetail(

            authenticatedFetch,

            orderId,

            controller.signal,

        )
            .then((result) => {

                if (!controller.signal.aborted) {

                    setOrder(result.data);
                }
            })
            .catch((error) => {

                if (!controller.signal.aborted) {

                    setError(error.message);
                }
            })
            .finally(() => {

                if (!controller.signal.aborted) {

                    setLoading(false);
                }
            });

        return () => controller.abort();

    }, [authenticatedFetch, orderId, attempt]);


    const deadline = Date.parse(
        order?.paymentDueAt || '',
    );

    useEffect(() => {
        if (order?.status !== 'PENDING_PAYMENT' || !Number.isFinite(deadline)) return undefined;

        const timer = setInterval(() => {
            const currentTime = Date.now();
            setNow(currentTime);
            if (currentTime >= deadline) {
                clearInterval(timer);
                setAttempt(value => value + 1);
            }
        }, 1000);

        return () => {
            clearInterval(timer);
        };
    }, [order?.status, deadline]);

    const remainingSeconds = Number.isFinite(deadline)

        ? Math.max(
            0,
            Math.ceil((deadline - now) / 1000),
        )

        : 0;


    const minutes = Math.floor(
        remainingSeconds / 60,
    );

    const seconds = remainingSeconds % 60;

    const countdown =

        `${String(minutes).padStart(2, '0')}:` +

        String(seconds).padStart(2, '0');


    const displayStatus = order?.status === 'PENDING_PAYMENT' && remainingSeconds === 0
        ? 'EXPIRED'
        : order?.status;

    const canCancel =

        order?.canCancel !== false && !order?.paidAt && order?.status === 'PENDING_PAYMENT' &&

        remainingSeconds > 0;


    // Cancellation

    async function handleCancel() {

        if (
            !canCancel ||
            mutationInProgress.current
        ) return;

        const confirmed = window.confirm(

            'คุณต้องการยกเลิกคำสั่งซื้อนี้หรือไม่?',
        );

        if (!confirmed) return;

        mutationInProgress.current = true;

        setCancelling(true);
        setCancelError('');

        // ใช้ Key เดิมเมื่อ Retry Request แม้เปิดหน้าขึ้นมาใหม่
        const storageKey = `eventhub:cancel-ticket-order:${userId}:${orderId}`;
        if (!idempotencyKey.current) {
            try {
                idempotencyKey.current = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
                sessionStorage.setItem(storageKey, idempotencyKey.current);
            } catch {
                idempotencyKey.current ??= crypto.randomUUID();
            }
        }

        try {

            const result = await cancelOrder(

                authenticatedFetch,

                orderId,

                idempotencyKey.current,
            );

            setOrder(result.data);
            try {
                sessionStorage.removeItem(storageKey);
            } catch {
                // คำสั่งซื้อยกเลิกสำเร็จแล้ว แม้ browser ปิดการใช้ storage
            }

        } catch (error) {

            setCancelError(error.message);
            if (['RESERVATION_EXPIRED', 'INVALID_STATE'].includes(error.code)) {
                setAttempt(value => value + 1);
            }

        } finally {

            mutationInProgress.current = false;

            setCancelling(false);
        }
    }


    if (loading && !order) {

        return (

            <main className="p-12 text-center">

                กำลังโหลดรายละเอียดคำสั่งซื้อ...

            </main>
        );
    }


    if (error || !order) {

        return (

            <main className="p-12 text-center">

                <p className="text-red-600">

                    {error || 'ไม่พบคำสั่งซื้อ'}

                </p>

                <button type="button" className="eh-primary mt-4 mr-3" onClick={() => setAttempt(value => value + 1)}>
                    ลองอีกครั้ง
                </button>
                <Link
                    to="/orders"
                    className="mt-4 inline-block text-indigo-600"
                >

                    กลับไปหน้าประวัติ

                </Link>

            </main>
        );
    }


    return (

        <main className="mx-auto min-h-screen max-w-3xl px-6 py-10">

            <Link
                to="/orders"
                className="text-indigo-600"
            >

                ← กลับไปหน้าประวัติการสั่งซื้อ

            </Link>


            <h1 className="mt-6 text-3xl font-bold">

                รายละเอียดคำสั่งซื้อ

            </h1>


            <section className="mt-6 rounded-xl border bg-white p-6">

                <div className="flex flex-wrap items-center justify-between gap-3">

                    <div>

                        <p className="text-sm text-gray-500">

                            หมายเลขคำสั่งซื้อ

                        </p>

                        <strong>{order.orderNo}</strong>

                    </div>

                    <StatusBadge status={displayStatus} />
                    <AdmissionNotice record={order} />

                </div>


                <h2 className="mt-6 text-xl font-semibold">

                    {order.eventTitle ||
                        order.event?.title ||
                        `อีเวนต์ #${order.eventId}`}

                </h2>

                <Link to={`/orders?eventId=${encodeURIComponent(order.eventId)}`} className="text-sm text-indigo-700 underline">
                    ดูคำสั่งซื้อของอีเวนต์นี้
                </Link>

                <p className="mt-2 text-sm text-gray-500">

                    วันที่จอง: {formatDate(order.createdAt)}

                </p>


                <div className="mt-6 space-y-4 border-y py-5">

                    {order.items?.map((item) => (

                        <div

                            key={item.id}

                            className="flex justify-between gap-4"
                        >

                            <div>

                                <p className="font-medium">

                                    {item.ticketTypeName ||
                                        `ตั๋ว #${item.ticketTypeId}`}

                                </p>

                                <p className="text-sm text-gray-500">

                                    จำนวน {item.quantity} ใบ

                                </p>

                            </div>

                            <strong>

                                {formatMoney(item.subtotal)}

                            </strong>

                        </div>
                    ))}

                </div>


                <div className="mt-6 flex justify-between text-lg font-bold">

                    <span>ยอดรวม</span>

                    <span>

                        {formatMoney(order.totalAmount)}

                    </span>

                </div>

                {order.paymentStatus && (
                    <p className="mt-4 text-sm text-slate-600">
                        สถานะรายการชำระเงิน: {paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus}
                    </p>
                )}
            </section>


            {/* Pending Payment */}

            {displayStatus === 'PENDING_PAYMENT' && (

                <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-6">

                    <p className="text-center text-amber-700">

                        เวลาที่เหลือสำหรับชำระเงิน

                    </p>

                    <p className="mt-3 text-center text-4xl font-bold tabular-nums">

                        {countdown}

                    </p>

                    {!order.paymentSandboxEnabled && <p className="mt-4 text-center text-sm text-gray-600">

                        การชำระเงินค่าตั๋วปิดอยู่จนกว่าระบบ Sandbox จะพร้อมใช้งาน
                    </p>}


                    {canCancel && (

                        <button

                            disabled={cancelling}

                            onClick={handleCancel}

                            className="mt-6 w-full rounded-lg border border-red-500 px-4 py-3 text-red-600 disabled:opacity-40"
                        >

                            {cancelling

                                ? 'กำลังยกเลิก...'

                                : 'ยกเลิกคำสั่งซื้อ'}
                        </button>
                    )}


                    {cancelError && (

                        <p
                            role="alert"
                            className="mt-4 text-red-600"
                        >

                            {cancelError}

                        </p>
                    )}

                </section>
            )}

            {(order.paymentId || (order.paymentSandboxEnabled && order.eventStatus !== 'CANCELLED' && order.totalAmount > 0 && displayStatus === 'PENDING_PAYMENT')) && (
                <div className="mt-6 space-y-3">
                    <SandboxPayment kind="ticketOrderId" parentId={orderId} paymentId={order.paymentId} enabled={order.paymentSandboxEnabled}
                        live={order.eventStatus !== 'CANCELLED' && displayStatus === 'PENDING_PAYMENT'} refreshParent={setAttempt} />
                    {order.compensationPaymentIds?.map(paymentId => <SandboxPayment key={paymentId} kind="ticketOrderId" parentId={orderId}
                        paymentId={paymentId} enabled={order.paymentSandboxEnabled} readOnly />)}
                </div>
            )}


            {displayStatus === 'EXPIRED' && (
                <p className="mt-6 rounded-xl border bg-white p-6 text-slate-600">
                    เวลาถือสิทธิ์หมดลง หากยังเปิดขายและบัญชีมีสิทธิ์จอง คุณสามารถเลือกตั๋วที่ยังว่างได้
                </p>
            )}

            {/* Confirmed Order */}

            {order.status === 'CONFIRMED' && (

                <section className="mt-6 rounded-xl border border-green-200 bg-green-50 p-6">

                    <p className="font-semibold text-green-700">

                        คำสั่งซื้อได้รับการยืนยันแล้ว

                    </p>

                    <Link

                        to="/my-tickets"

                        className="mt-4 inline-block rounded-lg bg-green-600 px-5 py-3 text-white"
                    >

                        ดูตั๋วของฉัน

                    </Link>

                </section>
            )}


            {order.status === 'CANCELLED' && (

                <section className="mt-6 rounded-xl bg-gray-100 p-6">

                    <p>คำสั่งซื้อนี้ถูกยกเลิกแล้ว</p>

                    <p className="mt-2 text-sm text-gray-500">

                        {formatDate(order.cancelledAt)}

                    </p>

                </section>
            )}

        </main>
    );
}
