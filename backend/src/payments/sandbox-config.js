export const sandboxProvider = 'internal_sandbox';

export async function loadPaymentSandbox(prisma, env = process.env) {
    if (env.PAYMENT_SANDBOX_ENABLED !== 'true' || env.PAYMENT_PROVIDER !== sandboxProvider
        || !['test', 'development'].includes(env.NODE_ENV)) return null;

    const secret = env.PAYMENT_WEBHOOK_SECRET;
    const directory = env.EVENTHUB_TEST_DATA_DIRECTORY;
    const qrLifetimeMs = Number(env.PAYMENT_SANDBOX_QR_LIFETIME_MS ?? 300_000);
    const recoveryMs = Number(env.PAYMENT_SANDBOX_RECOVERY_MS ?? 5000);
    if (!secret || !/^(?:[a-f0-9]{2}){32,64}$/i.test(secret) || !directory
        || !Number.isSafeInteger(qrLifetimeMs) || qrLifetimeMs < 1000 || qrLifetimeMs > 900_000
        || !Number.isSafeInteger(recoveryMs) || recoveryMs < 100 || recoveryMs > 300_000) return null;

    const url = URL.parse(env.DATABASE_URL ?? '');
    if (!url || !['postgresql:', 'postgres:'].includes(url.protocol)
        || url.hostname !== '127.0.0.1' || url.pathname !== '/eventhub_test' || url.search || url.hash) return null;

    const [identity] = await prisma.$queryRaw`
        SELECT current_database() AS database, host(inet_server_addr()) AS host,
               current_setting('data_directory') AS directory
    `;
    if (identity?.database !== 'eventhub_test' || identity.host !== '127.0.0.1' || identity.directory !== directory) return null;
    return { secret: Buffer.from(secret, 'hex'), qrLifetimeMs, recoveryMs };
}
