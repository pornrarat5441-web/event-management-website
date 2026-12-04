import {
    describe,
    it,
    expect,
    vi,
} from 'vitest';

import {
    runIdempotent,
} from '../src/services/idempotency.service.js';


// จำลอง Prisma สำหรับทดสอบโดยไม่แก้ข้อมูลใน Neon
function createMockPrisma() {

    const records = [];

    const tx = {

        $queryRaw: vi.fn().mockResolvedValue([
            {
                acquired: true,
            },
        ]),

        idempotency_keys: {

            findFirst: vi.fn(async ({ where }) => {

                return records.find((record) =>

                    record.user_id === where.user_id &&

                    record.http_method === where.http_method &&

                    record.request_path === where.request_path &&

                    record.idempotency_key === where.idempotency_key

                ) ?? null;
            }),

            create: vi.fn(async ({ data }) => {

                const record = {
                    id: BigInt(records.length + 1),
                    ...data,
                };

                records.push(record);

                return record;
            }),

            delete: vi.fn(async ({ where }) => {

                const index = records.findIndex(
                    (record) => record.id === where.id,
                );

                if (index >= 0) {
                    records.splice(index, 1);
                }
            }),
        },
    };

    const prisma = {
        $transaction: vi.fn(
            async (callback) => callback(tx),
        ),
    };

    return {
        prisma,
        tx,
        records,
    };
}


// ข้อมูลตัวอย่างสำหรับสร้าง Ticket Order
function createRequest(prisma, execute) {

    return {
        prisma,

        userId: '21',

        method: 'POST',

        path: '/api/ticket-orders',

        key: '550e8400-e29b-41d4-a716-446655440000',

        body: {
            eventId: '101',
            ticketTypeId: '802',
        },

        execute,
    };
}


// จำลองผลลัพธ์เมื่อสร้าง Order สำเร็จ
function createExecute() {

    return vi.fn(async () => ({

        status: 201,

        body: {
            data: {
                id: '501',
                status: 'PENDING_PAYMENT',
                totalAmount: 250,
            },
        },

        location: '/api/ticket-orders/501',
    }));
}


describe('Idempotency Service', () => {

    it('creates a new record on the first request', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const result = await runIdempotent(
            createRequest(prisma, execute),
        );

        expect(result.status).toBe(201);

        expect(result.replayed).toBe(false);

        expect(execute).toHaveBeenCalledTimes(1);

        expect(records).toHaveLength(1);

    });


    it('returns the previous response for the same key and body', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        const first = await runIdempotent(request);

        const second = await runIdempotent(request);

        expect(second.body).toEqual(first.body);

        expect(second.status).toBe(201);

        expect(second.location).toBe(first.location);

        expect(second.replayed).toBe(true);

        expect(execute).toHaveBeenCalledTimes(1);

        expect(records).toHaveLength(1);

    });


    it('accepts the same JSON with different property ordering', async () => {

        const { prisma } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        await runIdempotent(request);

        const result = await runIdempotent({

            ...request,

            body: {
                ticketTypeId: '802',
                eventId: '101',
            },
        });

        expect(result.replayed).toBe(true);

        expect(execute).toHaveBeenCalledTimes(1);

    });


    it('rejects the same key with different request data', async () => {

        const { prisma } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        await runIdempotent(request);

        await expect(

            runIdempotent({

                ...request,

                body: {
                    eventId: '101',
                    ticketTypeId: '803',
                },
            }),

        ).rejects.toMatchObject({

            status: 409,

            code: 'IDEMPOTENCY_KEY_REUSED',

        });

        expect(execute).toHaveBeenCalledTimes(1);

    });


    it('allows different users to use the same key independently', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        await runIdempotent(request);

        await runIdempotent({

            ...request,

            userId: '22',
        });

        expect(execute).toHaveBeenCalledTimes(2);

        expect(records).toHaveLength(2);

    });


    it('allows the same key for different request paths', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        await runIdempotent(request);

        await runIdempotent({

            ...request,

            path: '/api/payments',
        });

        expect(execute).toHaveBeenCalledTimes(2);

        expect(records).toHaveLength(2);

    });


    it('allows the same key for different HTTP methods', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        await runIdempotent(request);

        await runIdempotent({

            ...request,

            method: 'PUT',
        });

        expect(execute).toHaveBeenCalledTimes(2);

        expect(records).toHaveLength(2);

    });


    it('returns REQUEST_IN_PROGRESS when the lock is unavailable', async () => {

        const { prisma, tx } = createMockPrisma();

        tx.$queryRaw.mockResolvedValue([
            {
                acquired: false,
            },
        ]);

        const execute = createExecute();

        await expect(

            runIdempotent(
                createRequest(prisma, execute),
            ),

        ).rejects.toMatchObject({

            status: 409,

            code: 'REQUEST_IN_PROGRESS',

        });

        expect(execute).not.toHaveBeenCalled();

    });


    it('stores successful results for at least 24 hours', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const before = Date.now();

        await runIdempotent(
            createRequest(prisma, execute),
        );

        const expectedExpiry =
            before + 24 * 60 * 60 * 1000;

        expect(
            records[0].expires_at.getTime(),
        ).toBeGreaterThanOrEqual(expectedExpiry);

    });


    it('allows an expired key to be used again', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = createExecute();

        const request = createRequest(prisma, execute);

        await runIdempotent(request);

        records[0].expires_at = new Date(
            Date.now() - 1000,
        );

        const result = await runIdempotent(request);

        expect(result.replayed).toBe(false);

        expect(execute).toHaveBeenCalledTimes(2);

        expect(records).toHaveLength(1);

    });


    it('does not store a successful result when execution fails', async () => {

        const { prisma, records } = createMockPrisma();

        const execute = vi.fn(async () => {

            throw new Error('Order creation failed');

        });

        await expect(

            runIdempotent(
                createRequest(prisma, execute),
            ),

        ).rejects.toThrow('Order creation failed');

        expect(records).toHaveLength(0);

    });

});