import { Prisma } from '../generated/prisma/index.js';

export async function lockEvent(tx, eventId, { shared = false } = {}) {
    const lock = shared ? Prisma.sql`FOR SHARE` : Prisma.sql`FOR UPDATE`;
    const [event] = await tx.$queryRaw`SELECT id FROM events WHERE id = ${eventId} ${lock}`;
    return event ?? null;
}

export async function lockTicketOrder(tx, orderId, userId) {
    const owner = userId === undefined ? {} : { user_id: userId };
    const scope = await tx.ticket_orders.findFirst({ where: { id: orderId, ...owner }, select: { event_id: true } });
    if (!scope || !await lockEvent(tx, scope.event_id)) return null;
    const ownerCondition = userId === undefined ? Prisma.empty : Prisma.sql`AND user_id = ${userId}`;
    const [row] = await tx.$queryRaw`
        SELECT id FROM ticket_orders
        WHERE id = ${orderId} AND event_id = ${scope.event_id} ${ownerCondition}
        FOR UPDATE
    `;
    if (!row) return null;
    return tx.ticket_orders.findFirst({ where: { id: orderId, event_id: scope.event_id, ...owner } });
}

export async function lockBooth(tx, eventId, boothId) {
    const [row] = await tx.$queryRaw`
        SELECT id FROM booths WHERE id = ${boothId} AND event_id = ${eventId} FOR UPDATE
    `;
    return row ? tx.booths.findUnique({ where: { id: boothId } }) : null;
}

// A Vendor caller has already locked Event and verified the physical booth before this lock.
export async function lockApplication(tx, appId) {
    const [row] = await tx.$queryRaw`SELECT id FROM vendor_applications WHERE id = ${appId} FOR UPDATE`;
    return row ? tx.vendor_applications.findUnique({
        where: { id: appId },
        include: { vendor_profile_relation: { select: { user_id: true } } },
    }) : null;
}

export async function lockVendorParent(tx, appId, userId) {
    const owner = userId === undefined ? {} : { vendor_profile_relation: { user_id: userId } };
    const scope = await tx.vendor_applications.findFirst({
        where: { id: appId, ...owner },
        select: { event_id: true, booth_id: true },
    });
    if (!scope || !await lockEvent(tx, scope.event_id, { shared: true })) return null;

    const booth = await lockBooth(tx, scope.event_id, scope.booth_id);
    const app = await lockApplication(tx, appId);
    if (!app || app.event_id !== scope.event_id || app.booth_id !== scope.booth_id
        || (userId !== undefined && app.vendor_profile_relation.user_id !== userId)) return null;
    return { app, booth };
}

export async function lockReservationPayments(tx, parent) {
    // Both variants acquire Payment locks in ID order, after the locked parent.
    const filter = parent.vendor_application_id !== undefined
        ? Prisma.sql`vendor_application_id = ${parent.vendor_application_id}`
        : Prisma.sql`ticket_order_id = ${parent.ticket_order_id}`;
    await tx.$queryRaw`SELECT id FROM payments WHERE ${filter} ORDER BY id FOR UPDATE`;
}
