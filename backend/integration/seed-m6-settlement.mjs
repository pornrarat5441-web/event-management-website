import { randomUUID } from 'node:crypto';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';

export async function createSettlementDemoFixture(prisma, config, organizerProfileId) {
    const organizer = await prisma.organizer_profiles.findFirstOrThrow({ where: {
        id: organizerProfileId, user_relation: { role: 'ORGANIZER', account_status: 'ACTIVE' },
    } });
    const fixtures = createPublicVisitorFixtures(prisma, 'synthetic-unusable-password-hash');
    const buyer = await fixtures.user();
    const event = await fixtures.event(organizer, { title: 'M6 Sandbox Settlement Fixture', published_at: new Date() });
    const type = await fixtures.ticketType(event, { price: '12.34' });
    const reserved = await createTicketOrdersService({ prisma }).createTicketOrder({
        userId: buyer.id, idempotencyKey: randomUUID(), body: { eventId: String(event.id), ticketTypeId: String(type.id) },
    });
    const paid = await createPaymentsService({ prisma, config }).createPayment({
        userId: buyer.id, role: 'VISITOR', idempotencyKey: randomUUID(), body: { ticketOrderId: reserved.body.data.id },
    });
    const payment = await prisma.payments.findUniqueOrThrow({ where: { id: BigInt(paid.body.data.id) } });
    const simulator = createSandboxSimulator(prisma);
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
    await simulator.recordPayment(payment.provider_reference, 'CAPTURED', { additional: true });
    return {
        eventId: event.id, orderId: reserved.body.data.id, paymentId: payment.id,
        instructions: 'Complete the excess compensation, then run finish-settlement-fixture for this event.',
    };
}

export function finishSettlementDemoFixture(prisma, eventId) {
    return prisma.$transaction(async tx => {
        const [event] = await tx.$queryRaw`
            SELECT e.id, e.status FROM events e WHERE e.id = ${eventId}
            AND e.title = 'M6 Sandbox Settlement Fixture' AND e.slug LIKE 'm2-%' FOR UPDATE OF e
        `;
        if (!event || event.status !== 'PUBLISHED') throw new Error('DEMO_FIXTURE_NOT_FOUND');
        const exact = await tx.payments.findMany({ where: { ticket_order_relation: { event_id: eventId } },
            include: { ticket_order_relation: { include: { user_relation: { select: { password_hash: true } } } },
                captures: { include: { refund: true } } } });
        const [payment] = exact;
        if (exact.length !== 1 || payment.ticket_order_relation.user_relation.password_hash !== 'synthetic-unusable-password-hash'
            || payment.ticket_order_relation.status !== 'CONFIRMED' || payment.captures.length !== 2
            || !payment.captures.some(capture => capture.outcome === 'FULFILLED')
            || !payment.captures.some(capture => capture.outcome === 'COMPENSATE' && capture.refund?.status === 'COMPLETED')) {
            throw new Error('DEMO_FIXTURE_NOT_READY');
        }
        await tx.events.update({ where: { id: eventId }, data: {
            status: 'COMPLETED', start_at: new Date(Date.now() - 120000), end_at: new Date(Date.now() - 60000),
        } });
        return { eventId, status: 'COMPLETED' };
    });
}
