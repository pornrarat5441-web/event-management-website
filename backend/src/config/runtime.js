import { createHash } from 'node:crypto';

const isLoopback = host => ['localhost', '127.0.0.1', '[::1]'].includes(host);

export function databaseFingerprint(url) {
    return createHash('sha256').update(JSON.stringify([
        url.hostname, url.port || '5432', decodeURIComponent(url.pathname.slice(1)),
    ])).digest('hex');
}

export function loadRuntimeConfig(env = process.env) {
    const production = env.NODE_ENV === 'production';
    const serveFrontend = env.EVENTHUB_SERVE_FRONTEND === 'true';
    if (serveFrontend && !production) throw new Error('Serving the React build requires NODE_ENV=production');
    const frontendUrl = URL.parse(env.FRONTEND_URL ?? (production ? '' : 'http://localhost:5173'));
    if (!frontendUrl || frontendUrl.href !== `${frontendUrl.origin}/`
        || !['http:', 'https:'].includes(frontendUrl.protocol)
        || (production && frontendUrl.protocol !== 'https:')) {
        throw new Error('FRONTEND_URL must be a bare HTTP(S) origin and use HTTPS in production');
    }
    if (serveFrontend && env.RENDER === 'true' && URL.parse(env.RENDER_EXTERNAL_URL ?? '')?.origin !== frontendUrl.origin) {
        throw new Error('FRONTEND_URL must match the Render service origin');
    }

    const db = URL.parse(env.DATABASE_URL ?? '');
    if (!db || !['postgres:', 'postgresql:'].includes(db.protocol) || !db.hostname || db.pathname.length < 2
        || ['host', 'hostaddr', 'port', 'database', 'dbname', 'socket'].some(key => db.searchParams.has(key))) {
        throw new Error('DATABASE_URL must name one PostgreSQL endpoint and database');
    }
    const databaseName = decodeURIComponent(db.pathname.slice(1));
    const tlsModes = db.searchParams.getAll('sslmode');
    if (production && !isLoopback(db.hostname) && (tlsModes.length !== 1 || tlsModes[0] !== 'verify-full')) {
        throw new Error('Remote production DATABASE_URL must use sslmode=verify-full');
    }

    const expectedFingerprint = env.EVENTHUB_EXPECTED_DATABASE_FINGERPRINT;
    const resetUrl = URL.parse(env.PASSWORD_RESET_URL ?? '');
    if (!resetUrl || resetUrl.origin !== frontendUrl.origin || resetUrl.pathname !== '/reset-password') {
        throw new Error('PASSWORD_RESET_URL must point to /reset-password on FRONTEND_URL');
    }

    const port = Number(env.PORT ?? 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port');

    return {
        production, serveFrontend, port, frontendUrl: frontendUrl.origin, databaseName,
        databaseIdentityMatches: (!production && expectedFingerprint === undefined)
            || expectedFingerprint === databaseFingerprint(db),
    };
}
