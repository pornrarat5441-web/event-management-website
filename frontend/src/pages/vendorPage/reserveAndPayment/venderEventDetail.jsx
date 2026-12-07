import { categoryLabel } from '../../../components/categoryLabel.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { useAuth } from '../../../api/AuthProvider.jsx';
import { getEventDetail } from '../../../api/eventDetailApi.js';
import {
    createVendorApplication,
    getEventBooths,
} from '../../../api/vendorBoothApi.js';

import { readReservationRequest, requestRetentionMs, saveReservationRequest } from '../vendorReservationStorage.js';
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
// ส่วนเลือกบูธและส่งคำขอจองบูธ
// ========================================
function BoothBookingSection({
    event,
    booths,
    boothsLoading,
    boothsError,
    boothControls,
    onReloadBooths,
    user,
    authenticatedFetch,
}) {
    const [selectedBoothId, setSelectedBoothId] = useState(null);
    const [applicationMessage, setApplicationMessage] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const navigate = useNavigate();
    const key = `eventhub:vendor-book:${user.id}:${event.id}`;
    const [pending, setPending] = useState(() => readReservationRequest(key));
    const inFlight = useRef(false);

    function retain(request) {
        setPending(request);
        saveReservationRequest(key, request);
    }

    const { filters, zones, totalPages, change } = boothControls;
    const selectedBooth = booths.find(booth => booth.id === selectedBoothId) ?? null;

    function updateFilter(values) {
        change(values);
        setSelectedBoothId(null);
        setSubmitError('');
    }

    const bookingBlockedBy = boothControls.vendorBooking
        ? boothControls.vendorBooking.blockedBy
        : event.vendorBooking?.blockedBy;
    const bookingOpen = bookingBlockedBy === null;
    const isVendor = user?.role === 'VENDOR';

    async function handleBookBooth(e) {
        e.preventDefault();
        if (inFlight.current || (!pending && !selectedBooth?.canBook)) return;
        const age = pending ? Date.now() - pending.createdAt : 0;
        if (pending && (!Number.isFinite(age) || age < 0 || age >= requestRetentionMs)) {
            const profileId = pending.profileId;
            retain(null);
            setSubmitError('หมดเวลาตรวจสอบคำขอเดิม กรุณาดูประวัติการจองก่อนเริ่มใหม่');
            if (profileId) navigate(`/vendors/${profileId}/history?eventId=${event.id}`);
            return;
        }

        const request = pending ?? {
            eventId: event.id, boothId: selectedBooth.id, applicationMessage: applicationMessage.trim(),
            idempotencyKey: crypto.randomUUID(), createdAt: Date.now(),
        };
        inFlight.current = true;
        setSubmitError('');
        setSubmitting(true);
        retain(request);
        try {
            const app = await createVendorApplication(authenticatedFetch, request);
            retain(null);
            navigate(`/vendors/${app.vendorProfileId}/reservation?applicationId=${app.id}`);
        } catch (err) {
            if ([400, 403, 404, 415, 422].includes(err.status)
                || (err.status === 409 && err.code !== 'REQUEST_IN_PROGRESS')) {
                retain(null);
            }
            setSubmitError(err.message || 'จองบูธไม่สำเร็จ');
            if (['BOOTH_UNAVAILABLE', 'BOOKING_NOT_OPEN', 'VENDOR_CATEGORY_NOT_ALLOWED'].includes(err.code)) onReloadBooths();
        } finally {
            inFlight.current = false;
            setSubmitting(false);
        }
    }

    return (
        <section aria-labelledby="vendor-booths-title" className="space-y-6 rounded-2xl border border-[#E2E1EF] bg-[#FAFAFF] p-4 sm:p-6">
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
                            value={filters.zoneId}
                            onChange={(e) => updateFilter({ zoneId: e.target.value, page: 1 })}
                            className="rounded-xl border border-[#DCDCED] bg-white px-3 py-2 text-sm focus:border-[#373785] focus:outline-none focus:ring-2 focus:ring-[#A99DD0]/40"
                        >
                            <option value="">ทุกโซน</option>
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
                            checked={filters.bookableForMe}
                            onChange={(e) => updateFilter({ bookableForMe: e.target.checked, page: 1 })}
                            className="h-4 w-4 accent-[#373785]"
                        />
                        แสดงเฉพาะบูธที่จองได้
                    </label>
                </div>
            </div>

            {pending && (
                <form onSubmit={handleBookBooth} className="space-y-3 rounded-xl border bg-white p-4">
                    <p>มีคำขอจองบูธที่ยังต้องตรวจสอบผล</p>
                    <button type="submit" disabled={submitting} className="eh-primary">ตรวจสอบผลการจองเดิม</button>
                </form>
            )}
            {submitError && <p role="alert" className="text-red-700">{submitError}</p>}

            {!bookingOpen && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    {bookingBlockedBy === 'VENDOR_CATEGORY_NOT_ALLOWED'
                        ? 'หมวดหมู่ร้านค้าของคุณไม่ตรงกับหมวดหมู่ที่อีเวนต์เปิดรับ'
                        : 'ขณะนี้อีเวนต์ไม่ได้อยู่ในช่วงเปิดรับจองบูธ'}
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

            {!boothsLoading && !boothsError && booths.length === 0 && (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-slate-600">
                    ไม่พบบูธที่ตรงตามเงื่อนไข
                </p>
            )}

            {!boothsLoading && !boothsError && booths.length > 0 && (
                <div className="ed-grid">
                    {booths.map((booth) => {
                        const isAvailable = booth.canBook;
                        const canSelect = isVendor && bookingOpen && isAvailable && !pending;
                        const isSelected = selectedBoothId === booth.id;

                        return (
                            <article
                                key={booth.id}
                                className={`ed-card flex min-w-0 flex-col justify-between transition ${
                                    isSelected
                                        ? 'border-[#373785] ring-2 ring-[#A99DD0]/50'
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
                                    <span className="text-lg font-bold tabular-nums text-[#373785]">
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
                                                    ? 'bg-[#373785] text-white'
                                                    : 'bg-[#EEEBF8] text-[#373785] hover:bg-[#E2DDF4]'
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

            {!boothsLoading && (filters.page > 1 || filters.page < totalPages) && (
                <nav aria-label="แบ่งหน้าบูธ" className="flex items-center gap-4">
                    <button type="button" className="underline" disabled={filters.page === 1}
                        onClick={() => updateFilter({ page: filters.page - 1 })}>ก่อนหน้า</button>
                    <span>หน้า {filters.page}</span>
                    <button type="button" className="underline" disabled={filters.page >= totalPages}
                        onClick={() => updateFilter({ page: filters.page + 1 })}>ถัดไป</button>
                </nav>
            )}

            {/* ฟอร์มยืนยันการเลือกบูธ */}
            {!pending && selectedBooth?.canBook && isVendor && bookingOpen && (
                <form
                    onSubmit={handleBookBooth}
                    className="rounded-2xl border border-[#DCDCED] bg-white p-5 shadow-sm sm:p-6"
                >
                    <h3 className="text-lg font-bold text-slate-900">
                        ยืนยันการจองบูธ {selectedBooth.boothCode}
                    </h3>
                    <p className="mt-1 text-sm text-amber-800">
                        การชำระเงินปิดชั่วคราว บูธจะถูกถือไว้ตามเวลาที่ระบบกำหนด
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                        {selectedBooth.boothType.name}
                        {selectedBooth.zone ? ` · ${selectedBooth.zone.name}` : ''} · ราคา{' '}
                        <span className="font-semibold text-[#373785]">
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
                            className="mt-1.5 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] px-3.5 py-2.5 text-sm focus:border-[#373785] focus:outline-none focus:ring-2 focus:ring-[#A99DD0]/40"
                        />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="eh-primary disabled:opacity-50"
                        >
                            {submitting
                                ? 'กำลังส่งใบสมัคร...'
                                : 'ส่งใบสมัครและถือบูธ'}
                        </button>

                        <button
                            type="button"
                            onClick={() => setSelectedBoothId(null)}
                            disabled={submitting}
                            className="rounded-full border border-[#DCDCED] px-4 py-2.5 text-sm font-medium text-[#373785] hover:bg-[#EEEBF8]"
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
    boothControls,
    onReloadBooths,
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
                    {e.categories.map(category => categoryLabel(category.name)).join(' · ')}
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
                <section className="ed-card space-y-2 border-[#E2E1EF]" aria-label="เงื่อนไขการจองบูธ">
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
                            {e.allowedVendorCategories.map(category => categoryLabel(category.name)).join(', ')}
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
                boothControls={boothControls}
                onReloadBooths={onReloadBooths}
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

    const [boothResult, setBoothResult] = useState(null);
    const [filters, setFilters] = useState({ page: 1, zoneId: '', bookableForMe: false });
    const [boothsLoading, setBoothsLoading] = useState(false);
    const [boothsError, setBoothsError] = useState('');
    const [boothReloadTick, setBoothReloadTick] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        getEventDetail(slug, controller.signal, authenticatedFetch).then(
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
    }, [slug, attempt, authenticatedFetch]);

    const eventId = result?.event?.id;

    useEffect(() => {
        if (!eventId) return undefined;
        const controller = new AbortController();
        setBoothsLoading(true);
        setBoothsError('');

        getEventBooths(eventId, {
            ...filters,
            pageSize: 20,
            signal: controller.signal,
            authenticatedFetch,
        })
            .then((res) => {
                if (!controller.signal.aborted) {
                    setBoothResult(res);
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
    }, [eventId, boothReloadTick, authenticatedFetch, filters]);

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
                    booths={boothResult?.data ?? []}
                    boothControls={{
                        filters,
                        zones: boothResult?.zones ?? [],
                        totalPages: boothResult?.meta.totalPages ?? 0,
                        vendorBooking: boothResult?.vendorBooking,
                        change: values => setFilters(previous => ({ ...previous, ...values })),
                    }}
                    boothsLoading={boothsLoading}
                    boothsError={boothsError}
                    onReloadBooths={handleReloadBooths}
                        user={user}
                    authenticatedFetch={authenticatedFetch}
                />
            )}
        </article>
    );
}

export default function VenderEventDetail() {
    const { slug } = useParams();
    const { user } = useAuth();
    return <VendorDetailPage key={`${user.id}:${slug}`} slug={slug} />;
}
