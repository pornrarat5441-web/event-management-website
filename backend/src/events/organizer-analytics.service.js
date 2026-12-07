import { Prisma } from '../generated/prisma/index.js';
import { readOwnedEvent } from './organizer-ownership.js';
import { findMalformedBoothIds, findUnsafeHoldIds, vendorBookableBooth } from './vendor-booking-eligibility.js';
import { attendeeRows } from '../tickets/attendees.service.js';
import { inspectSettlement, settlementSummary, thb } from '../finance/settlement.service.js';

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
const rate = (numerator, denominator) => denominator ? 100 * numerator / denominator : 0;

async function inventory(tx, eventId) {
    const groups = await tx.booths.groupBy({ by: ['status'], where: { event_id: eventId }, _count: { _all: true } });
    const states = Object.assign({
        AVAILABLE: 0, PAYMENT_HOLD: 0, RESERVED_PENDING_REVIEW: 0, RESERVED: 0, REFUND_HOLD: 0, UNAVAILABLE: 0,
    }, Object.fromEntries(groups.map(group => [group.status, group._count._all])));
    const storedStates = { ...states };
    const malformed = await findMalformedBoothIds(tx, { id: eventId });
    const unsafe = await findUnsafeHoldIds(tx, { id: eventId });
    const statusProjection = {
        event_id: eventId, id: { notIn: malformed }, AND: [vendorBookableBooth(new Date(), unsafe, { paid: false })],
    };
    const available = await tx.booths.count({ where: statusProjection });
    const released = await tx.booths.count({ where: { ...statusProjection, status: 'PAYMENT_HOLD' } });
    states.PAYMENT_HOLD -= released;
    states.UNAVAILABLE += storedStates.AVAILABLE + released - available;
    states.AVAILABLE = available;

    const [counts] = await tx.$queryRaw`
        SELECT (SELECT count(*)::int FROM vendor_applications a WHERE a.event_id = ${eventId}
                AND a.status = 'PAID_PENDING_REVIEW') AS "pendingReview",
               (SELECT count(*)::int FROM booths b JOIN vendor_applications a ON a.id = b.held_by_application_id
                WHERE b.event_id = ${eventId} AND b.status = 'RESERVED'
                  AND a.event_id = b.event_id AND a.booth_id = b.id AND a.status = 'CONFIRMED') AS confirmed
    `;
    const total = groups.reduce((sum, group) => sum + group._count._all, 0);
    return { ...counts, total, available, states, storedStates, occupancyRate: rate(counts.confirmed, total) };
}

function toTimeline(issued, used, finances) {
    const days = new Map();
    function bucket(date) {
        const dateKey = typeof date === 'string' ? date : day.format(date);
        if (!days.has(dateKey)) days.set(dateKey, { date: dateKey, issuedTickets: 0, checkIns: 0, receipts: 0n, refunds: 0n });
        return days.get(dateKey);
    }
    for (const row of issued) bucket(row.date).issuedTickets = row.count;
    for (const row of used) bucket(row.date).checkIns = row.count;
    for (const row of finances) {
        bucket(row.receivedAt).receipts += row.receipt;
        if (row.refundedAt && row.refund) bucket(row.refundedAt).refunds += row.refund;
    }
    return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map(row => ({
        ...row, receipts: thb(row.receipts), refunds: thb(row.refunds),
    }));
}

export function readOrganizerAnalytics(prisma, userId, eventId) {
    return prisma.$transaction(async tx => {
        const event = await readOwnedEvent(tx, eventId, userId);
        const booths = await inventory(tx, event.id);
        const source = attendeeRows(event);
        const groups = await tx.$queryRaw`
            SELECT admission_status, count(*)::int AS count FROM (${source}) roster GROUP BY admission_status`;
        const states = Object.assign({ VALID: 0, USED: 0, SUSPENDED: 0, REFUNDED: 0, INVALIDATED: 0 },
            Object.fromEntries(groups.map(row => [row.admission_status, row.count])));
        const valid = states.VALID + states.USED;
        const issued = Object.values(states).reduce((sum, value) => sum + value, 0);

        // Prisma timestamps represent UTC. Convert to Bangkok calendar dates for grouping.
        const countByDay = async (timestamp, predicate) => tx.$queryRaw`
            SELECT to_char(${timestamp} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS date,
                count(*)::int AS count FROM (${source}) roster ${predicate} GROUP BY 1 ORDER BY 1`;
        const issuedDays = await countByDay(Prisma.sql`issued_at`, Prisma.empty);
        const usedDays = await countByDay(Prisma.sql`checked_in_at`, Prisma.sql`WHERE admission_status = 'USED'`);
        const settlement = await inspectSettlement(tx, event, { includeTimeline: true });
        settlement.lastPayouts = settlement.lastPayouts.filter(row => row.organizer_profile_id === event.organizer_profile_id);
        return { data: {
            eventId: String(event.id),
            booths,
            attendance: { issued, valid, validUnused: states.VALID, checkedIn: states.USED,
                states, checkInRate: rate(states.USED, valid) },
            financial: { ...settlementSummary(settlement),
                paidPayouts: settlement.lastPayouts.filter(row => row.sandbox && row.status === 'PAID').length },
            timezone: 'Asia/Bangkok', bucket: 'day',
            timeseries: toTimeline(issuedDays, usedDays, settlement.timeline),
        } };
    }, { isolationLevel: 'RepeatableRead', timeout: 10_000 });
}
