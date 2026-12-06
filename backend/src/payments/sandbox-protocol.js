import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../utils/app-error.js';
import { sandboxProvider } from './sandbox-config.js';

export const webhookBytes = 8192;
const identifier = prefix => z.string().regex(new RegExp(`^sbx_${prefix}_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$`));
const base = {
    provider: z.literal(sandboxProvider),
    eventId: identifier('evt'),
    occurredAt: z.iso.datetime({ precision: 3 }),
};
const paymentEvent = { ...base, paymentReference: identifier('pi') };
const monetary = {
    amountSatang: z.string().regex(/^[1-9][0-9]{0,11}$/),
    currency: z.string().regex(/^[A-Z]{3}$/),
};
const envelope = z.discriminatedUnion('type', [
    z.strictObject({ ...paymentEvent, ...monetary, type: z.literal('CAPTURED'), captureReference: identifier('cap') }),
    z.strictObject({ ...paymentEvent, type: z.enum(['PAYMENT_FAILED', 'PAYMENT_EXPIRED']) }),
    z.strictObject({ ...paymentEvent, ...monetary, captureReference: identifier('cap'), refundReference: identifier('rf'),
        type: z.enum(['REFUND_COMPLETED', 'REFUND_FAILED']) }),
    z.strictObject({ ...base, type: z.enum(['PAYOUT_COMPLETED', 'PAYOUT_FAILED']), payoutReference: identifier('po'),
        payoutId: z.string().regex(/^[1-9][0-9]{0,18}$/), eventResourceId: z.string().regex(/^[1-9][0-9]{0,18}$/),
        organizerProfileId: z.string().regex(/^[1-9][0-9]{0,18}$/), attempt: z.number().int().min(1).max(2147483647),
        amountSatang: z.string().regex(/^[1-9][0-9]{0,13}$/), currency: monetary.currency }),
]);

function signature(secret, timestamp, body) {
    return createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest();
}

export function signSandboxEvent(secret, event, now = Date.now()) {
    const body = Buffer.from(JSON.stringify(event));
    const timestamp = String(Math.floor(now / 1000));
    return { body, headers: {
        'Content-Type': 'application/json',
        'X-EventHub-Timestamp': timestamp,
        'X-EventHub-Signature': signature(secret, timestamp, body).toString('hex'),
    } };
}

export function parseSandboxEvent(event, now = Date.now()) {
    const parsed = envelope.safeParse(event);
    if (!parsed.success || Date.parse(parsed.data.occurredAt) > now + 30_000) {
        throw new AppError(422, 'INVALID_PROVIDER_EVENT', 'Invalid sandbox event');
    }
    return parsed.data;
}

export function verifySandboxEvent(secret, body, timestamp, digest, now = Date.now()) {
    if (!Buffer.isBuffer(body) || !/^[0-9]{10}$/.test(timestamp ?? '') || !/^[a-f0-9]{64}$/.test(digest ?? '')
        || Math.abs(now - Number(timestamp) * 1000) > 300_000
        || !timingSafeEqual(signature(secret, timestamp, body), Buffer.from(digest, 'hex'))) {
        throw new AppError(401, 'INVALID_PROVIDER_SIGNATURE', 'Invalid sandbox signature');
    }
    let payload;
    try {
        payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    } catch {
        throw new AppError(400, 'INVALID_JSON', 'Request body contains invalid JSON');
    }
    return parseSandboxEvent(payload, now);
}
