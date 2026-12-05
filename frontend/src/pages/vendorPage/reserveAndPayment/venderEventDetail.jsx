import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';

import { useAuth } from '../../../api/AuthProvider.jsx';
import { getEventDetail } from '../../../api/eventDetailApi.js';
import {
    cancelVendorApplication,
    createVendorApplication,
    createVendorPayment,
    getEventBooths,
    getMyVendorApplications,
    getPaymentStatus,
} from '../../../api/vendorBoothApi.js';

import '../../event-detail.css';

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
});

const moneyFormatter = new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
});

const eventStatusLabels = {
    PUBLISHED: 'เผยแพร่แล้ว',
    VENDOR_OPEN: 'เปิดรับร้านค้า',
    ONGOING: 'กำลังจัดงาน',
    COMPLETED: 'จบงานแล้ว',
    CANCELLED: 'ยกเลิกงานแล้ว',
};

const boothStatusLabels = {
    AVAILABLE: 'ว่าง',
    PAYMENT_HOLD: 'รอชำระเงิน',
    RESERVED_PENDING_REVIEW: 'รอผู้จัดอนุมัติ',
    RESERVED: 'จองแล้ว',
    REFUND_HOLD: 'รอคืนเงิน',
    UNAVAILABLE: 'ปิดจอง',
};

const boothStatusClasses = {
    AVAILABLE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    PAYMENT_HOLD: 'bg-amber-100 text-amber-800 border-amber-200',
    RESERVED_PENDING_REVIEW: 'bg-sky-100 text-sky-800 border-sky-200',
    RESERVED: 'bg-slate-200 text-slate-700 border-slate-300',
    REFUND_HOLD: 'bg-orange-100 text-orange-800 border-orange-200',
    UNAVAILABLE: 'bg-rose-100 text-rose-700 border-rose-200',
};

const applicationStatusLabels = {
    PENDING_PAYMENT: 'รอชำระเงิน',
    PAYMENT_EXPIRED: 'หมดเวลาชำระเงิน',
    PAID_PENDING_REVIEW: 'ชำระแล้ว รอผู้จัดตรวจสอบ',
    CONFIRMED: 'อนุมัติแล้ว',
    REJECTED: 'ไม่ผ่านการพิจารณา',
    CANCELLED: 'ยกเลิกแล้ว',
};

function formatCountdown(targetIso, nowMs) {
    if (!targetIso) return null;
    const diff = Date.parse(targetIso) - nowMs;
    if (Number.isNaN(diff) || diff <= 0) return '00:00';
    const totalSeconds = Math.floor(diff / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function isBoothBookingOpen(event) {
    const now = Date.now();
    if (!event) return false;
    if (!['VENDOR_OPEN', 'PUBLISHED'].includes(event.status)) return false;
    if (Date.parse(event.startAt) <= now) return false;
    if (event.boothBookingStartAt && Date.parse(event.boothBookingStartAt) > now) {
        return false;
    }
    if (event.boothBookingEndAt && Date.parse(event.boothBookingEndAt) <= now) {
        return false;
    }
    return true;
}

// ========================================
// ร้านค้าและสินค้าภายในงาน (เหมือน event-detail.jsx)
// ========================================
function EventShops({ shops }) {
    return (
        <section aria-labelledby="event-shops-title">
            <h2 id="event-shops-title">ร้านค้าภายในงาน</h2>

            {!shops.length && (
                <p>ยังไม่มีรายชื่อร้านค้าที่ได้รับการยืนยัน</p>
            )}

            <div className="ed-grid ed-shop-grid">
                {shops.map((shop) => (
                    <article
                        key={`${shop.id}-${shop.boothCode}`}
                        className="ed-card ed-shop-card"
                    >
                        <div className="flex items-center gap-3">
                            {shop.logoUrl && (
                                <img
                                    src={shop.logoUrl}
                                    alt=""
                                    className="h-12 w-12 rounded-full object-cover"
                                />
                            )}
                            <div>
                                <h3>{shop.shopName}</h3>
                                <p className="text-sm">บูธ {shop.boothCode}</p>
                            </div>
                        </div>

                        {shop.shopDescription && (
                            <p className="my-3">{shop.shopDescription}</p>
                        )}

                        <details className="ed-shop-dropdown">
                            <summary className="ed-shop-toggle">
                                ดูสินค้าของร้านนี้
                                <svg
                                    className="ed-shop-chevron"
                                    width="20"
                                    height="20"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    aria-hidden="true"
                                >
                                    <path d="m6 9 6 6 6-6" />
                                </svg>
                            </summary>

                            <div className="ed-shop-products">
                                {!shop.products.length && (
                                    <p>ร้านนี้ยังไม่มีสินค้าที่เปิดแสดง</p>
                                )}

                                <ul className="ed-product-grid">
                                    {shop.products.map((p) => (
                                        <li key={p.id} className="ed-product-card">
                                            {p.imageUrl && (
                                                <img
                                                    src={p.imageUrl}
                                                    alt=""
                                                    loading="lazy"
                                                    className="ed-product-image"
                                                />
                                            )}
                                            <div className="ed-product-info">
                                                <h4>{p.name}</h4>
                                                <p className="ed-product-price">
                                                    {p.price == null
                                                        ? 'สอบถามราคาที่ร้าน'
                                                        : moneyFormatter.format(p.price)}
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </details>
                    </article>
                ))}
            </div>
        </section>
    );
}

// ========================================
// ส่วนชำระเงิน PromptPay QR (ตาม api-contract.md)
// ========================================
function VendorPaymentPanel({
    application,
    payment,
    paymentLoading,
    paymentError,
    actionBusy,
    onRetryCreatePayment,
    onRefreshStatus,
    onCancelApplication,
}) {
    const [nowMs, setNowMs] = useState(() => Date.now());
    const countdown = formatCountdown(
        payment?.qrExpiresAt || application.paymentDueAt,
        nowMs,
    );

    useEffect(() => {
        if (application.status !== 'PENDING_PAYMENT') return undefined;
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [application.status]);

    const isPaid =
        payment?.status === 'PAID' ||
        application.status === 'PAID_PENDING_REVIEW' ||
        application.status === 'CONFIRMED';

    const isExpired =
        payment?.status === 'EXPIRED' ||
        application.status === 'PAYMENT_EXPIRED' ||
        countdown === '00:00';

    return (
        <section
            id="vendor-payment-section"
            className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-6"
            aria-labelledby="vendor-payment-title"
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 id="vendor-payment-title" className="text-xl font-bold text-slate-900">
                        การชำระเงินค่าบูธ {application.boothCode}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                        ร้าน {application.shopName} · สถานะใบสมัคร:{' '}
                        <span className="font-semibold text-indigo-900">
                            {applicationStatusLabels[application.status] || application.status}
                        </span>
                    </p>
                </div>

                <div className="text-right">
                    <p className="text-xs text-slate-500">ยอดที่ต้องชำระ</p>
                    <p className="text-2xl font-bold text-indigo-700">
                        {moneyFormatter.format(application.amount)}
                    </p>
                </div>
            </div>

            {isPaid && (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                    <p className="font-semibold">
                        ชำระเงินสำเร็จแล้ว!
                    </p>
                    <p className="mt-1 text-sm">
                        ใบสมัครจองบูธ {application.boothCode} ถูกส่งให้ผู้จัดงานตรวจสอบแล้ว
                        สามารถติดตามผลการอนุมัติได้ที่หน้ารายการจองของคุณ
                    </p>
                    <Link
                        to={`/vendors/${application.vendorProfileId}/reservation`}
                        className="eh-primary mt-4 inline-flex"
                    >
                        ดูรายการจองของฉัน
                    </Link>
                </div>
            )}

            {!isPaid && isExpired && (
                <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
                    <p className="font-semibold">หมดเวลาการชำระเงิน</p>
                    <p className="mt-1 text-sm">
                        รายการถือบูธหมดอายุแล้ว บูธจะถูกปล่อยกลับเป็นสถานะว่าง สามารถเลือกจองบูธใหม่ได้
                    </p>
                </div>
            )}

            {!isPaid && !isExpired && (
                <div className="mt-5 grid gap-6 md:grid-cols-[auto,1fr] md:items-center">
                    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4">
                        {paymentLoading && !payment && (
                            <p className="py-10 text-sm text-slate-500">
                                กำลังสร้าง PromptPay QR...
                            </p>
                        )}

                        {payment?.qrPayload && (
                            <>
                                <QRCodeSVG
                                    value={payment.qrPayload}
                                    size={180}
                                    level="M"
                                />
                                <p className="mt-2 text-xs font-medium text-slate-500">
                                    PromptPay QR · {payment.paymentNo}
                                </p>
                            </>
                        )}

                        {!paymentLoading && !payment?.qrPayload && (
                            <div className="py-6 text-center">
                                <p className="text-sm text-slate-600">
                                    ยังไม่ได้รับ QR สำหรับชำระเงิน
                                </p>
                                <button
                                    type="button"
                                    onClick={onRetryCreatePayment}
                                    className="eh-primary mt-3"
                                >
                                    ขอ QR ชำระเงินอีกครั้ง
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="space-y-3 text-sm text-slate-700">
                        {countdown && (
                            <p className="text-base">
                                กรุณาชำระเงินภายใน{' '}
                                <span className="font-mono text-lg font-bold text-amber-700">
                                    {countdown}
                                </span>{' '}
                                นาที
                            </p>
                        )}

                        {application.paymentDueAt && (
                            <p>
                                ครบกำหนด:{' '}
                                {dateFormatter.format(new Date(application.paymentDueAt))}
                            </p>
                        )}

                        <p className="text-slate-600">
                            ระบบจะตรวจสอบสถานะการชำระเงินอัตโนมัติทุก 4 วินาที
                            หลังชำระเงินสำเร็จ บูธจะเปลี่ยนเป็นสถานะรอผู้จัดงานตรวจสอบ
                        </p>

                        {paymentError && (
                            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">
                                {paymentError}
                            </p>
                        )}

                        <div className="flex flex-wrap gap-3 pt-2">
                            {payment && (
                                <button
                                    type="button"
                                    onClick={onRefreshStatus}
                                    disabled={actionBusy}
                                    className="rounded-xl border border-indigo-300 bg-white px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                                >
                                    ตรวจสอบสถานะการชำระเงิน
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={onCancelApplication}
                                disabled={actionBusy}
                                className="rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                                ยกเลิกการจองบูธ
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}

// ========================================
// ส่วนเลือกบูธและส่งคำขอจองบูธ
// ========================================
function BoothBookingSection({
    event,
    booths,
    boothsLoading,
    boothsError,
    onReloadBooths,
    myApplications,
    user,
    authenticatedFetch,
}) {
    const [zoneFilter, setZoneFilter] = useState('ALL');
    const [onlyAvailable, setOnlyAvailable] = useState(false);
    const [selectedBoothId, setSelectedBoothId] = useState(null);
    const [applicationMessage, setApplicationMessage] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [activeApp, setActiveApp] = useState(null);
    const [payment, setPayment] = useState(null);
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [paymentError, setPaymentError] = useState('');
    const [actionBusy, setActionBusy] = useState(false);

    // เก็บ Idempotency-Key ต่อความตั้งใจกด 1 ครั้ง (สำหรับ retry หาก network หลุด)
    const applyKeyRef = useRef(null);
    const paymentKeyRef = useRef(null);
    const cancelKeyRef = useRef(null);

    // ถ้ามีใบสมัครที่กำลังรอชำระเงินของงานนี้อยู่แล้ว ให้แสดงขึ้นมาอัตโนมัติ
    useEffect(() => {
        if (activeApp) return;
        const pending = myApplications.find(
            (app) => app.status === 'PENDING_PAYMENT' && app.paymentDueAt,
        );
        if (pending) {
            setActiveApp(pending);
        }
    }, [myApplications, activeApp]);

    // สร้างหรือดึง Payment เมื่อมี activeApp ที่เป็น PENDING_PAYMENT
    const ensurePaymentForApplication = useCallback(async (app) => {
        if (!app || app.status !== 'PENDING_PAYMENT') return;
        setPaymentLoading(true);
        setPaymentError('');
        try {
            if (!paymentKeyRef.current) {
                paymentKeyRef.current = crypto.randomUUID();
            }
            const createdOrExisting = await createVendorPayment(authenticatedFetch, {
                vendorApplicationId: app.id,
                idempotencyKey: paymentKeyRef.current,
            });
            paymentKeyRef.current = null;
            setPayment(createdOrExisting);
        } catch (err) {
            setPaymentError(err.message || 'ไม่สามารถสร้างรายการชำระเงินได้');
        } finally {
            setPaymentLoading(false);
        }
    }, [authenticatedFetch]);

    useEffect(() => {
        if (
            activeApp &&
            activeApp.status === 'PENDING_PAYMENT' &&
            (!payment || payment.vendorApplicationId !== activeApp.id)
        ) {
            ensurePaymentForApplication(activeApp);
        }
    }, [activeApp, payment, ensurePaymentForApplication]);

    // Poll สถานะ Payment ทุก 4 วินาที ตาม api-contract.md
    useEffect(() => {
        if (!payment?.id || payment.status !== 'PENDING') return undefined;

        const controller = new AbortController();
        const intervalId = setInterval(async () => {
            try {
                const latest = await getPaymentStatus(
                    authenticatedFetch,
                    payment.id,
                    controller.signal,
                );
                setPayment(latest);
                if (latest.status === 'PAID') {
                    setActiveApp((prev) =>
                        prev ? { ...prev, status: 'PAID_PENDING_REVIEW' } : prev,
                    );
                    onReloadBooths();
                } else if (latest.status === 'EXPIRED') {
                    setActiveApp((prev) =>
                        prev ? { ...prev, status: 'PAYMENT_EXPIRED', paymentDueAt: null } : prev,
                    );
                    onReloadBooths();
                }
            } catch {
                // เงียบไว้และรอ poll รอบถัดไป
            }
        }, 4000);

        return () => {
            controller.abort();
            clearInterval(intervalId);
        };
    }, [payment?.id, payment?.status, authenticatedFetch, onReloadBooths]);

    const zones = useMemo(() => {
        const map = new Map();
        for (const booth of booths) {
            if (booth.zone) {
                map.set(booth.zone.id, booth.zone.name);
            }
        }
        return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
    }, [booths]);

    const filteredBooths = useMemo(() => {
        return booths.filter((booth) => {
            if (zoneFilter !== 'ALL' && booth.zone?.id !== zoneFilter) {
                return false;
            }
            if (onlyAvailable && booth.status !== 'AVAILABLE') {
                return false;
            }
            return true;
        });
    }, [booths, zoneFilter, onlyAvailable]);

    const selectedBooth = useMemo(
        () => booths.find((b) => b.id === selectedBoothId) || null,
        [booths, selectedBoothId],
    );

    const bookingOpen = isBoothBookingOpen(event);
    const isVendor = user?.role === 'VENDOR';

    async function handleBookBooth(e) {
        e.preventDefault();
        if (!selectedBooth || submitting) return;

        setSubmitError('');
        setSubmitting(true);

        if (!applyKeyRef.current) {
            applyKeyRef.current = crypto.randomUUID();
        }

        try {
            const createdApp = await createVendorApplication(authenticatedFetch, {
                eventId: event.id,
                boothId: selectedBooth.id,
                applicationMessage,
                idempotencyKey: applyKeyRef.current,
            });

            applyKeyRef.current = null;
            setActiveApp(createdApp);
            setPayment(null);
            setSelectedBoothId(null);
            setApplicationMessage('');
            onReloadBooths();

            setTimeout(() => {
                document
                    .getElementById('vendor-payment-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        } catch (err) {
            if (err.code !== 'REQUEST_IN_PROGRESS') {
                applyKeyRef.current = null;
            }
            setSubmitError(err.message || 'จองบูธไม่สำเร็จ');
            if (err.code === 'BOOTH_UNAVAILABLE') {
                onReloadBooths();
            }
        } finally {
            setSubmitting(false);
        }
    }

    async function handleRefreshStatus() {
        if (!payment?.id || actionBusy) return;
        setActionBusy(true);
        setPaymentError('');
        try {
            const latest = await getPaymentStatus(authenticatedFetch, payment.id);
            setPayment(latest);
            if (latest.status === 'PAID') {
                setActiveApp((prev) =>
                    prev ? { ...prev, status: 'PAID_PENDING_REVIEW' } : prev,
                );
                onReloadBooths();
            }
        } catch (err) {
            setPaymentError(err.message || 'ตรวจสอบสถานะไม่สำเร็จ');
        } finally {
            setActionBusy(false);
        }
    }

    async function handleCancelApplication() {
        if (!activeApp?.id || actionBusy) return;
        setActionBusy(true);
        setPaymentError('');

        if (!cancelKeyRef.current) {
            cancelKeyRef.current = crypto.randomUUID();
        }

        try {
            const cancelled = await cancelVendorApplication(
                authenticatedFetch,
                activeApp.id,
                cancelKeyRef.current,
            );
            cancelKeyRef.current = null;
            setActiveApp(cancelled);
            setPayment(null);
            onReloadBooths();
        } catch (err) {
            if (err.code !== 'REQUEST_IN_PROGRESS') {
                cancelKeyRef.current = null;
            }
            setPaymentError(err.message || 'ยกเลิกการจองไม่สำเร็จ');
        } finally {
            setActionBusy(false);
        }
    }

    return (
        <section aria-labelledby="vendor-booths-title" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h2 id="vendor-booths-title">เลือกบูธสำหรับร้านค้า</h2>
                    <p className="text-sm text-slate-600">
                        เลือกบูธที่สถานะว่างจากรายการด้านล่าง (อ้างอิงตำแหน่งจากแผนผังงานด้านบน)
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {zones.length > 0 && (
                        <select
                            aria-label="กรองตามโซน"
                            value={zoneFilter}
                            onChange={(e) => setZoneFilter(e.target.value)}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                            <option value="ALL">ทุกโซน</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                        <input
                            type="checkbox"
                            checked={onlyAvailable}
                            onChange={(e) => setOnlyAvailable(e.target.checked)}
                            className="h-4 w-4 accent-indigo-600"
                        />
                        แสดงเฉพาะบูธว่าง
                    </label>
                </div>
            </div>

            {activeApp && (
                <VendorPaymentPanel
                    application={activeApp}
                    payment={payment}
                    paymentLoading={paymentLoading}
                    paymentError={paymentError}
                    actionBusy={actionBusy}
                    onRetryCreatePayment={() => ensurePaymentForApplication(activeApp)}
                    onRefreshStatus={handleRefreshStatus}
                    onCancelApplication={handleCancelApplication}
                />
            )}

            {!bookingOpen && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    ขณะนี้อีเวนต์ไม่ได้อยู่ในช่วงเปิดรับจองบูธ
                </div>
            )}

            {boothsLoading && (
                <p role="status" className="text-slate-600">
                    กำลังโหลดรายการบูธจากฐานข้อมูล…
                </p>
            )}

            {boothsError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
                    <p>{boothsError}</p>
                    <button
                        type="button"
                        onClick={onReloadBooths}
                        className="mt-2 text-sm font-semibold underline"
                    >
                        ลองโหลดใหม่
                    </button>
                </div>
            )}

            {!boothsLoading && !boothsError && filteredBooths.length === 0 && (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-slate-600">
                    ไม่พบบูธที่ตรงตามเงื่อนไข
                </p>
            )}

            {!boothsLoading && !boothsError && filteredBooths.length > 0 && (
                <div className="ed-grid">
                    {filteredBooths.map((booth) => {
                        const isAvailable =
                            booth.status === 'AVAILABLE' &&
                            booth.boothType.price > 0;
                        const canSelect = isVendor && bookingOpen && isAvailable;
                        const isSelected = selectedBoothId === booth.id;

                        return (
                            <article
                                key={booth.id}
                                className={`ed-card flex flex-col justify-between transition ${
                                    isSelected
                                        ? 'border-indigo-600 ring-2 ring-indigo-500/30'
                                        : ''
                                } ${!isAvailable ? 'opacity-75' : ''}`}
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <h3 className="text-lg font-bold">
                                                บูธ {booth.boothCode}
                                            </h3>
                                            {booth.boothName && (
                                                <p className="text-sm text-slate-600">
                                                    {booth.boothName}
                                                </p>
                                            )}
                                        </div>

                                        <span
                                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                                boothStatusClasses[booth.status] ||
                                                'bg-slate-100 text-slate-700'
                                            }`}
                                        >
                                            {boothStatusLabels[booth.status] || booth.status}
                                        </span>
                                    </div>

                                    <div className="mt-3 space-y-1 text-sm text-slate-600">
                                        {booth.zone && <p>โซน: {booth.zone.name}</p>}
                                        <p>ประเภท: {booth.boothType.name}</p>
                                        {booth.boothType.widthM != null &&
                                            booth.boothType.depthM != null && (
                                            <p>
                                                ขนาด: {booth.boothType.widthM} ×{' '}
                                                {booth.boothType.depthM} ม.
                                            </p>
                                        )}
                                        {booth.vendor && (
                                            <p className="font-medium text-slate-800">
                                                ร้านค้า: {booth.vendor.shopName}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                                    <span className="text-lg font-bold text-indigo-700">
                                        {moneyFormatter.format(booth.boothType.price)}
                                    </span>

                                    {canSelect && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedBoothId(
                                                    isSelected ? null : booth.id,
                                                );
                                                setSubmitError('');
                                            }}
                                            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                                                isSelected
                                                    ? 'bg-indigo-700 text-white'
                                                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                            }`}
                                        >
                                            {isSelected ? 'เลือกอยู่' : 'เลือกบูธนี้'}
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {/* ฟอร์มยืนยันการเลือกบูธและไปหน้าชำระเงิน */}
            {selectedBooth && isVendor && bookingOpen && (
                <form
                    onSubmit={handleBookBooth}
                    className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm"
                >
                    <h3 className="text-lg font-bold text-slate-900">
                        ยืนยันการจองบูธ {selectedBooth.boothCode}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">
                        {selectedBooth.boothType.name}
                        {selectedBooth.zone ? ` · ${selectedBooth.zone.name}` : ''} · ราคา{' '}
                        <span className="font-semibold text-indigo-700">
                            {moneyFormatter.format(selectedBooth.boothType.price)}
                        </span>
                    </p>

                    <div className="mt-4">
                        <label
                            htmlFor="application-message"
                            className="block text-sm font-medium text-slate-700"
                        >
                            ข้อความถึงผู้จัดงาน / รายละเอียดสินค้าที่จะนำมาขาย (ไม่บังคับ)
                        </label>
                        <textarea
                            id="application-message"
                            rows={3}
                            maxLength={5000}
                            value={applicationMessage}
                            onChange={(e) => setApplicationMessage(e.target.value)}
                            placeholder="เช่น ร้านขายกาแฟและเบเกอรี่โฮมเมด"
                            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                    </div>

                    {submitError && (
                        <p
                            role="alert"
                            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700"
                        >
                            {submitError}
                        </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="eh-primary disabled:opacity-50"
                        >
                            {submitting
                                ? 'กำลังจองบูธและเตรียมชำระเงิน...'
                                : 'จองบูธและไปชำระเงิน'}
                        </button>

                        <button
                            type="button"
                            onClick={() => setSelectedBoothId(null)}
                            disabled={submitting}
                            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                            ยกเลิก
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
}

// ========================================
// รายละเอียดอีเวนต์ (โครงสร้างคล้าย event-detail.jsx)
// ========================================
function VendorDetails({
    event: e,
    booths,
    boothsLoading,
    boothsError,
    onReloadBooths,
    myApplications,
    user,
    authenticatedFetch,
}) {
    const address = [e.addressLine, e.district, e.province, e.postalCode]
        .filter(Boolean)
        .join(' ');

    return (
        <>
            <header className="ed-header">
                {e.coverImageUrl && (
                    <img src={e.coverImageUrl} alt="" className="ed-cover" />
                )}

                <div className="flex items-center justify-between gap-4">
                    <h1>{e.title}</h1>
                </div>

                <p className="font-semibold">
                    {eventStatusLabels[e.status] || e.status} ·{' '}
                    {e.categories.map((c) => c.name).join(' · ')}
                </p>

                <p>จัดโดย {e.organizer.organizationName}</p>
            </header>

            <section className="ed-grid" aria-label="ข้อมูลการจัดงาน">
                <div className="ed-card">
                    <h2>วันและเวลา</h2>
                    <p>
                        เริ่ม{' '}
                        <time dateTime={e.startAt}>
                            {dateFormatter.format(new Date(e.startAt))}
                        </time>
                    </p>
                    <p>
                        จบ{' '}
                        <time dateTime={e.endAt}>
                            {dateFormatter.format(new Date(e.endAt))}
                        </time>
                    </p>
                    <small>เวลาประเทศไทย</small>
                </div>

                <div className="ed-card">
                    <h2>สถานที่</h2>
                    <p>{e.venueName || 'รอประกาศสถานที่'}</p>
                    {address && <p>{address}</p>}
                </div>
            </section>

            {(e.boothBookingStartAt || e.boothBookingEndAt || e.allowedVendorCategories?.length > 0) && (
                <section className="ed-card space-y-2" aria-label="เงื่อนไขการจองบูธ">
                    <h2>ข้อมูลการเปิดรับร้านค้า</h2>
                    {e.boothBookingStartAt && (
                        <p className="text-sm text-slate-700">
                            เปิดจองตั้งแต่ {dateFormatter.format(new Date(e.boothBookingStartAt))}
                        </p>
                    )}
                    {e.boothBookingEndAt && (
                        <p className="text-sm text-slate-700">
                            ปิดรับจอง {dateFormatter.format(new Date(e.boothBookingEndAt))}
                        </p>
                    )}
                    {e.allowedVendorCategories?.length > 0 && (
                        <p className="text-sm text-slate-700">
                            หมวดหมู่ร้านค้าที่เปิดรับ:{' '}
                            {e.allowedVendorCategories.map((c) => c.name).join(', ')}
                        </p>
                    )}
                </section>
            )}

            {(e.description || e.shortDescription) && (
                <section>
                    <h2>เกี่ยวกับงาน</h2>
                    <p className="whitespace-pre-line">
                        {e.description || e.shortDescription}
                    </p>
                </section>
            )}

            {e.images.length > 0 && (
                <section>
                    <h2>ภาพบรรยากาศ</h2>
                    <div className="ed-grid">
                        {e.images.map((i) => (
                            <img
                                key={i.id}
                                src={i.imageUrl}
                                loading="lazy"
                                alt={i.altText || ''}
                                className="w-full rounded-xl"
                            />
                        ))}
                    </div>
                </section>
            )}

            {e.floorPlanImageUrl && (
                <section>
                    <h2>แผนผังงาน</h2>
                    <img
                        src={e.floorPlanImageUrl}
                        loading="lazy"
                        alt={`แผนผัง ${e.title}`}
                        className="w-full rounded-xl"
                    />
                </section>
            )}

            <BoothBookingSection
                event={e}
                booths={booths}
                boothsLoading={boothsLoading}
                boothsError={boothsError}
                onReloadBooths={onReloadBooths}
                myApplications={myApplications}
                user={user}
                authenticatedFetch={authenticatedFetch}
            />

            <EventShops shops={e.shops} />
        </>
    );
}

// ========================================
// โหลดข้อมูลจริงจาก API
// ========================================
function VendorDetailPage({ slug }) {
    const { user, authenticatedFetch } = useAuth();
    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);

    const [booths, setBooths] = useState([]);
    const [boothsLoading, setBoothsLoading] = useState(false);
    const [boothsError, setBoothsError] = useState('');
    const [boothReloadTick, setBoothReloadTick] = useState(0);

    const [myApplications, setMyApplications] = useState([]);

    useEffect(() => {
        const controller = new AbortController();

        getEventDetail(slug, controller.signal).then(
            (event) => {
                if (!controller.signal.aborted) {
                    setResult({ event });
                }
            },
            () => {
                if (!controller.signal.aborted) {
                    setResult({ error: true });
                }
            },
        );

        return () => controller.abort();
    }, [slug, attempt]);

    const eventId = result?.event?.id;

    useEffect(() => {
        if (!eventId) return undefined;
        const controller = new AbortController();
        setBoothsLoading(true);
        setBoothsError('');

        getEventBooths(eventId, {
            page: 1,
            pageSize: 100,
            signal: controller.signal,
        })
            .then((res) => {
                if (!controller.signal.aborted) {
                    setBooths(res.data);
                }
            })
            .catch((err) => {
                if (!controller.signal.aborted) {
                    setBoothsError(err.message || 'โหลดรายการบูธไม่สำเร็จ');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setBoothsLoading(false);
                }
            });

        return () => controller.abort();
    }, [eventId, boothReloadTick]);

    useEffect(() => {
        if (!eventId || user?.role !== 'VENDOR') return undefined;
        const controller = new AbortController();

        getMyVendorApplications(authenticatedFetch, {
            eventId,
            signal: controller.signal,
        })
            .then((res) => {
                if (!controller.signal.aborted) {
                    setMyApplications(res.data);
                }
            })
            .catch(() => {
                // ignore if unable to fetch existing applications
            });

        return () => controller.abort();
    }, [eventId, user?.role, authenticatedFetch, boothReloadTick]);

    const handleReloadBooths = useCallback(() => {
        setBoothReloadTick((n) => n + 1);
    }, []);

    return (
        <article className="ed-page">
            <Link className="ed-back" to="/vendor-search-event">
                ← กลับไปค้นหาอีเวนต์
            </Link>

            {!result && <p role="status">กำลังโหลดรายละเอียดอีเวนต์…</p>}

            {result?.error && (
                <div>
                    <p role="alert">โหลดรายละเอียดอีเวนต์ไม่สำเร็จ</p>
                    <button
                        className="eh-primary mt-4"
                        type="button"
                        onClick={() => {
                            setResult(null);
                            setAttempt((n) => n + 1);
                        }}
                    >
                        ลองอีกครั้ง
                    </button>
                </div>
            )}

            {result?.event === null && <h1>ไม่พบอีเวนต์</h1>}

            {result?.event && (
                <VendorDetails
                    event={result.event}
                    booths={booths}
                    boothsLoading={boothsLoading}
                    boothsError={boothsError}
                    onReloadBooths={handleReloadBooths}
                    myApplications={myApplications}
                    user={user}
                    authenticatedFetch={authenticatedFetch}
                />
            )}
        </article>
    );
}

export default function VenderEventDetail() {
    const { slug } = useParams();
    return <VendorDetailPage key={slug} slug={slug} />;
}
