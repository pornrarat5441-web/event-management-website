import { identityQuery, verifyHostedIdentity } from './config.js';
import { commandIdSchema, makeCommand } from './protocol.js';

async function status(client, id) {
    const { rows } = await client.query(`
        SELECT id, operation, resource, status, attempts, submitted_at, completed_at, result
        FROM hosted_demo.inbox WHERE id = $1::uuid
    `, [id]);
    return rows[0] ?? null;
}

export function parseOperatorArgs(config, args) {
    if (args[0] === 'submit' && [3, 4].includes(args.length)) {
        return { command: makeCommand(config, args[1], args[2], args[3]) };
    }
    if (args[0] === 'status' && args.length === 2 && commandIdSchema.safeParse(args[1]).success) {
        return { id: args[1] };
    }
    throw new Error('Usage: hosted-operator.js submit OPERATION RESOURCE [UUID] | status UUID');
}

export async function runOperatorCommand(client, config, { id, command }) {
    await client.query('BEGIN');
    try {
        const enabled = verifyHostedIdentity((await client.query(identityQuery)).rows, config);
        let record = await status(client, command?.id ?? id);
        if (command && !record) {
            if (!enabled) throw new Error('Hosted Sandbox is disabled');
            await client.query(`
                INSERT INTO hosted_demo.inbox (id, deployment_id, operation, resource, issued_at, expires_at, signature)
                VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING
            `, [command.id, command.deploymentId, command.operation, command.resource, command.issuedAt, command.expiresAt, command.signature]);
            record = await status(client, command.id);
        }
        if (!record || (command && (record.operation !== command.operation || record.resource !== command.resource))) {
            throw new Error('Hosted Sandbox command unavailable');
        }
        await client.query('COMMIT');
        return record;
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
    }
}
