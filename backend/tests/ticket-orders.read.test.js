import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi,
} from 'vitest';

import express from 'express';

import {
    createTicketOrdersRouter,
    createMyTicketOrdersRouter,
} from '../src/ticket-orders/ticket-orders.routes.js';

import {
    createTicketOrdersReadService,
} from '../src/ticket-orders/ticket-orders.read.service.js';

import {
    errorHandler,
} from '../src/middleware/error-handler.js';


// ข้อมูลคำสั่งซื้อจำลอง
function createMockOrder(overrides = {}) {
    return {
        id: 501n,
        order_no: 'TO-TEST-001',
        user_id: 20n,
        event_id: 101n,

        status: 'CONFIRMED',

        subtotal: 250,
        total_amount: 250,

        payment_due_at: null,
        created_at: new Date('2026-12-01T10:00:00Z'),
        confirmed_at: new Date('2026-12-01T10:05:00Z'),
        paid_at: new Date('2026-12-01T10:05:00Z'),
        cancelled_at: null,

        event_relation: {
            title: 'Craft & Coffee Fest',
            slug: 'craft-and-coffee-fest',
            cover_image_url: null,
            venue_name: 'Samyan Mitrtown Hall',
            start_at: new Date('2026-12-18T03:00:00Z'),
            end_at: new Date('2026-12-19T13:00:00Z'),
        },

        ticket_order_items_order_id_back: [
            {
                id: 601n,
                ticket_type_id: 802n,
                quantity: 1,
                unit_price: 250,
                subtotal: 250,

                ticket_type_relation: {
                    name: 'General Admission',
                },

                tickets_order_item_id_back: [
                    {
                        id: 701n,
                        owner_user_id: 20n,
                    },
                ],
            },
        ],

        payments_ticket_order_id_back: [
            {
                id: 801n,
                status: 'PAID',
            },
        ],

        ...overrides,
    };
}


describe('Ticket Orders Read API', () => {

    let server;
    let baseUrl;
    let prisma;


    beforeEach(async () => {

        // จำลอง Prisma
        prisma = {

            ticket_orders: {
                count: vi.fn().mockResolvedValue(1),

                findMany: vi.fn().mockResolvedValue([
                    createMockOrder(),
                ]),

                findFirst: vi.fn().mockResolvedValue(
                    createMockOrder(),
                ),
            },

            $transaction: vi.fn(
                async (callback) => callback(prisma),
            ),
        };


        // จำลองผลการตรวจสอบ Access Token
        const authService = {

            authenticateAccessToken: vi.fn(
                async (token) => {

                    const accounts = {
                        visitor: {
                            id: '20',
                            role: 'VISITOR',
                        },

                        visitorB: {
                            id: '22',
                            role: 'VISITOR',
                        },

                        vendor: {
                            id: '30',
                            role: 'VENDOR',
                        },

                        organizer: {
                            id: '40',
                            role: 'ORGANIZER',
                        },
                    };

                    return {
                        user: accounts[token],
                    };
                },
            ),
        };


        // ใช้ Service จริง และจำลองเฉพาะฐานข้อมูล
        const ticketOrdersService =
            createTicketOrdersReadService({
                prisma,
            });

        const app = express();

        app.use(express.json());

        app.use(
            '/api/me/ticket-orders',
            createMyTicketOrdersRouter({
                authService,
                ticketOrdersService,
            }),
        );

        app.use(
            '/api/ticket-orders',
            createTicketOrdersRouter({
                authService,
                ticketOrdersService,
            }),
        );

        app.use(errorHandler);

        await new Promise((resolve, reject) => {
            server = app.listen(0, '127.0.0.1', resolve);
            server.once('error', reject);
        });

        baseUrl =
            `http://127.0.0.1:${server.address().port}`;
    });


    afterEach(async () => {

        vi.restoreAllMocks();

        await new Promise((resolve) => {
            server.close(resolve);
        });
    });


    function request(path, token = 'visitor') {

        return fetch(`${baseUrl}${path}`, {
            headers: token
                ? {
                    Authorization: `Bearer ${token}`,
                }
                : {},
        });
    }


    // ========== ตรวจสอบสิทธิ์ ==========

    it('Guest ไม่สามารถดูประวัติคำสั่งซื้อได้', async () => {

        const response = await request(
            '/api/me/ticket-orders',
            null,
        );

        expect(response.status).toBe(401);
    });


    it('Vendor ไม่สามารถดูประวัติคำสั่งซื้อตั๋วได้', async () => {

        const response = await request(
            '/api/me/ticket-orders',
            'vendor',
        );

        expect(response.status).toBe(403);
    });


    it('Organizer ไม่สามารถดูรายละเอียดคำสั่งซื้อตั๋วผ่าน API ของ Visitor ได้', async () => {

        const response = await request(
            '/api/ticket-orders/501',
            'organizer',
        );

        expect(response.status).toBe(403);
    });


    // ========== ประวัติคำสั่งซื้อ ==========

    it('Visitor สามารถดูประวัติคำสั่งซื้อของตัวเองได้', async () => {

        const response = await request(
            '/api/me/ticket-orders',
        );

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body.data).toHaveLength(1);

        expect(body.data[0]).toMatchObject({
            id: '501',
            userId: '20',
            eventId: '101',
            totalAmount: 250,
            status: 'CONFIRMED',
        });

        expect(
            prisma.ticket_orders.findMany,
        ).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    user_id: 20n,
                },
            }),
        );
    });


    it('คืนรายการว่างเมื่อบัญชียังไม่มีคำสั่งซื้อ', async () => {

        prisma.ticket_orders.count.mockResolvedValue(0);

        const response = await request(
            '/api/me/ticket-orders',
        );

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body.data).toEqual([]);

        expect(body.meta).toEqual({
            page: 1,
            pageSize: 20,
            totalItems: 0,
            totalPages: 0,
        });
    });


    it('รองรับ Pagination', async () => {

        prisma.ticket_orders.count.mockResolvedValue(25);

        const response = await request(
            '/api/me/ticket-orders?page=2&pageSize=10',
        );

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body.meta).toEqual({
            page: 2,
            pageSize: 10,
            totalItems: 25,
            totalPages: 3,
        });

        expect(
            prisma.ticket_orders.findMany,
        ).toHaveBeenCalledWith(
            expect.objectContaining({
                skip: 10,
                take: 10,
            }),
        );
    });


    it('รองรับการกรองตาม Event ID และสถานะ', async () => {

        const response = await request(
            '/api/me/ticket-orders?eventId=101&status=CONFIRMED',
        );

        expect(response.status).toBe(200);

        expect(
            prisma.ticket_orders.findMany,
        ).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    user_id: 20n,
                    event_id: 101n,
                    status: 'CONFIRMED',
                },
            }),
        );
    });


    it('ปฏิเสธสถานะที่ไม่มีในระบบ', async () => {

        const response = await request(
            '/api/me/ticket-orders?status=INVALID',
        );

        expect(response.status).toBe(422);
    });


    it('ปฏิเสธ pageSize มากกว่า 100', async () => {

        const response = await request(
            '/api/me/ticket-orders?pageSize=101',
        );

        expect(response.status).toBe(422);
    });


    it('ไม่อนุญาตให้ส่ง userId เพื่อดูคำสั่งซื้อของคนอื่น', async () => {

        const response = await request(
            '/api/me/ticket-orders?userId=22',
        );

        expect(response.status).toBe(422);
    });


    // ========== รายละเอียดคำสั่งซื้อ ==========

    it('เจ้าของสามารถดูรายละเอียดคำสั่งซื้อได้', async () => {

        const response = await request(
            '/api/ticket-orders/501',
        );

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body.data).toMatchObject({
            id: '501',
            orderNo: 'TO-TEST-001',
            eventTitle: 'Craft & Coffee Fest',
            ticketId: '701',
            paymentId: '801',
        });

        expect(body.data.items[0]).toMatchObject({
            ticketTypeId: '802',
            ticketTypeName: 'General Admission',
            quantity: 1,
            unitPrice: 250,
        });
    });


    it('ค้นหาด้วย Order ID และ User ID พร้อมกันเมื่อเปิดคำสั่งซื้อของคนอื่น', async () => {

        prisma.ticket_orders.findFirst.mockResolvedValue(null);

        const response = await request(
            '/api/ticket-orders/501',
            'visitorB',
        );

        const body = await response.json();

        expect(response.status).toBe(404);

        expect(body.error).toBe('ORDER_NOT_FOUND');

        expect(
            prisma.ticket_orders.findFirst,
        ).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    id: 501n,
                    user_id: 22n,
                },
            }),
        );
    });


    it('ปฏิเสธ Order ID ที่เป็นข้อความ', async () => {

        const response = await request(
            '/api/ticket-orders/abc',
        );

        expect(response.status).toBe(422);
    });


    it('ปฏิเสธ Order ID ที่เป็นเลขติดลบ', async () => {

        const response = await request(
            '/api/ticket-orders/-1',
        );

        expect(response.status).toBe(422);
    });


    // ========== การหมดเวลาชำระเงิน ==========

    it('แสดง EXPIRED เมื่อเลยกำหนดชำระเงิน', async () => {

        prisma.ticket_orders.findFirst.mockResolvedValue(
            createMockOrder({
                status: 'PENDING_PAYMENT',
                payment_due_at:
                    new Date('2020-01-01T00:00:00Z'),
                confirmed_at: null,
                paid_at: null,
                payments_ticket_order_id_back: [],
                ticket_order_items_order_id_back: [],
            }),
        );

        const response = await request(
            '/api/ticket-orders/501',
        );

        const body = await response.json();

        expect(response.status).toBe(200);

        expect(body.data.status).toBe('EXPIRED');
    });


    it('แสดง PENDING_PAYMENT เมื่อยังไม่หมดเวลา', async () => {

        prisma.ticket_orders.findFirst.mockResolvedValue(
            createMockOrder({
                status: 'PENDING_PAYMENT',

                payment_due_at:
                    new Date(Date.now() + 600000),

                confirmed_at: null,
                paid_at: null,

                payments_ticket_order_id_back: [],

                ticket_order_items_order_id_back: [],
            }),
        );

        const response = await request(
            '/api/ticket-orders/501',
        );

        const body = await response.json();

        expect(body.data.status).toBe('PENDING_PAYMENT');

        expect(body.data.paymentId).toBeNull();

        expect(body.data.ticketId).toBeNull();
    });


    // ========== การเลือก Payment ==========

    it('เลือก Payment ที่ PAID ก่อนรายการ PENDING', async () => {

        prisma.ticket_orders.findFirst.mockResolvedValue(
            createMockOrder({
                payments_ticket_order_id_back: [
                    {
                        id: 901n,
                        status: 'PENDING',
                    },
                    {
                        id: 902n,
                        status: 'PAID',
                    },
                ],
            }),
        );

        const response = await request(
            '/api/ticket-orders/501',
        );

        const body = await response.json();

        expect(body.data.paymentId).toBe('902');
    });


    // ========== ตรวจสอบข้อมูลที่ส่งกลับ ==========

    it('ไม่ส่ง QR Token ผ่านหน้ารายละเอียดคำสั่งซื้อ', async () => {

        const response = await request(
            '/api/ticket-orders/501',
        );

        const body = await response.json();

        expect(body.data).not.toHaveProperty('qrToken');

        expect(JSON.stringify(body))
            .not.toContain('qr_token');

        const query =
            prisma.ticket_orders.findFirst.mock.calls[0][0];

        const ticketSelect =
            query.select
                .ticket_order_items_order_id_back
                .select
                .tickets_order_item_id_back
                .select;

        expect(ticketSelect).not.toHaveProperty('qr_token');
    });


    it('กำหนด Cache-Control เป็น no-store', async () => {

        const response = await request(
            '/api/me/ticket-orders',
        );

        expect(
            response.headers.get('Cache-Control'),
        ).toBe('no-store');
    });

});