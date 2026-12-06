import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { lockPaymentParent, satang } from './payment-parent.js';
import { sandboxProvider } from './sandbox-config.js';
import { parseSandboxEvent } from './sandbox-protocol.js';

export const sandboxReference = prefix => `sbx_${prefix}_${randomUUID()}`;

export function createPaymentIntent(tx, payment) {
    return tx.sandbox_payment_intents.create({ data: {
        payment_id: payment.id, reference: payment.provider_reference,
        amount_satang: satang(payment.amount), expires_at: payment.qr_expires_at,
    } });
}

export function createRefundIntent(tx, refund, reference) {
    return tx.sandbox_refund_intents.upsert({
        where: { refund_id: refund.id }, update: {},
        create: { refund_id: refund.id, reference, amount_satang: satang(refund.amount) },
    });
}

const intentNotFound = () => new AppError(404, 'SANDBOX_INTENT_NOT_FOUND', 'Sandbox intent not found');

async function storeProviderEvent(tx, paymentId, fields, { delayMs = 0, manual = false } = {}) {
    const now = new Date();
    const facts = parseSandboxEvent({
        occurredAt: now.toISOString(), ...fields, provider: sandboxProvider, eventId: sandboxReference('evt'),
    });
    return tx.sandbox_payment_events.create({ data: {
        event_key: facts.eventId, payment_id: paymentId, kind: facts.type, facts,
        deliver_at: manual ? null : new Date(+now + delayMs),
    } });
}

export function createSandboxSimulator(prisma) {
    async function recordPayment(reference, kind, options = {}) {
        return prisma.$transaction(async tx => {
            const initial = await tx.sandbox_payment_intents.findUnique({ where: { reference }, include: { payment: true } });
            if (!initial || !await lockPaymentParent(tx, initial.payment)) throw intentNotFound();
            const intent = await tx.sandbox_payment_intents.findUniqueOrThrow({ where: { reference } });
            const now = new Date();
            const capture = kind === 'CAPTURED';
            const type = kind === 'PAYMENT_FAILED' ? 'FAILED' : 'EXPIRED';
            const existing = await tx.sandbox_payment_events.findFirst({ where: {
                AND: [{ facts: { path: ['paymentReference'], equals: reference } }, { facts: { path: ['type'], equals: kind } }],
            }, orderBy: { id: 'asc' } });
            if (existing && !options.additional) return existing;
            if ((!capture && intent.status !== 'PENDING') || (kind === 'PAYMENT_EXPIRED' && intent.expires_at > now)) {
                throw new AppError(409, 'INVALID_STATE', 'Sandbox intent cannot enter that state');
            }
            await tx.sandbox_payment_intents.update({ where: { reference }, data: { status: capture ? 'CAPTURED' : type } });
            return storeProviderEvent(tx, initial.payment_id, {
                paymentReference: reference, type: kind,
                ...(capture && {
                    captureReference: sandboxReference('cap'),
                    amountSatang: options.amountSatang ?? String(intent.amount_satang), currency: options.currency ?? 'THB',
                }),
            }, options);
        });
    }

    async function recordRefund(reference, success, options = {}) {
        return prisma.$transaction(async tx => {
            const initial = await tx.sandbox_refund_intents.findUnique({ where: { reference }, include: {
                refund: { include: { payment_relation: true, capture: true } },
            } });
            if (!initial?.refund.capture || !await lockPaymentParent(tx, initial.refund.payment_relation)) throw intentNotFound();
            const intent = await tx.sandbox_refund_intents.findUniqueOrThrow({ where: { reference } });
            const type = success ? 'REFUND_COMPLETED' : 'REFUND_FAILED';
            const existing = await tx.sandbox_payment_events.findFirst({ where: {
                AND: [{ facts: { path: ['refundReference'], equals: reference } }, { facts: { path: ['type'], equals: type } }],
            }, orderBy: { id: 'asc' } });
            if (existing) return existing;
            if (intent.status === 'COMPLETED') throw new AppError(409, 'INVALID_STATE', 'Refund is already completed');
            await tx.sandbox_refund_intents.update({ where: { reference }, data: { status: success ? 'COMPLETED' : 'FAILED' } });
            return storeProviderEvent(tx, initial.refund.payment_id, {
                paymentReference: initial.refund.payment_relation.provider_reference,
                type, captureReference: initial.refund.capture.reference, refundReference: reference,
                amountSatang: String(intent.amount_satang), currency: 'THB',
            }, options);
        });
    }

    async function repeatCapture(eventId, options = {}) {
        const existing = await prisma.sandbox_payment_events.findUnique({ where: { event_key: eventId } });
        if (existing?.facts.type !== 'CAPTURED') throw intentNotFound();
        return storeProviderEvent(prisma, existing.payment_id, existing.facts, options);
    }

    return { recordPayment, recordRefund, repeatCapture };
}
