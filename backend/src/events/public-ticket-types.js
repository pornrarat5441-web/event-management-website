import { AppError } from '../utils/app-error.js';

// ตรวจสอบตัวเลขจำนวนเต็มบวก
function positiveInteger(value, max) {
    if (
        typeof value !== 'string' ||
        !/^[1-9][0-9]{0,18}$/.test(value) ||
        BigInt(value) > max
    ) {
        throw new AppError(
            422,
            'VALIDATION_ERROR',
            'Invalid event ID or pagination',
        );
    }

    return BigInt(value);
}


// ตรวจสอบ Event ID และ Pagination
export function parseTicketRequest(eventId, query) {

    const allowedQueries = ['page', 'pageSize'];

    if (
        Object.keys(query).some(
            (key) => !allowedQueries.includes(key),
        )
    ) {
        throw new AppError(
            422,
            'VALIDATION_ERROR',
            'Unexpected query parameter',
        );
    }

    return {
        eventId: positiveInteger(
            eventId,
            9223372036854775807n,
        ),

        page: Number(
            positiveInteger(
                query.page ?? '1',
                BigInt(Number.MAX_SAFE_INTEGER),
            ),
        ),

        pageSize: Number(
            positiveInteger(
                query.pageSize ?? '20',
                100n,
            ),
        ),
    };
}


// ตรวจสอบว่าเวลาปัจจุบันอยู่ในช่วงเปิดขายหรือไม่
// หากเป็น null หมายถึงไม่ได้กำหนดขอบเวลาในด้านนั้น
function inSaleWindow(now, start, end) {

    return (
        (!start || now >= start) &&
        (!end || now < end)
    );
}


// คำนวณจำนวนตั๋วคงเหลือ
// และจัดรูปแบบข้อมูลให้ตรงกับ API Contract
export function ticketSummary(
    event,
    ticketType,
    confirmedQuantity,
    pendingQuantity,
    eventAvailableQuantity,
    now,
) {

    // จำนวนตั๋วคงเหลือของประเภทนี้
    const availableQuantity = Math.max(
        0,
        ticketType.quantity_total -
        confirmedQuantity -
        pendingQuantity,
    );

    // ตรวจทั้งจำนวนตั๋วของประเภทนี้
    // และจำนวนผู้เข้าร่วมสูงสุดของอีเวนต์
    const hasSpace =
        availableQuantity > 0 &&
        (
            eventAvailableQuantity === null ||
            eventAvailableQuantity > 0
        );

    // ตรวจสอบช่วงขายของทั้งอีเวนต์และประเภทตั๋ว
    // โดยต้องจองก่อนเวลาเริ่มงาน
    const duringSale =
        now < event.start_at &&

        inSaleWindow(
            now,
            event.ticket_sale_start_at,
            event.ticket_sale_end_at,
        ) &&

        inSaleWindow(
            now,
            ticketType.sale_start_at,
            ticketType.sale_end_at,
        );

    // SOLD_OUT ที่บันทึกไว้จะไม่เปิดขายเองเมื่อ reservation หมดเวลา
    const status = ticketType.status === 'ON_SALE' && duringSale && !hasSpace
        ? 'SOLD_OUT'
        : ticketType.status;

    // ตรวจสอบว่าประเภทตั๋วนี้เปิดให้จองหรือไม่
    const canBook =
        event.status === 'PUBLISHED' &&
        duringSale &&
        hasSpace &&
        status === 'ON_SALE' &&
        ticketType.max_per_order > 0;

    return {
        id: String(ticketType.id),

        eventId: String(event.id),

        name: ticketType.name,

        description: ticketType.description,

        price: Number(ticketType.price),

        quantityTotal: ticketType.quantity_total,

        confirmedQuantity,

        pendingQuantity,

        availableQuantity,

        eventAvailableQuantity,

        // EventHub v1 กำหนดให้ซื้อได้ครั้งละ 1 ใบ
        maxPerOrder: Math.min(
            1,
            ticketType.max_per_order,
        ),

        saleStartAt:
            ticketType.sale_start_at?.toISOString() ?? null,

        saleEndAt:
            ticketType.sale_end_at?.toISOString() ?? null,

        status,

        canBook,
    };
}


// ดึงรายการประเภทตั๋วของอีเวนต์
export function listTicketTypes(
    prisma,
    publicVisibility,
    { eventId, page, pageSize },
    { organizer = false } = {},
) {

    return prisma.$transaction(async (tx) => {

        // ตรวจสอบว่าอีเวนต์มีอยู่จริง
        // และบุคคลทั่วไปสามารถมองเห็นได้
        const event = await tx.events.findFirst({
            where: {
                AND: [
                    publicVisibility,
                    { id: eventId },
                ],
            },

            select: {
                id: true,
                status: true,
                max_attendees: true,
                start_at: true,
                ticket_sale_start_at: true,
                ticket_sale_end_at: true,
            },
        });

        if (!event) {
            throw new AppError(
                404,
                'EVENT_NOT_FOUND',
                'Event not found',
            );
        }


        // ไม่แสดงประเภทตั๋วที่ยังเป็น DRAFT
        const where = {
            event_id: eventId,

            ...(!organizer && { status: { not: 'DRAFT' } }),
        };


        // นับจำนวนประเภทตั๋วทั้งหมด
        const totalItems =
            await tx.ticket_types.count({
                where,
            });

        const meta = {
            page,
            pageSize,
            totalItems,

            totalPages: Math.ceil(
                totalItems / pageSize,
            ),
        };


        // ไม่มีประเภทตั๋ว หรือขอหน้าที่เกินจำนวนหน้า
        if (page > meta.totalPages) {
            return {
                data: [],
                meta,
            };
        }


        // ดึงประเภทตั๋ว เรียงราคาจากน้อยไปมาก
        const ticketTypes =
            await tx.ticket_types.findMany({
                where,

                orderBy: [
                    { price: 'asc' },
                    { id: 'asc' },
                ],

                skip: (page - 1) * pageSize,
                take: pageSize,
            });

        const now = new Date();


        // รวมจำนวนตั๋วแยกตามประเภท
        // นับทั้งอีเวนต์เพื่อใช้ตรวจเพดานผู้เข้าร่วมรวม
        async function getQuantities(orderFilter) {

            const rows =
                await tx.ticket_order_items.groupBy({

                    by: ['ticket_type_id'],

                    where: {
                        order_relation: {
                            is: {
                                event_id: eventId,
                                ...orderFilter,
                            },
                        },
                    },

                    _sum: {
                        quantity: true,
                    },
                });

            return new Map(
                rows.map((row) => [
                    row.ticket_type_id,
                    row._sum.quantity ?? 0,
                ]),
            );
        }


        // จำนวนตั๋วที่ยืนยันการจองแล้ว
        // รวมทั้งตั๋วฟรีและตั๋วเสียเงิน
        const confirmed =
            await getQuantities({
                status: 'CONFIRMED',
            });


        // จำนวนตั๋วที่กำลังรอชำระเงิน
        // นับเฉพาะรายการที่ยังไม่หมดเวลา
        const pending =
            await getQuantities({
                status: 'PENDING_PAYMENT',

                payment_due_at: {
                    gt: now,
                },
            });


        // รวมจำนวนตั๋วที่ถูกจองไว้ทั้งหมดของงาน
        const usedQuantity = [
            ...confirmed.values(),
            ...pending.values(),
        ].reduce(
            (sum, quantity) => sum + quantity,
            0,
        );


        // จำนวนผู้เข้าร่วมที่งานยังรองรับได้
        const eventAvailableQuantity =
            event.max_attendees === null
                ? null
                : Math.max(
                    0,
                    event.max_attendees - usedQuantity,
                );


        return {
            data: ticketTypes.map((ticketType) => ({
                ...ticketSummary(
                    event,
                    ticketType,

                    confirmed.get(ticketType.id) ?? 0,

                    pending.get(ticketType.id) ?? 0,

                    eventAvailableQuantity,

                    now,
                ),
                ...(organizer && { storedStatus: ticketType.status }),
            })),

            meta,
        };

    }, {
        isolationLevel: 'RepeatableRead',
    });
}
