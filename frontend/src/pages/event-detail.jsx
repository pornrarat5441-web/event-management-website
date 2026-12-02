import { Link, useParams } from 'react-router-dom';

import {
    mockEvents,
    mockVendorApplications,
    mockVendorProducts,
} from '../../../backend/src/mocks/vendorMock.js';

import './event-detail.css';

const dateTimeFormatter = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
});

const priceFormatter = new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
});

function EventShops({ eventId }) {

    const confirmedApplications = mockVendorApplications.filter(
        (application) =>
            application.eventId === eventId &&
            application.status === 'CONFIRMED',
    );

    return (
        <section aria-labelledby="event-shops-title">

            <h2 id="event-shops-title">
                ร้านค้าภายในงาน
            </h2>

            {confirmedApplications.length === 0 && (
                <p>
                    ยังไม่มีรายชื่อร้านค้าที่ได้รับการยืนยัน
                </p>
            )}

            <div className="ed-grid ed-shop-grid">

                {confirmedApplications.map((application) => {

                    const shop = application.vendorProfile;

                    const products = mockVendorProducts.filter(
                        (product) =>
                            product.vendorProfileId === shop.id &&
                            product.isActive,
                    );

                    return (
                        <article
                            key={application.id}
                            className="ed-card ed-shop-card"
                        >

                            {/* ข้อมูลร้านค้า */}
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
                                        บูธ {application.boothCode}
                                    </p>

                                </div>

                            </div>

                            <p className="my-3">
                                {shop.shopDescription}
                            </p>

                            {/* Dropdown สำหรับดูสินค้า */}
                            <details className="ed-shop-dropdown">

                                <summary className="ed-shop-toggle">

                                    <span>
                                        ดูสินค้าของร้านนี้
                                    </span>

                                    <svg
                                        className="ed-shop-chevron"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d="m6 9 6 6 6-6" />
                                    </svg>

                                </summary>

                                <div className="ed-shop-products">

                                    {products.length === 0 ? (

                                        <p className="text-sm">
                                            ร้านนี้ยังไม่มีสินค้าที่เปิดแสดง
                                        </p>

                                    ) : (

                                        <ul className="ed-product-grid">

                                            {products.map((product) => (

                                                <li
                                                    key={product.id}
                                                    className="ed-product-card"
                                                >

                                                    {product.imageUrl && (
                                                        <img
                                                            src={product.imageUrl}
                                                            alt={product.name}
                                                            loading="lazy"
                                                            className="ed-product-image"
                                                        />
                                                    )}

                                                    <div className="ed-product-info">

                                                        <h4>
                                                            {product.name}
                                                        </h4>

                                                        <p className="ed-product-price">
                                                            {priceFormatter.format(
                                                                product.price
                                                            )}
                                                        </p>

                                                    </div>

                                                </li>

                                            ))}

                                        </ul>

                                    )}

                                </div>

                            </details>

                        </article>
                    );
                })}

            </div>

        </section>
    );
}

export default function EventDetail() {

    const { slug } = useParams();

    const event = mockEvents.find(
        (item) =>
            item.slug === slug &&
            item.status === 'PUBLISHED',
    );

    if (!event) {
        return (
            <section className="ed-page">

                <h1>ไม่พบอีเวนต์</h1>

                <Link
                    to="/?view=events"
                    className="ed-back"
                >
                    กลับไปดูอีเวนต์
                </Link>

            </section>
        );
    }

    const organizer =
        event.organizer ?? event.organizerProfile;

    const address = [
        event.addressLine,
        event.district,
        event.province,
        event.postalCode,
    ].filter(Boolean).join(' ');

    return (
        <article className="ed-page">

            <Link
                to="/?view=events"
                className="ed-back"
            >
                ← กลับไปดูอีเวนต์
            </Link>

            {/* รูปปกและชื่ออีเวนต์ */}
            <header className="ed-header">

                {event.coverImageUrl && (
                    <img
                        src={event.coverImageUrl}
                        alt=""
                        className="ed-cover"
                    />
                )}

                <h1>{event.title}</h1>

                {organizer?.organizationName && (
                    <p>
                        จัดโดย {organizer.organizationName}
                    </p>
                )}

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
                        <time dateTime={event.startAt}>
                            {dateTimeFormatter.format(
                                new Date(event.startAt)
                            )}
                        </time>
                    </p>

                    <p>
                        จบ{' '}
                        <time dateTime={event.endAt}>
                            {dateTimeFormatter.format(
                                new Date(event.endAt)
                            )}
                        </time>
                    </p>

                    <small>เวลาประเทศไทย</small>

                </div>

                <div className="ed-card">

                    <h2>สถานที่</h2>

                    <p>
                        {event.venueName || 'รอประกาศสถานที่'}
                    </p>

                    {address && <p>{address}</p>}

                </div>

            </section>

            {/* รายละเอียดอีเวนต์ */}
            {event.description && (
                <section>

                    <h2>เกี่ยวกับงาน</h2>

                    <p className="whitespace-pre-line">
                        {event.description}
                    </p>

                </section>
            )}

            {/* ร้านค้าและสินค้าภายในงาน */}
            <EventShops
                key={event.id}
                eventId={event.id}
            />

        </article>
    );
}