import { categoryLabel } from './categoryLabel.js';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTicketTypes } from '../api/ticketsApi.js';
import FavoriteButton from './FavoriteButton.jsx';

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
});

const currency = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
const recentPrices = new Map();

function previewTicketPrice(eventId, signal) {
    const cached = recentPrices.get(eventId);
    if (cached && cached.validUntil > Date.now()) return Promise.resolve(cached.price);

    return getTicketTypes(eventId, signal).then(types => {
        const prices = types.filter(type => type.canBook === true && typeof type.price === 'number' && type.price >= 0)
            .map(type => type.price);
        const price = prices.length ? Math.min(...prices) : null;
        // Reuse the public display price on short back-and-forth navigation.
        if (recentPrices.size >= 48) recentPrices.delete(recentPrices.keys().next().value);
        recentPrices.set(eventId, { price, validUntil: Date.now() + 30_000 });
        return price;
    });
}

export default function EventCard({ event, enhanced = false, purchase = false, vendor = false }) {
    const card = useRef(null);
    const [artFailed, setArtFailed] = useState(false);
    const [price, setPrice] = useState(null);
    const eventPath = `${vendor ? '/vendor/events' : '/events'}/${encodeURIComponent(event.slug)}`;
    useEffect(() => {
        if (vendor || !enhanced || event.status !== 'PUBLISHED') return undefined;
        const controller = new AbortController();
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            previewTicketPrice(event.id, controller.signal).then(value => {
                if (!controller.signal.aborted) setPrice(value);
            }).catch(() => {});
        });
        observer.observe(card.current);
        return () => { observer.disconnect(); controller.abort(); };
    }, [enhanced, vendor, event.id, event.status]);

    return (
        <article ref={card} className={`eh-event-card relative ${enhanced ? 'eh-public-event-card' : ''} ${purchase ? 'flex flex-col' : ''}`}>
            <Link
                to={eventPath}
                aria-label={`ดูรายละเอียด ${event.title}`}
                className={`block rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2
                        focus-visible:outline-indigo-600 ${purchase ? 'grow' : 'h-full'}`}
            >
                {event.coverImageUrl && !artFailed ? (
                    <img
                        src={event.coverImageUrl}
                        alt=""
                        loading="lazy"
                        width="640"
                        height="360"
                        onError={() => setArtFailed(true)}
                        className="eh-event-cover block w-full object-cover"
                    />
                ) : enhanced && <div className="eh-event-cover eh-cover-fallback" aria-hidden="true"><span>✦</span></div>}

                <div className="p-5">
                    {enhanced && event.categories?.length > 0 && <p className="eh-card-categories">{event.categories.map(category => categoryLabel(category.name)).join(' · ')}</p>}
                    {!enhanced && event.province && (
                        <p className="text-sm text-indigo-700">{event.province}</p>
                    )}
                    <h3 className="mt-1 text-xl font-semibold">{event.title}</h3>
                    {event.shortDescription && (
                        <p className="mt-2 text-sm text-slate-600">
                            {event.shortDescription}
                        </p>
                    )}
                    <p className="mt-4 text-sm">
                        {dateFormatter.formatRange(
                            new Date(event.startAt),
                            new Date(event.endAt),
                        )}
                    </p>
                    {event.venueName && (
                        <p className="mt-1 text-sm text-slate-600">{event.venueName}</p>
                    )}
                    {enhanced && event.province && <p className="text-sm text-slate-600">{event.province}</p>}
                    {!vendor && price !== null && <p className="eh-card-price">{price === 0 ? 'มีบัตรฟรี' : `เริ่มต้น ${currency.format(price)} บาท`}</p>}
                    {vendor && (
                        <div className="mt-4 space-y-2">
                            <p className="text-sm text-slate-600">{event.status === 'VENDOR_OPEN' ? 'เปิดรับร้านค้า' : event.status === 'PUBLISHED' ? 'เผยแพร่แล้ว' : 'ดูสถานะในรายละเอียด'}</p>
                            <p className="eh-card-price">บูธว่าง {event.availableBoothCount} บูธ</p>
                            <span className="eh-primary inline-flex">ดูรายละเอียดและเลือกจองบูธ</span>
                        </div>
                    )}
                </div>
            </Link>

            {!vendor && purchase && price !== null && (
                <div className="px-5 pb-5">
                    <Link to={`${eventPath}/tickets`} className="eh-primary" aria-label={`เลือกบัตร ${event.title}`}>
                        เลือกบัตร
                    </Link>
                </div>
            )}

            {!vendor && <FavoriteButton
                event={event}
                className="absolute right-3 top-3 z-10"
            />}
        </article>
    );
}
