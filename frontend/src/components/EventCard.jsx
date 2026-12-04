import { Link } from 'react-router-dom';
import FavoriteButton from './FavoriteButton.jsx';

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
});

export default function EventCard({ event }) {
    return (
        <article className="eh-event-card relative">
            <Link
                to={`/events/${encodeURIComponent(event.slug)}`}
                aria-label={`ดูรายละเอียด ${event.title}`}
                className="block h-full rounded-[inherit] focus-visible:outline-2
                        focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
                {event.coverImageUrl && (
                    <img
                        src={event.coverImageUrl}
                        alt=""
                        loading="lazy"
                        className="eh-event-cover block w-full object-cover"
                    />
                )}

                <div className="p-5">
                    {event.province && (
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
                </div>
            </Link>

            <FavoriteButton
                event={event}
                className="absolute right-3 top-3 z-10"
            />
        </article>
    );
}