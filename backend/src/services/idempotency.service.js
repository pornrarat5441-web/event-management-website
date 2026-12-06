import { createHash } from 'node:crypto';

import { AppError } from '../utils/app-error.js';


const KEY_LIFETIME_MS =
    24 * 60 * 60 * 1000;


// เรียงชื่อ property เพื่อให้ JSON ที่ข้อมูลเหมือนกัน
// แต่เรียงลำดับต่างกัน ได้ Hash เดียวกัน
function normalizeJson(value) {

    if (Array.isArray(value)) {
        return value.map(normalizeJson);
    }

    if (value && typeof value === 'object') {

        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .map((key) => [
                    key,
                    normalizeJson(value[key]),
                ]),
        );
    }

    return value;
}


// สร้าง SHA-256 จากข้อมูล Request ที่ผ่าน Validation แล้ว
function createRequestHash(body) {

    const normalizedBody = normalizeJson(body);

    return createHash('sha256')
        .update(JSON.stringify(normalizedBody))
        .digest('hex');
}


// สร้างหมายเลข Lock จากขอบเขตของคำขอ
function createLockId(scope) {

    const hash = createHash('sha256')
        .update(JSON.stringify(scope))
        .digest();

    return hash.readBigInt64BE(0);
}


async function acquireRequestLock(tx, scope) {
    const lockId = createLockId([
        String(scope.user_id), scope.http_method, scope.request_path, scope.idempotency_key,
    ]);
    const [lock] = await tx.$queryRaw`
        SELECT pg_try_advisory_xact_lock(${lockId}::bigint) AS acquired
    `;
    if (!lock.acquired) {
        throw new AppError(409, 'REQUEST_IN_PROGRESS', 'The request is already being processed');
    }
}

export async function readBookingReceipt(tx, userId, key, body) {
    const scope = {
        user_id: BigInt(userId), http_method: 'POST', request_path: '/api/ticket-orders',
        idempotency_key: key.toLowerCase(),
    };
    await acquireRequestLock(tx, scope);
    const saved = await tx.idempotency_keys.findFirst({ where: scope });
    if (!saved) return null;
    if (saved.request_hash !== createRequestHash(body)) {
        throw new AppError(409, 'IDEMPOTENCY_KEY_REUSED', 'The key was already used with different request data');
    }
    return saved.response_body?.data?.id ?? null;
}

// ใช้สำหรับการทำรายการที่บันทึกใน Database Transaction
export async function runIdempotent({
    prisma,
    userId,
    method,
    path,
    key,
    body,
    execute,
    authorizeReplay,
}) {

    const userKey = BigInt(userId);

    const httpMethod = method.toUpperCase();

    const normalizedKey = key.toLowerCase();

    const requestHash = createRequestHash(body);


    const scope = {
        user_id: userKey,
        http_method: httpMethod,
        request_path: path,
        idempotency_key: normalizedKey,
    };

    return prisma.$transaction(async (tx) => {

        await acquireRequestLock(tx, scope);

        // ค้นหาผลลัพธ์ที่เคยบันทึกไว้
        const existing =
            await tx.idempotency_keys.findFirst({
                where: scope,
            });


        const now = new Date();


        // หาก Key ยังไม่หมดอายุ
        if (
            existing &&
            existing.expires_at > now
        ) {

            // Key เดิมแต่ส่งข้อมูลคนละรายการ
            if (
                existing.request_hash !== requestHash
            ) {

                throw new AppError(
                    409,
                    'IDEMPOTENCY_KEY_REUSED',
                    'The key was already used with different request data',
                );
            }

            await authorizeReplay?.(tx, existing.response_body);

            // คืนผลลัพธ์เดิมโดยไม่สร้างรายการใหม่
            return {
                status: existing.response_status,
                body: existing.response_body,
                location: existing.location,
                replayed: true,
            };
        }


        // ลบ Key เดิมที่หมดอายุแล้ว
        if (existing) {

            await tx.idempotency_keys.delete({
                where: {
                    id: existing.id,
                },
            });
        }


        // ดำเนินงานจริงภายใน Transaction เดียวกัน
        const result = await execute(tx);


        // บันทึกเฉพาะผลสำเร็จที่มี JSON Response
        if (
            !Number.isInteger(result.status) ||
            result.status < 200 ||
            result.status >= 300 ||
            result.body == null
        ) {
            throw new Error(
                'Invalid idempotency result',
            );
        }


        const expiresAt = new Date(
            Date.now() + KEY_LIFETIME_MS,
        );


        await tx.idempotency_keys.create({

            data: {

                ...scope,

                request_hash: requestHash,

                response_status: result.status,

                response_body: result.body,

                location: result.location ?? null,

                expires_at: expiresAt,
            },
        });


        return {

            status: result.status,

            body: result.body,

            location: result.location ?? null,

            replayed: false,
        };


    }, {
        isolationLevel: 'ReadCommitted',
        maxWait: 5000,
        timeout: 15000,
    });
}
//ถ้าการสร้าง Ticket Order ล้มเหลว ระบบจะย้อนการเปลี่ยนแปลงทั้ง Transaction และไม่บันทึกผลสำเร็จของ Key นั้น
