import { AppError } from '../utils/app-error.js';
import { cancelEvent, inspectCancellation } from '../finance/event-cancellation.service.js';
import { createSettlement, inspectSettlement, settlementSummary } from '../finance/settlement.service.js';
import { createPaymentEventsService } from '../payments/payment-events.service.js';
import { createSandboxSimulator } from '../payments/sandbox-provider.js';
import { signSandboxEvent } from '../payments/sandbox-protocol.js';
import { lockEvent } from '../reservations/reservation-locks.js';
import { requestTicketRefund } from '../ticket-orders/ticket-refunds.service.js';
import { hostedFinanceEnabled } from './config.js';
import { validateCommand } from './protocol.js';

// These services share the command's transaction. A retry cannot leave behind an unsigned
// fact or commit an effect while losing its command result.
function inTransaction(tx) {
    return new Proxy(tx, {
        get(target, property) {
            if (property === '$transaction') return run => run(tx);
            return Reflect.get(target, property, target);
        },
    });
}

function missingResource() {
    throw new AppError(404, 'SANDBOX_RESOURCE_NOT_FOUND', 'Sandbox resource not found');
}

async function getPaymentIntent(tx, resource) {
    const where = resource.startsWith('PAY-SBX-') ? { payment: { payment_no: resource } } : { reference: resource };
    const intent = await tx.sandbox_payment_intents.findFirst({ where, include: { payment: true } });
    if (!intent) return missingResource();
    return intent;
}

async function execute(tx, row, config) {
    const db = inTransaction(tx);
    const { operation, resource } = row;
    const simulator = createSandboxSimulator(db);
    const manual = { manual: true };
    const reason = 'HOSTED_SANDBOX_OPERATOR';
    let event;
    switch (operation) {
        case 'capture': {
            const intent = await getPaymentIntent(tx, resource);
            event = await simulator.recordPayment(intent.reference, 'CAPTURED', manual);
            break;
        }
        case 'complete-refund':
            event = await simulator.recordRefund(resource, true, manual);
            break;
        case 'complete-payout':
            event = await simulator.recordPayout(resource, true, manual);
            break;
        case 'inspect-payment': {
            const intent = await getPaymentIntent(tx, resource);
            return { paymentId: String(intent.payment_id), status: intent.payment.status, providerStatus: intent.status,
                amountSatang: String(intent.amount_satang), currency: 'THB' };
        }
        case 'inspect-refund': {
            const refund = await tx.refunds.findUnique({ where: { refund_no: resource } });
            if (!refund?.capture_id) return missingResource();
            return { refundId: String(refund.id), status: refund.status, effect: refund.effect };
        }
        case 'inspect-payout': {
            const payout = await tx.payouts.findUnique({ where: { provider_reference: resource }, include: { sandbox_intent: true } });
            if (!payout?.sandbox) return missingResource();
            return { payoutId: String(payout.id), status: payout.status, providerStatus: payout.sandbox_intent?.status ?? null,
                amountSatang: payout.net_amount.times(100).toFixed(0), currency: 'THB' };
        }
        case 'request-refund': {
            const result = await requestTicketRefund(db, BigInt(resource), reason);
            return { outcome: result.outcome, refundReference: result.refund?.refundNo ?? null };
        }
        case 'cancel-event': {
            const cancellation = await cancelEvent(db, BigInt(resource), reason);
            return { cancellationId: cancellation.operation_key };
        }
        case 'inspect-cancellation': {
            const result = await inspectCancellation(tx, BigInt(resource));
            return { cancellationId: result.operation_key, complete: result.complete, resourceCandidates: result.resourceCandidates,
                outstandingRefunds: result.outstandingRefunds, unprocessedProviderEvents: result.unprocessedProviderEvents,
                exceptions: result.exceptions };
        }
        case 'preview-settlement': {
            const eventId = BigInt(resource);
            if (!await lockEvent(tx, eventId)) return missingResource();
            const row = await tx.events.findUniqueOrThrow({ where: { id: eventId } });
            return settlementSummary(await inspectSettlement(tx, row));
        }
        case 'create-settlement': {
            const result = await createSettlement(db, BigInt(resource));
            const payout = await tx.payouts.findUniqueOrThrow({ where: { id: BigInt(result.id) } });
            return { payoutId: result.id, outcome: result.outcome, payoutReference: payout.provider_reference };
        }
        default:
            throw new Error('Unimplemented Hosted Sandbox operation');
    }
    if (event.deliver_at) {
        throw new AppError(409, 'NON_HOSTED_PROVIDER_FACT', 'Provider fact was not created in the hosted profile');
    }
    const { body, headers } = signSandboxEvent(config.payment.secret, event.facts);
    await createPaymentEventsService({ prisma: db, config: config.payment })
        .receive(body, headers['X-EventHub-Timestamp'], headers['X-EventHub-Signature']);
    return { eventId: event.event_key, status: 'ACCEPTED_FOR_RECOVERY' };
}

export function createHostedInbox({ prisma, config }) {
    async function processNext() {
        let claimed;
        try {
            return await prisma.$transaction(async tx => {
                if (!await hostedFinanceEnabled(tx, config)) return false;
                const [row] = await tx.$queryRaw`
                    SELECT id::text, deployment_id::text, operator::text, operation, resource, issued_at, expires_at, signature, attempts
                    FROM hosted_demo.inbox WHERE status = 'QUEUED' AND retry_at <= clock_timestamp()
                    ORDER BY submitted_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
                `;
                if (!row) return false;
                claimed = row;
                const invalid = validateCommand(row, config);
                const result = invalid ? { code: invalid } : await execute(tx, row, config);
                await tx.$executeRaw`
                    UPDATE hosted_demo.inbox SET status = ${invalid ? 'REJECTED' : 'SUCCEEDED'}, result = ${JSON.stringify(result)}::jsonb,
                        attempts = attempts + 1, completed_at = clock_timestamp() WHERE id = ${row.id}::uuid
                `;
                return true;
            }, { timeout: 15_000 });
        } catch (error) {
            if (!claimed) throw error;
            // The command and every effect above have rolled back together, or were both
            // committed before a lost acknowledgment. Update only the still-queued attempt.
            const rejected = error instanceof AppError && error.status >= 400 && error.status < 500;
            const status = rejected ? 'REJECTED' : claimed.attempts >= 2 ? 'RECONCILIATION_REQUIRED' : 'QUEUED';
            const code = rejected ? error.code : status === 'QUEUED' ? 'RETRY_SCHEDULED' : 'RECONCILIATION_REQUIRED';
            await prisma.$transaction(async tx => {
                if (!await hostedFinanceEnabled(tx, config)) return;
                await tx.$executeRaw`
                    UPDATE hosted_demo.inbox SET status = ${status}, result = ${JSON.stringify({ code })}::jsonb, attempts = attempts + 1,
                        retry_at = clock_timestamp() + interval '15 seconds',
                        completed_at = CASE WHEN ${status} = 'QUEUED' THEN NULL ELSE clock_timestamp() END
                    WHERE id = ${claimed.id}::uuid AND status = 'QUEUED' AND attempts = ${claimed.attempts}
                `;
            });
            return true;
        }
    }

    return {
        async sweep() {
            let commands = 0;
            while (commands < 10 && await processNext()) commands++;
            return { commands };
        },
    };
}

export function createHostedRecovery({ prisma, config, paymentEvents }) {
    const inbox = createHostedInbox({ prisma, config });
    const enabled = () => hostedFinanceEnabled(prisma, config);

    return async function recover() {
        if (!await enabled()) return { disabled: true };
        const result = await inbox.sweep();
        return await enabled() ? { ...result, ...await paymentEvents.sweep() } : result;
    };
}
