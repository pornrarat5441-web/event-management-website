import { AppError } from '../utils/app-error.js';


// เลือกข้อมูลสำหรับหน้ารวมตั๋ว
// หน้านี้จะไม่ดึง QR Token จากฐานข้อมูล
const summarySelect = {

    id: true,
    ticket_code: true,
    event_id: true,
    attendee_name: true,
    attendee_email: true,
    status: true,
    issued_at: true,
    checked_in_at: true,

    // ข้อมูลอีเวนต์
    event_relation: {
        select: {
            title: true,
            status: true,
            end_at: true,
        },
    },

    // ข้อมูลคำสั่งซื้อและประเภทตั๋ว
    order_item_relation: {

        select: {

            order_id: true,
            ticket_type_id: true,

            ticket_type_relation: {
                select: {
                    name: true,
                },
            },

            order_relation: {
                select: {
                    status: true,
                },
            },
        },
    },
};


// แปลงข้อมูลจาก Prisma ให้ตรงกับ API Contract
function toSummary(ticket) {

    const item = ticket.order_item_relation;

    return {

        id: String(ticket.id),

        ticketCode: ticket.ticket_code,

        eventId: String(ticket.event_id),

        eventTitle: ticket.event_relation.title,

        orderId: String(item.order_id),

        ticketTypeId: String(item.ticket_type_id),

        ticketTypeName:
            item.ticket_type_relation.name,

        attendeeName: ticket.attendee_name,

        attendeeEmail: ticket.attendee_email,

        status: ticket.status,

        issuedAt: ticket.issued_at.toISOString(),

        checkedInAt:
            ticket.checked_in_at?.toISOString() ?? null,
    };
}


export function createTicketsService({ prisma }) {


    // ดึงรายการตั๋วทั้งหมดของบัญชีที่เข้าสู่ระบบ
    async function listMyTickets({

        userId,
        page,
        pageSize,
        eventId,
        status,

    }) {

        const where = {
            owner_user_id: BigInt(userId),
        };


        // กรองตามอีเวนต์
        if (eventId) {
            where.event_id = BigInt(eventId);
        }


        // กรองตามสถานะตั๋ว
        if (status) {
            where.status = status;
        }


        return prisma.$transaction(async (tx) => {

            const totalItems =
                await tx.tickets.count({
                    where,
                });

            const totalPages = Math.ceil(
                totalItems / pageSize,
            );


            const rows = page > totalPages
                ? []
                : await tx.tickets.findMany({

                    where,

                    select: summarySelect,

                    // แสดงตั๋วที่ได้รับล่าสุดก่อน
                    orderBy: [
                        { issued_at: 'desc' },
                        { id: 'desc' },
                    ],

                    skip: (page - 1) * pageSize,

                    take: pageSize,
                });


            return {

                data: rows.map(toSummary),

                meta: {
                    page,
                    pageSize,
                    totalItems,
                    totalPages,
                },
            };

        }, {
            isolationLevel: 'RepeatableRead',
        });
    }


    // ดึงรายละเอียดตั๋วของผู้ใช้
    async function getMyTicket({
        userId,
        ticketId,
    }) {

        const ticket = await prisma.tickets.findFirst({

            where: {

                id: BigInt(ticketId),

                owner_user_id: BigInt(userId),
            },

            select: {

                ...summarySelect,

                qr_token: true,
            },
        });


        if (!ticket) {

            throw new AppError(
                404,
                'TICKET_NOT_FOUND',
                'Ticket not found',
            );
        }


        const event = ticket.event_relation;

        const order =
            ticket.order_item_relation.order_relation;


        // แสดง QR เฉพาะตั๋วที่ยังใช้งานได้
        const showQr =

            ticket.status === 'ACTIVE' &&

            ticket.checked_in_at === null &&

            order.status === 'CONFIRMED' &&

            [
                'PUBLISHED',
                'ONGOING',
            ].includes(event.status) &&

            event.end_at > new Date();


        return {

            data: {

                ...toSummary(ticket),

                qrToken: showQr
                    ? ticket.qr_token
                    : null,
            },
        };
    }


    return {
        listMyTickets,
        getMyTicket,
    };
}