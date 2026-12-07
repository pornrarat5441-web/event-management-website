import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { deploymentUuid, operatorRole, secretPattern } from './config.js';

const reference = prefix => z.string().regex(new RegExp(`^sbx_${prefix}_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$`));
const id = z.string().regex(/^[1-9][0-9]{0,18}$/).refine(value => value.length < 19 || value <= '9223372036854775807');
const payment = z.union([reference('pi'), z.string().regex(/^PAY-SBX-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)]);
const resources = new Map([
    ['inspect-payment', payment], ['capture', payment],
    ['request-refund', id], ['inspect-refund', reference('rf')], ['complete-refund', reference('rf')],
    ['cancel-event', id], ['inspect-cancellation', id], ['preview-settlement', id], ['create-settlement', id],
    ['inspect-payout', reference('po')], ['complete-payout', reference('po')],
]);
const envelopeSchema = z.strictObject({
    id: deploymentUuid, deploymentId: deploymentUuid, operator: z.string().regex(operatorRole),
    operation: z.string(), resource: z.string(), issuedAt: z.int().positive(), expiresAt: z.int().positive(),
}).refine(envelope => resources.get(envelope.operation)?.safeParse(envelope.resource).success === true);

function digest(key, envelope) {
    const { id, deploymentId, operator, operation, resource, issuedAt, expiresAt } = envelope;
    return createHmac('sha256', key)
        .update(JSON.stringify(['eventhub-hosted-command-v1', deploymentId, operator, id, operation, resource, issuedAt, expiresAt]))
        .digest();
}

export function makeCommand(config, operation, resource, id = randomUUID(), now = Date.now()) {
    const issuedAt = Math.floor(now / 1000);
    const parsed = envelopeSchema.safeParse({
        id, deploymentId: config.manifest.deploymentId, operator: config.role,
        operation, resource, issuedAt, expiresAt: issuedAt + 300,
    });
    if (!parsed.success) throw new Error('Unsupported command, resource, or command UUID');
    return { ...parsed.data, signature: digest(config.key, parsed.data).toString('hex') };
}

export function validateCommand(row, config, now = Date.now()) {
    const parsed = envelopeSchema.safeParse({
        id: row.id, deploymentId: row.deployment_id, operator: row.operator,
        operation: row.operation, resource: row.resource, issuedAt: Number(row.issued_at), expiresAt: Number(row.expires_at),
    });
    if (!parsed.success || parsed.data.deploymentId !== config.manifest.deploymentId) return 'INVALID_COMMAND';
    const key = config.keys.get(parsed.data.operator);
    if (!key || !secretPattern.test(row.signature)
        || !timingSafeEqual(digest(key, parsed.data), Buffer.from(row.signature, 'hex'))) return 'INVALID_COMMAND_SIGNATURE';
    const seconds = Math.floor(now / 1000);
    if (parsed.data.expiresAt <= seconds || parsed.data.issuedAt > seconds + 30
        || parsed.data.expiresAt !== parsed.data.issuedAt + 300) return 'COMMAND_EXPIRED';
    return null;
}

export const commandIdSchema = deploymentUuid;
