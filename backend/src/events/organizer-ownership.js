import { AppError } from '../utils/app-error.js';

function eventNotFound() {
    return new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
}

export async function lockOwnedEvent(tx, eventId, userId, notFound = eventNotFound) {
    const [event] = await tx.$queryRaw`
        SELECT e.id, e.organizer_profile_id, e.title, e.slug, e.status, e.start_at, e.end_at, e.max_attendees,
               e.booth_booking_start_at, e.booth_booking_end_at, e.ticket_sale_start_at, e.ticket_sale_end_at
        FROM events e
        JOIN organizer_profiles p ON e.organizer_profile_id = p.id
        JOIN users u ON u.id = p.user_id
        WHERE e.id = ${eventId} AND u.id = ${BigInt(userId)} AND u.role = 'ORGANIZER' AND u.account_status = 'ACTIVE'
        FOR UPDATE OF e FOR SHARE OF p, u
    `;
    if (!event) throw notFound();
    return event;
}

export async function readOwnedEvent(tx, eventId, userId) {
    const event = await tx.events.findFirst({ where: {
        id: BigInt(eventId), organizer_profile_relation: { user_id: BigInt(userId),
            user_relation: { role: 'ORGANIZER', account_status: 'ACTIVE' } },
    } });
    if (!event) throw eventNotFound();
    return event;
}
