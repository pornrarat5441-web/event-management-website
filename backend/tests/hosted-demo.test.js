import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { loadHostedOperator, loadHostedRuntime, verifyHostedIdentity } from '../src/hosted-demo/config.js';
import { createHostedMailer } from '../src/hosted-demo/mailer.js';
import { makeCommand, validateCommand } from '../src/hosted-demo/protocol.js';

const manifest = {
    deploymentId: randomUUID(), projectName: 'eventhub-zero-demo', projectId: 'demo-fixture',
    branchId: 'br-demo-fixture', databaseHost: 'ep-demo-fixture.ap-southeast-1.aws.neon.tech',
    databaseName: 'eventhub_demo', renderServiceId: 'srv-fixture', origin: 'https://eventhub-zero-demo.onrender.com',
};
const role = 'eventhub_operator_demo';
const key = randomBytes(32);
const connection = user => `postgresql://${user}:fixture@${manifest.databaseHost}/eventhub_demo?sslmode=verify-full`;
const env = {
    EVENTHUB_HOSTED_MANIFEST: JSON.stringify(manifest),
    EVENTHUB_OPERATOR_DATABASE_URL: connection(role), EVENTHUB_OPERATOR_KEY: key.toString('hex'),
    DATABASE_URL: connection('eventhub_demo_runtime'),
    EVENTHUB_HOSTED_SANDBOX_ENABLED: 'true', EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH: 'false',
    RENDER: 'true', RENDER_SERVICE_NAME: 'eventhub-zero-demo', RENDER_SERVICE_ID: manifest.renderServiceId,
    RENDER_EXTERNAL_URL: manifest.origin, FRONTEND_URL: manifest.origin, NODE_ENV: 'production',
    EVENTHUB_SERVE_FRONTEND: 'true', PAYMENT_SANDBOX_ENABLED: 'false', PAYMENT_WEBHOOK_SECRET: randomBytes(32).toString('hex'),
    EVENTHUB_HOSTED_OPERATOR_KEYS: JSON.stringify({ [role]: key.toString('hex') }),
};

describe('Hosted Sandbox target configuration', () => {
    it('requires the dedicated Render runtime and exactly the named Neon direct endpoint with verified TLS', () => {
        expect(loadHostedRuntime({ NODE_ENV: 'production', PAYMENT_SANDBOX_ENABLED: 'true' })).toBeNull();
        expect(loadHostedRuntime(env)).toMatchObject({ manifest, role: 'eventhub_demo_runtime', payment: { requireSignedEvents: true } });
        expect(loadHostedOperator(env)).toMatchObject({ manifest, role });
        for (const override of [
            { NODE_ENV: 'development' }, { RENDER: 'false' }, { RENDER_SERVICE_ID: 'srv-other' },
            { RENDER_EXTERNAL_URL: 'https://unrelated.onrender.com' }, { PAYMENT_SANDBOX_ENABLED: 'true' },
            { PAYMENT_WEBHOOK_SECRET: env.EVENTHUB_OPERATOR_KEY }, { EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH: undefined },
            { EVENTHUB_HOSTED_OPERATOR_KEYS: '{}' }, { DATABASE_URL: env.EVENTHUB_OPERATOR_DATABASE_URL },
            { EVENTHUB_HOSTED_MANIFEST: JSON.stringify({ ...manifest, projectId: 'mute-rain-75303628' }) },
        ]) {
            expect(() => loadHostedRuntime({ ...env, ...override })).toThrow('configuration refused');
        }
        const original = env.EVENTHUB_OPERATOR_DATABASE_URL;
        for (const bad of [undefined, original.replace('verify-full', 'require'), original.replace('ep-demo-fixture.', 'ep-demo-fixture-pooler.'),
            original.replace(manifest.databaseHost, '127.0.0.1'), original.replace('eventhub_demo?', 'eventhub_test?'),
            original.replace(manifest.databaseHost, 'ep-original.ap-southeast-1.aws.neon.tech'),
            original.replace('/eventhub_demo?', '/prisma-shadow?'), original.replace(role, 'eventhub_demo_runtime'),
            original + '&host=elsewhere', original + '&sslmode=disable']) {
            expect(() => loadHostedOperator({ ...env, EVENTHUB_OPERATOR_DATABASE_URL: bad })).toThrow('configuration refused');
        }
    });

    it('refuses an identity mismatch and requires both enable controls', () => {
        const runtime = loadHostedRuntime(env);
        const row = { manifest, enabled: true, database_name: 'eventhub_demo', current_role: runtime.role, session_role: runtime.role };
        expect(verifyHostedIdentity([row], runtime)).toBe(true);
        expect(verifyHostedIdentity([{ ...row, enabled: false }], runtime)).toBe(false);
        expect(verifyHostedIdentity([row], loadHostedRuntime({ ...env, EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH: 'true' }))).toBe(false);
        for (const rows of [[], [row, row], [{ ...row, manifest: { ...manifest, branchId: 'br-other' } }],
            [{ ...row, session_role: role }], [{ ...row, database_name: 'eventhub_test' }]]) {
            expect(() => verifyHostedIdentity(rows, runtime)).toThrow('identity check failed');
        }
    });
});

it('signs command ID, target, operator, operation, resource and time without additional inputs', () => {
    const now = Date.now();
    const captureRef = `sbx_pi_${randomUUID()}`;
    const command = makeCommand(loadHostedOperator(env), 'capture', captureRef, randomUUID(), now);
    const runtime = loadHostedRuntime(env);
    const row = { id: command.id, deployment_id: command.deploymentId, operator: role, operation: 'capture',
        resource: command.resource, issued_at: command.issuedAt, expires_at: command.expiresAt, signature: command.signature };
    expect(validateCommand(row, runtime, now)).toBeNull();
    for (const override of [{ id: randomUUID() }, { resource: `sbx_pi_${randomUUID()}` }, { operation: 'inspect-payment' },
        { issued_at: row.issued_at + 1 }, { expires_at: row.expires_at - 1 }]) {
        expect(validateCommand({ ...row, ...override }, runtime, now)).toBe('INVALID_COMMAND_SIGNATURE');
    }
    expect(validateCommand({ ...row, deployment_id: randomUUID() }, runtime, now)).toBe('INVALID_COMMAND');
    expect(validateCommand(row, runtime, now + 300_000)).toBe('COMMAND_EXPIRED');
    expect(() => makeCommand(loadHostedOperator(env), 'capture', '1')).toThrow();
    expect(() => makeCommand(loadHostedOperator(env), 'complete-refund', captureRef)).toThrow();
});

it('limits hosted SMTP verification and sends to the chosen mode and authorized emails', async () => {
    const mailer = { verifyTransport: vi.fn(), sendVerificationOtp: vi.fn(), sendPasswordReset: vi.fn() };
    const smtp = { SMTP_HOST: 'smtp-relay.brevo.com', SMTP_PORT: '2525', SMTP_SECURE: 'false' };
    const payload = { email: 'fixture@example.com' };
    await expect(createHostedMailer(mailer, {}).sendVerificationOtp(payload)).rejects.toThrow('recipient unavailable');
    const verify = createHostedMailer(mailer, { ...smtp, EVENTHUB_HOSTED_SMTP_MODE: 'verify' });
    verify.verifyTransport();
    await expect(verify.sendPasswordReset(payload)).rejects.toThrow('recipient unavailable');
    const approved = createHostedMailer(mailer, { ...smtp, EVENTHUB_HOSTED_SMTP_MODE: 'approved',
        EVENTHUB_HOSTED_SMTP_RECIPIENTS: 'fixture@example.com' });
    await approved.sendVerificationOtp(payload);
    await expect(approved.sendPasswordReset({ email: 'unapproved@example.com' })).rejects.toThrow('recipient unavailable');
    expect(mailer.verifyTransport).toHaveBeenCalledOnce();
    expect(mailer.sendVerificationOtp).toHaveBeenCalledExactlyOnceWith(payload);
    expect(mailer.sendPasswordReset).not.toHaveBeenCalled();
});
