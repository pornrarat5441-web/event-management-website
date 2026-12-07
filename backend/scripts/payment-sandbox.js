import { prisma } from '../src/prisma.js';
import { loadPaymentSandbox } from '../src/payments/sandbox-config.js';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';

async function main() {
    const [command, reference, ...options] = process.argv.slice(2);
    const config = await loadPaymentSandbox(prisma);
    if (!config) throw new Error('Sandbox requires explicit non-production configuration and a verified loopback eventhub_test cluster');
    const url = URL.parse(process.env.EVENTHUB_SANDBOX_API_ORIGIN ?? 'http://localhost:3000');
    if (!url || url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)
        || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Sandbox webhook delivery requires a loopback HTTP origin');
    }
    const simulator = createSandboxSimulator(prisma);

    async function deliver(row) {
        if (!row) throw new Error('Sandbox event not found');
        const response = await fetch(new URL('/api/payments/webhook', url), {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000), ...signSandboxEvent(config.secret, row.facts),
        });
        await response.body?.cancel();
        if (response.status !== 202) throw new Error(`Sandbox event ${row.event_key} remains durable; delivery returned HTTP ${response.status}`);
        console.log(JSON.stringify({ event: row.event_key, accepted: true }));
    }

    if (command === 'inspect') {
        const intent = await prisma.sandbox_payment_intents.findUniqueOrThrow({ where: { reference }, include: {
            payment: { include: { captures: { include: { refund: true } } } },
        } });
        console.log(JSON.stringify({ reference, status: intent.status, amountSatang: String(intent.amount_satang),
            paymentId: String(intent.payment_id), captures: intent.payment.captures.map(row => ({
                reference: row.reference, outcome: row.outcome, currency: row.currency, amountSatang: String(row.amount_satang),
                refund: row.refund ? { reference: row.refund.provider_reference, status: row.refund.status } : null,
            })) }));
        return;
    }
    if (command === 'inspect-refund') {
        const intent = await prisma.sandbox_refund_intents.findUniqueOrThrow({ where: { reference }, include: { refund: true } });
        console.log(JSON.stringify({ reference, providerStatus: intent.status, recordedStatus: intent.refund.status }));
        return;
    }
    if (command === 'deliver-pending') {
        const rows = await prisma.sandbox_payment_events.findMany({
            where: { accepted_at: null, deliver_at: { lte: new Date() } }, orderBy: { id: 'asc' }, take: 25,
        });
        for (const row of rows) await deliver(row);
        return;
    }
    if (command === 'replay') {
        await deliver(await prisma.sandbox_payment_events.findUnique({ where: { event_key: reference } }));
        return;
    }

    const manual = options.includes('--hold');
    const safeOptions = { manual, additional: options.includes('--additional') };
    const paymentActions = { capture: 'CAPTURED', fail: 'PAYMENT_FAILED', expire: 'PAYMENT_EXPIRED' };
    let row;
    if (Object.hasOwn(paymentActions, command)) row = await simulator.recordPayment(reference, paymentActions[command], safeOptions);
    else if (command === 'repeat-capture') row = await simulator.repeatCapture(reference, safeOptions);
    else if (command === 'refund-complete' || command === 'refund-fail') row = await simulator.recordRefund(reference, command === 'refund-complete', safeOptions);
    else if (command === 'payout-complete' || command === 'payout-fail') row = await simulator.recordPayout(reference, command === 'payout-complete', safeOptions);
    else throw new Error('Usage: payment-sandbox.js inspect|capture|fail|expire|replay|repeat-capture|inspect-refund|refund-complete|refund-fail|payout-complete|payout-fail|deliver-pending <reference> [--hold] [--additional]');

    if (manual) console.log(JSON.stringify({ event: row.event_key, delivery: 'held' }));
    else await deliver(row);
}

try {
    await main();
} catch (error) {
    const guidance = /^(Sandbox|Usage: payment-sandbox)/.test(error.message) ? error.message : 'Sandbox operation failed';
    console.error(error.code ? `Sandbox operation failed (${error.code})` : guidance);
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}
