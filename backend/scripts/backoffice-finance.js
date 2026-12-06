import { createSettlementDemoFixture, finishSettlementDemoFixture } from '../integration/seed-m6-settlement.mjs';
import { loadPaymentSandbox } from '../src/payments/sandbox-config.js';
import { createPaymentEventsService } from '../src/payments/payment-events.service.js';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { prisma } from '../src/prisma.js';
import { requestTicketRefund } from '../src/ticket-orders/ticket-refunds.service.js';
import { cancelEvent, inspectCancellation } from '../src/finance/event-cancellation.service.js';
import { createSettlement, formatPayout, previewSettlement } from '../src/finance/settlement.service.js';
import { claimPayout } from '../src/finance/payout-recovery.service.js';

async function main() {
    const [command, value, flag, auditReason, ...extra] = process.argv.slice(2);
    const config = await loadPaymentSandbox(prisma);
    if (!config) throw new Error('SANDBOX_UNAVAILABLE');
    const reasonRequired = ['refund-ticket', 'cancel-event'].includes(command);
    if (!/^[1-9][0-9]{0,18}$/.test(value ?? '') || BigInt(value) > 9223372036854775807n || extra.length
        || (reasonRequired ? flag !== '--reason' || !auditReason?.trim() : flag !== undefined)) {
        throw new Error('USAGE');
    }
    const id = BigInt(value);
    const events = createPaymentEventsService({ prisma, config });
    const inspectRefund = async () => {
        const row = await prisma.refunds.findFirstOrThrow({ where: { id, capture_id: { not: null } }, include: { sandbox_intent: true } });
        return { id, status: row.status, reference: row.provider_reference, effect: row.effect,
            providerStatus: row.sandbox_intent?.status ?? null, effectAppliedAt: row.effect_applied_at };
    };
    const inspectPayout = async () => {
        const row = await prisma.payouts.findFirstOrThrow({ where: { id, sandbox: true }, include: { sandbox_intent: true } });
        return { ...formatPayout(row), providerReference: row.provider_reference,
            providerStatus: row.sandbox_intent?.status ?? null, attempt: row.sandbox_intent?.attempt ?? null };
    };
    const commands = {
        'refund-ticket': () => requestTicketRefund(prisma, id, auditReason),
        'cancel-event': () => cancelEvent(prisma, id, auditReason),
        'inspect-cancellation': () => inspectCancellation(prisma, id),
        'prepare-settlement-fixture': () => createSettlementDemoFixture(prisma, config, id),
        'finish-settlement-fixture': () => finishSettlementDemoFixture(prisma, id),
        'settlement-preview': () => previewSettlement(prisma, id),
        'create-settlement': () => createSettlement(prisma, id),
        'inspect-payout': inspectPayout,
        'inspect-refund': inspectRefund,
        'inspect-payment': async () => {
            const row = await prisma.payments.findFirstOrThrow({ where: { id, sandbox: true },
                include: { refunds_payment_id_back: { select: { id: true, status: true, effect: true, provider_reference: true } } } });
            return { id, status: row.status, reference: row.provider_reference, refunds: row.refunds_payment_id_back };
        },
        'retry-payout': () => claimPayout(prisma, id, { retry: true }),
        'inspect-adjustment': () => prisma.financial_adjustments.findUniqueOrThrow({ where: { refund_id: id },
            include: { payout: { select: { event_id: true } } } }),
        'retry-refund': async () => {
            const refund = await prisma.refunds.findFirstOrThrow({ where: { id, capture_id: { not: null } },
                include: { sandbox_intent: true } });
            if (refund.status === 'FAILED' && refund.sandbox_intent?.status === 'FAILED') {
                await createSandboxSimulator(prisma).recordRefund(refund.sandbox_intent.reference, true);
            }
            await events.recoverRefund(id);
            return inspectRefund();
        },
    };
    if (!Object.hasOwn(commands, command)) throw new Error('USAGE');
    const result = await commands[command]();
    console.log(JSON.stringify(result, (_, item) => typeof item === 'bigint' ? String(item) : item));
}

try {
    await main();
} catch (error) {
    if (error.message === 'USAGE') {
        console.error('Specify a command and resource ID. refund-ticket and cancel-event require --reason "text".');
    } else {
        console.error(error.code ?? (/^(SANDBOX_UNAVAILABLE|DEMO_FIXTURE_)/.test(error.message) ? error.message : 'FINANCE_OPERATION_FAILED'));
        if (error.code === 'SETTLEMENT_BLOCKED') console.error(JSON.stringify(error.details));
    }
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}
