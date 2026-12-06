import { Prisma } from '../generated/prisma/index.js';
import { readOwnedEvent } from '../events/organizer-ownership.js';

export const admissionStates = ['VALID', 'USED', 'SUSPENDED', 'REFUNDED', 'INVALIDATED'];

export function attendeeRows(event) {
    return Prisma.sql`
        SELECT t.id, t.ticket_code, t.attendee_name, tt.name AS ticket_type_name,
               t.status, t.issued_at, t.checked_in_at,
               CASE
                   WHEN t.status = 'USED' AND t.checked_in_at IS NOT NULL THEN 'USED'
                   WHEN t.status = 'REFUNDED' THEN 'REFUNDED'
                   WHEN ${event.status} = 'CANCELLED' OR t.status <> 'ACTIVE' THEN 'INVALIDATED'
                   WHEN t.admission_suspended_at IS NOT NULL OR r.id IS NOT NULL THEN 'SUSPENDED'
                   WHEN t.checked_in_at IS NULL AND o.status = 'CONFIRMED' AND o.event_id = t.event_id
                        AND o.user_id = t.owner_user_id AND tt.event_id = t.event_id AND i.quantity = 1
                        AND (o.total_amount = 0 OR (c.outcome = 'FULFILLED' AND c.currency = 'THB'
                            AND c.amount_satang = o.total_amount * 100 AND p.sandbox
                            AND p.status = 'PAID' AND p.ticket_order_id = o.id AND p.payer_user_id = o.user_id))
                        THEN 'VALID'
                   ELSE 'INVALIDATED'
               END AS admission_status
        FROM tickets t
        JOIN ticket_order_items i ON i.id = t.order_item_id
        JOIN ticket_orders o ON o.id = i.order_id
        JOIN ticket_types tt ON tt.id = i.ticket_type_id
        LEFT JOIN payment_captures c ON c.fulfilled_order_id = o.id
        LEFT JOIN payments p ON p.id = c.payment_id
        LEFT JOIN refunds r ON r.capture_id = c.id AND r.effect = 'REVOKE_TICKET'
        WHERE t.event_id = ${event.id}`;
}

function toAttendee(row) {
    return {
        ticketId: String(row.id), ticketCode: row.ticket_code, attendeeName: row.attendee_name,
        ticketTypeName: row.ticket_type_name, status: row.status, admissionStatus: row.admission_status,
        issuedAt: row.issued_at.toISOString(), checkedInAt: row.checked_in_at?.toISOString() ?? null,
    };
}

export function listAttendees(prisma, userId, eventId, { q, status, admissionStatus, page, pageSize }) {
    return prisma.$transaction(async tx => {
        const event = await readOwnedEvent(tx, eventId, userId);
        const source = attendeeRows(event);
        const filters = [Prisma.sql`true`];
        if (q) {
            const needle = q.replace(/[\\%_]/g, '\\$&');
            filters.push(Prisma.sql`(attendee_name ILIKE ${`%${needle}%`} OR ticket_code ILIKE ${`%${needle}%`})`);
        }
        if (status) filters.push(Prisma.sql`status = ${status}::ticket_status`);
        if (admissionStatus) filters.push(Prisma.sql`admission_status = ${admissionStatus}`);
        const where = Prisma.join(filters, ' AND ');
        const [{ count }] = await tx.$queryRaw`SELECT count(*)::int AS count FROM (${source}) a WHERE ${where}`;
        const offset = (page - 1) * pageSize;
        const rows = offset >= count ? [] : await tx.$queryRaw`
            SELECT * FROM (${source}) a WHERE ${where} ORDER BY issued_at DESC, id DESC
            LIMIT ${pageSize} OFFSET ${offset}`;
        return { data: rows.map(toAttendee),
            meta: { page, pageSize, totalItems: count, totalPages: Math.ceil(count / pageSize) } };
    }, { isolationLevel: 'RepeatableRead' });
}
