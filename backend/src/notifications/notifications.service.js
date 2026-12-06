import { AppError } from '../utils/app-error.js';

const select = {
    id: true, type: true, title: true, message: true, is_read: true, read_at: true, created_at: true,
    related_event_id: true, related_vendor_application_id: true, related_ticket_order_id: true,
    related_payment_id: true, related_refund_id: true, related_payout_id: true,
};

const id = value => value == null ? null : String(value);
const dto = row => ({
    id: String(row.id), type: row.type, title: row.title, message: row.message,
    isRead: row.is_read, readAt: row.read_at?.toISOString() ?? null, createdAt: row.created_at.toISOString(),
    relatedEventId: id(row.related_event_id), relatedVendorApplicationId: id(row.related_vendor_application_id),
    relatedTicketOrderId: id(row.related_ticket_order_id), relatedPaymentId: id(row.related_payment_id),
    relatedRefundId: id(row.related_refund_id), relatedPayoutId: id(row.related_payout_id),
});

export function writeNotification(tx, key, data) {
    return tx.notifications.upsert({
        where: { deduplication_key: key }, update: {}, create: { ...data, deduplication_key: key },
    });
}

export function createNotificationsService(prisma) {
    function list(user, { page, pageSize, isRead }) {
        const user_id = BigInt(user);
        const where = { user_id, ...(isRead !== undefined && { is_read: isRead }) };
        return prisma.$transaction(async tx => {
            const unreadCount = await tx.notifications.count({ where: { user_id, is_read: false } });
            const totalItems = await tx.notifications.count({ where });
            const skip = (page - 1) * pageSize;
            const rows = skip >= totalItems ? [] : await tx.notifications.findMany({
                where, select, take: pageSize, skip, orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            });
            return { data: rows.map(dto),
                meta: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize), unreadCount } };
        }, { isolationLevel: 'RepeatableRead' });
    }

    function markRead(user, notificationId) {
        const where = { id: BigInt(notificationId), user_id: BigInt(user) };
        return prisma.$transaction(async tx => {
            await tx.notifications.updateMany({
                where: { ...where, is_read: false }, data: { is_read: true, read_at: new Date() },
            });
            const row = await tx.notifications.findFirst({ where, select });
            if (!row) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
            return { data: dto(row) };
        });
    }

    return { list, markRead };
}
