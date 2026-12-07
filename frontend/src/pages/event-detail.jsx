import { categoryLabel } from '../components/categoryLabel.js';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';

import { getEventDetail } from '../api/eventDetailApi.js';
import FavoriteButton from '../components/FavoriteButton.jsx';

import './event-detail.css';

const date = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
});

const money = new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB'
});

const labels = {
    PUBLISHED: 'เผยแพร่แล้ว',
    VENDOR_OPEN: 'เปิดรับร้านค้า',
    ONGOING: 'กำลังจัดงาน',
    COMPLETED: 'จบงานแล้ว',
    CANCELLED: 'ยกเลิกงานแล้ว',
};

// ปุ่มเข้าสู่หน้าเลือกตั๋ว
function TicketPurchaseSection({ event }) {

    const { user, authStatus } = useAuth();

    if (authStatus === 'checking') {
        return null;
    }

    // แสดงให้ Guest และ Visitor
    if (user && user.role !== 'VISITOR') {
        return null;
    }

    if (event.status !== 'PUBLISHED') {
        return null;
    }

    const ticketPath =
        `/events/${encodeURIComponent(event.slug)}/tickets`;

    return (
        <section
            className="
                rounded-2xl border border-indigo-100
                bg-indigo-50 p-6
            "
        >

            <h2 className="text-xl font-bold">
                ตั๋วเข้าร่วมงาน
            </h2>

            <p className="mt-2 text-slate-600">
                ดูประเภทตั๋ว ราคา และจำนวนตั๋วคงเหลือ
            </p>

            <Link
                to={ticketPath}
                className="eh-primary mt-5"
            >
                เลือกประเภทตั๋ว
            </Link>

        </section>
    );
}

// ========================================
// ร้านค้าและสินค้าภายในงาน
// ========================================

function EventShops({ shops }) {

    return (
        <section aria-labelledby="event-shops-title">

            <h2 id="event-shops-title">
                ร้านค้าภายในงาน
            </h2>

            {!shops.length && (
                <p>
                    ยังไม่มีรายชื่อร้านค้าที่ได้รับการยืนยัน
                </p>
            )}

            <div className="ed-grid ed-shop-grid">

                {shops.map(shop => (

                    <article
                        key={shop.id + '-' + shop.boothCode}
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

                                <p className="text-sm">
                                    บูธ {shop.boothCode}
                                </p>

                            </div>

                        </div>

                        {shop.shopDescription && (
                            <p className="my-3">
                                {shop.shopDescription}
                            </p>
                        )}

                        {/* Dropdown สินค้า */}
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
                                    <p>
                                        ร้านนี้ยังไม่มีสินค้าที่เปิดแสดง
                                    </p>
                                )}

                                <ul className="ed-product-grid">

                                    {shop.products.map(p => (

                                        <li
                                            key={p.id}
                                            className="ed-product-card"
                                        >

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
                                                        : money.format(p.price)}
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
// รายละเอียดอีเวนต์
// ========================================

function Details({ event: e }) {

    const address = [
        e.addressLine,
        e.district,
        e.province,
        e.postalCode
    ].filter(Boolean).join(' ');

    return (
        <>

            {/* รูปปกและชื่ออีเวนต์ */}
            <header className="ed-header">

                {e.coverImageUrl && (
                    <img
                        src={e.coverImageUrl}
                        alt=""
                        className="ed-cover"
                    />
                )}

                <div className="flex items-center justify-between gap-4">
                    <h1>{e.title}</h1>

                    <FavoriteButton
                        event={e}
                        className="shrink-0"
                    />
                </div>

                <p className="font-semibold">
                    {labels[e.status]} · {
                        e.categories.map(category => categoryLabel(category.name)).join(' · ')
                    }
                </p>

                <p>
                    จัดโดย {e.organizer.organizationName}
                </p>

            </header>


            {/* วัน เวลา และสถานที่ */}
            <section
                className="ed-grid"
                aria-label="ข้อมูลการจัดงาน"
            >

                <div className="ed-card">

                    <h2>วันและเวลา</h2>

                    <p>
                        เริ่ม{' '}
                        <time dateTime={e.startAt}>
                            {date.format(new Date(e.startAt))}
                        </time>
                    </p>

                    <p>
                        จบ{' '}
                        <time dateTime={e.endAt}>
                            {date.format(new Date(e.endAt))}
                        </time>
                    </p>

                    <small>เวลาประเทศไทย</small>

                </div>

                <div className="ed-card">

                    <h2>สถานที่</h2>

                    <p>
                        {e.venueName || 'รอประกาศสถานที่'}
                    </p>

                    {address && <p>{address}</p>}

                </div>

            </section>


            {/* เกี่ยวกับงาน */}
            {(e.description || e.shortDescription) && (

                <section>

                    <h2>เกี่ยวกับงาน</h2>

                    <p className="whitespace-pre-line">
                        {e.description || e.shortDescription}
                    </p>

                </section>

            )}


            {/* ภาพบรรยากาศ */}
            {e.images.length > 0 && (

                <section>

                    <h2>ภาพบรรยากาศ</h2>

                    <div className="ed-grid">

                        {e.images.map(i => (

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


            {/* แผนผังงาน */}
            {e.floorPlanImageUrl && (

                <section>

                    <h2>แผนผังงาน</h2>

                    <img
                        src={e.floorPlanImageUrl}
                        loading="lazy"
                        alt={'แผนผัง ' + e.title}
                        className="w-full rounded-xl"
                    />

                </section>

            )}

            {/* ซื้อบัตรเข้าร่วมงาน */}
            <TicketPurchaseSection event={e} />
            {/* ร้านค้าภายในงาน */}
            <EventShops shops={e.shops} />

        </>
    );
}


// ========================================
// โหลดข้อมูลจาก API
// ========================================

function DetailPage({ slug, readAsVendor }) {

    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {

        const controller = new AbortController();

        getEventDetail(slug, controller.signal, readAsVendor).then(

            event => {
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

    }, [slug, attempt, readAsVendor]);

    return (
        <article className="ed-page">

            <Link
                className="ed-back"
                to="/events"
            >
                ← กลับไปดูอีเวนต์
            </Link>


            {/* Loading */}
            {!result && (
                <p role="status">
                    กำลังโหลดรายละเอียดอีเวนต์…
                </p>
            )}


            {/* Error */}
            {result?.error && (

                <div>

                    <p role="alert">
                        โหลดรายละเอียดอีเวนต์ไม่สำเร็จ
                    </p>

                    <button
                        className="eh-primary mt-4"
                        type="button"
                        onClick={() => {
                            setResult(null);
                            setAttempt(n => n + 1);
                        }}
                    >
                        ลองอีกครั้ง
                    </button>

                </div>

            )}


            {/* Event Not Found */}
            {result?.event === null && (
                <h1>ไม่พบอีเวนต์</h1>
            )}


            {/* Event Detail */}
            {result?.event && (
                <Details event={result.event} />
            )}

        </article>
    );
}

export default function EventDetail() {

    const { slug } = useParams();
    const { user, authStatus, authenticatedFetch } = useAuth();

    if (authStatus === 'checking') return <p role="status">กำลังโหลดรายละเอียดอีเวนต์…</p>;

    return (
        <DetailPage
            key={`${slug}:${user?.id ?? 'public'}`}
            slug={slug}
            readAsVendor={user?.role === 'VENDOR' ? authenticatedFetch : undefined}
        />
    );
}