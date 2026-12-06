import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../utils/app-error.js';

export const operatorRole = /^eventhub_operator_[a-z0-9_]{1,24}$/;
export const runtimeRole = 'eventhub_demo_runtime';
export const secretPattern = /^[0-9a-f]{64}$/;
export const deploymentUuid = z.uuidv4().refine(value => value === value.toLowerCase());
const protectedHosts = new Set(['acf68e071c7c', 'c4d92e8bf00c', 'ee31ab705e70']);
const manifestSchema = z.strictObject({
    deploymentId: deploymentUuid,
    projectName: z.literal('eventhub-zero-demo'),
    projectId: z.string().regex(/^[a-z0-9-]{1,100}$/).refine(id => id !== 'mute-rain-75303628'),
    branchId: z.string().regex(/^br-[a-z0-9-]{1,100}$/),
    databaseHost: z.string().regex(/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ap-southeast-1\.aws\.neon\.tech$/),
    databaseName: z.literal('eventhub_demo'),
    renderServiceId: z.string().regex(/^srv-[a-z0-9]+$/),
    origin: z.string().regex(/^https:\/\/eventhub-zero-demo(?:-[a-z0-9]+)?\.onrender\.com$/),
});

function invalid() {
    throw new Error('Hosted Sandbox configuration refused');
}

function readJson(value) {
    try {
        return JSON.parse(value);
    } catch {
        return invalid();
    }
}

export function readHostedManifest(env = process.env) {
    const parsed = manifestSchema.safeParse(readJson(env.EVENTHUB_HOSTED_MANIFEST));
    if (!parsed.success) return invalid();
    const manifest = parsed.data;
    const hostTag = createHash('sha256').update(manifest.databaseHost).digest('hex').slice(0, 12);
    if (manifest.databaseHost.split('.')[0].endsWith('-pooler') || protectedHosts.has(hostTag)) return invalid();
    return manifest;
}

export function readHostedDatabase(value, manifest, rolePattern) {
    const url = URL.parse(value ?? '');
    if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) || !url.password || url.hash
        || url.hostname !== manifest.databaseHost || (url.port && url.port !== '5432')
        || url.pathname !== '/eventhub_demo' || url.search !== '?sslmode=verify-full'
        || !rolePattern.test(url.username)) return invalid();
    return { connectionString: url.href, role: url.username };
}

export function loadHostedRuntime(env = process.env) {
    if (env.EVENTHUB_HOSTED_SANDBOX_ENABLED === undefined || env.EVENTHUB_HOSTED_SANDBOX_ENABLED === 'false') return null;
    const manifest = readHostedManifest(env);
    if (env.EVENTHUB_HOSTED_SANDBOX_ENABLED !== 'true' || env.NODE_ENV !== 'production' || env.RENDER !== 'true'
        || env.RENDER_SERVICE_NAME !== 'eventhub-zero-demo' || env.RENDER_SERVICE_ID !== manifest.renderServiceId
        || URL.parse(env.RENDER_EXTERNAL_URL ?? '')?.origin !== manifest.origin || env.FRONTEND_URL !== manifest.origin
        || env.EVENTHUB_SERVE_FRONTEND !== 'true' || env.PAYMENT_SANDBOX_ENABLED !== 'false'
        || !['true', 'false'].includes(env.EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH)) return invalid();
    const database = readHostedDatabase(env.DATABASE_URL, manifest, /^eventhub_demo_runtime$/);
    const secretHex = env.PAYMENT_WEBHOOK_SECRET;
    if (!secretPattern.test(secretHex ?? '')) return invalid();
    const parsed = z.record(z.string().regex(operatorRole), z.string().regex(secretPattern))
        .safeParse(readJson(env.EVENTHUB_HOSTED_OPERATOR_KEYS));
    if (!parsed.success || !Object.keys(parsed.data).length
        || new Set([secretHex, ...Object.values(parsed.data)]).size !== Object.keys(parsed.data).length + 1) return invalid();
    return {
        ...database, manifest, stopped: env.EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH === 'true',
        keys: new Map(Object.entries(parsed.data).map(([role, key]) => [role, Buffer.from(key, 'hex')])),
        payment: { secret: Buffer.from(secretHex, 'hex'), qrLifetimeMs: 300_000, recoveryMs: 15_000, requireSignedEvents: true },
    };
}

export function loadHostedOperator(env = process.env) {
    const manifest = readHostedManifest(env);
    const database = readHostedDatabase(env.EVENTHUB_OPERATOR_DATABASE_URL, manifest, operatorRole);
    if (!secretPattern.test(env.EVENTHUB_OPERATOR_KEY ?? '')) return invalid();
    return { ...database, manifest, key: Buffer.from(env.EVENTHUB_OPERATOR_KEY, 'hex') };
}

export const identityQuery = `
    SELECT manifest, enabled, current_database() AS database_name,
           current_user::text AS current_role, session_user::text AS session_role
    FROM hosted_demo.identity
`;

export function verifyHostedIdentity(rows, config) {
    const [row] = rows;
    const marker = manifestSchema.safeParse(row?.manifest);
    if (rows.length !== 1 || !marker.success || row.database_name !== config.manifest.databaseName
        || row.current_role !== config.role || row.session_role !== config.role
        || Object.entries(config.manifest).some(([key, value]) => marker.data[key] !== value)) {
        throw new AppError(503, 'HOSTED_IDENTITY_MISMATCH', 'Hosted Sandbox identity check failed');
    }
    return row.enabled === true && config.stopped !== true;
}

export async function hostedFinanceEnabled(prisma, config) {
    const rows = await prisma.$queryRawUnsafe(identityQuery);
    return verifyHostedIdentity(rows, config);
}

export async function requireHostedFinance(prisma, config) {
    const enabled = await hostedFinanceEnabled(prisma, config).catch(() => false);
    if (!enabled) throw new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Payment sandbox is unavailable');
}
