import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomBytes, X509Certificate } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { createServer, request as httpsRequest } from 'node:https';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';
import { hashPassword } from '../src/auth/password.js';
import { databaseFingerprint } from '../src/config/runtime.js';
import { startChrome, waitFor } from './chrome-test-client.mjs';

const [mode, port, databaseUrl] = process.argv.slice(2);
const db = await connectLocalTestDatabase();
const api = `http://localhost:${port}`;
const sandboxSecret = randomBytes(32).toString('hex');

async function json(path, options) {
    const response = await fetch(`${api}/api/${path}`, options);
    return { status: response.status, body: await response.json() };
}

async function withServer(overrides, check) {
    const env = { ...process.env, NODE_ENV: 'test', DOTENV_CONFIG_PATH: '/dev/null', PORT: port,
        DATABASE_URL: databaseUrl, FRONTEND_URL: 'http://127.0.0.1:5173', PASSWORD_RESET_URL: 'http://127.0.0.1:5173/reset-password',
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_ISSUER: 'm8-readiness', JWT_AUDIENCE: 'm8-readiness',
        SMTP_HOST: '127.0.0.1', SMTP_PORT: '1', SMTP_USER: 'fixture', SMTP_PASS: 'fixture', SMTP_SECURE: 'false',
        MAIL_FROM: 'fixture@example.invalid', RESERVATION_WORKER_ENABLED: 'true', RESERVATION_SWEEP_INTERVAL_MS: '200',
        PAYMENT_SANDBOX_ENABLED: 'true', PAYMENT_PROVIDER: 'internal_sandbox', PAYMENT_WEBHOOK_SECRET: sandboxSecret,
        EVENTHUB_EXPECTED_DATABASE_FINGERPRINT: databaseFingerprint(new URL(databaseUrl)), ...overrides,
    };
    const child = spawn(process.execPath, ['src/server.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });
    try {
        for (let attempt = 0; attempt < 120; attempt++) {
            if (child.exitCode !== null) throw new Error(`Server exited before health check\n${output}`);
            const health = await json('health').catch(() => null);
            if (health?.status === 200) break;
            await delay(50);
        }
        assert.equal((await json('health')).status, 200);
        await check(() => output);
    } finally {
        if (child.exitCode === null && child.signalCode === null) {
            const closed = once(child, 'exit');
            child.kill();
            await closed;
        }
    }
}

async function blocked(log, reason, expectedConnection = true) {
    const ready = await json('health/ready');
    assert.equal(ready.status, 503);
    assert.deepEqual(ready.body, { status: 'error', database: expectedConnection ? 'connected' : 'unavailable',
        schema: 'unavailable', runtime: 'unavailable', workers: { reservation: 'blocked', paymentRecovery: 'blocked' } });
    const business = await json('events');
    assert.equal(business.status, 503);
    assert.equal(business.body.error, 'SERVICE_NOT_READY');
    assert.equal((await json('payments/webhook', { method: 'POST', body: 'untrusted fixture' })).status, 503);
    assert.match(log(), new RegExp(reason));
    assert.doesNotMatch(log(), /reservation_worker_start|payment_recovery_worker_start/);
    assert.ok(!log().includes(databaseUrl) && !log().includes(sandboxSecret));
}

async function verifyHttpsSession(serveFrontend = false) {
    const directory = await mkdtemp(join(process.cwd(), 'm8-https-fixture-'));
    const keyPath = join(directory, 'test-key.pem');
    const certPath = join(directory, 'test-cert.pem');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=127.0.0.1',
        '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', keyPath, '-out', certPath], { stdio: 'ignore' });
    const key = await readFile(keyPath);
    const cert = await readFile(certPath);
    await writeFile(keyPath, '');
    const fixturePassword = `${randomBytes(16).toString('hex')}Aa1`;
    const actor = await createPublicVisitorFixtures(db, await hashPassword(fixturePassword)).user();

    const seen = new Set();
    const proxy = createServer({ key, cert }, (req, res) => {
        seen.add(new URL(req.url, api).pathname);
        const upstream = httpRequest(api + req.url, { method: req.method, headers: req.headers }, response => {
            res.writeHead(response.statusCode, response.headers);
            response.pipe(res);
        });
        upstream.on('error', () => res.writeHead(502).end());
        req.pipe(upstream);
    });
    proxy.listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const origin = `https://127.0.0.1:${proxy.address().port}`;

    function post(path, { cookie, body = {}, sender = origin } = {}) {
        return new Promise((resolve, reject) => {
            const payload = JSON.stringify(body);
            const req = httpsRequest(`${origin}/api/auth/${path}`, {
                ca: cert, method: 'POST', headers: { origin: sender, 'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(payload), ...(cookie && { cookie }) },
            }, response => {
                response.resume();
                response.once('end', () => resolve({ status: response.statusCode, cookie: response.headers['set-cookie']?.[0] }));
            });
            req.setTimeout(4000, () => req.destroy(new Error('HTTPS fixture request timed out')));
            req.on('error', reject);
            req.end(payload);
        });
    }

    try {
        await withServer({ NODE_ENV: 'production', FRONTEND_URL: origin, PASSWORD_RESET_URL: `${origin}/reset-password`,
            EVENTHUB_SERVE_FRONTEND: String(serveFrontend) }, async () => {
            const login = await post('login', { body: { email: actor.email, password: fixturePassword } });
            assert.equal(login.status, 200);
            assert.ok(login.cookie && ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/api/auth'].every(flag => login.cookie.includes(flag)),
                'HTTPS production refresh cookie properties');
            const original = login.cookie.split(';')[0];
            assert.equal((await post('refresh', { cookie: original, sender: 'https://unapproved.example.invalid' })).status, 403);
            const refreshed = await post('refresh', { cookie: original });
            assert.equal(refreshed.status, 200);
            assert.ok(refreshed.cookie && refreshed.cookie.split(';')[0] !== original, 'Refresh rotates the session cookie');
            const rotated = refreshed.cookie.split(';')[0];
            assert.equal((await post('logout', { cookie: rotated })).status, 204);
            assert.equal((await post('refresh', { cookie: rotated })).status, 401);

            if (serveFrontend) {
                seen.clear();
                const spki = new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' });
                const chrome = await startChrome(join(directory, 'chrome'), {
                    trustedCertificateSpki: createHash('sha256').update(spki).digest('base64'),
                });
                try {
                    const tab = await chrome.tab(await chrome.context());
                    await chrome.send('Page.navigate', { url: `${origin}/login` }, tab);
                    await waitFor(() => chrome.evaluate(tab, 'Boolean(document.querySelector("input[type=password]"))'), 'built login deep link');
                    await waitFor(() => seen.has('/api/auth/refresh'), 'bundled client tried same-origin session recovery');
                    await chrome.send('Page.navigate', { url: `${origin}/events` }, tab);
                    await waitFor(() => seen.has('/api/events'), 'bundled client called the same-origin Events API');
                } finally {
                    chrome.close();
                }
            }
        });
    } finally {
        await new Promise(resolve => { proxy.close(resolve); proxy.closeAllConnections(); });
    }
}

try {
    if (mode === 'm8-readiness-old') {
        await withServer({}, log => blocked(log, 'MIGRATION_HISTORY_INCOMPATIBLE'));
        console.log('PASS actual six-migration schema answers liveness and blocks business routes and both workers');
    } else if (mode === 'm8-render') {
        await verifyHttpsSession(true);
        console.log('PASS built SPA deep links, same-origin Events and session recovery, HTTPS cookie rotation and logout');
    } else {
        await withServer({}, async log => {
            let result;
            for (let attempt = 0; attempt < 60; attempt++) {
                result = await json('health/ready');
                if (result.body.workers.reservation === 'healthy' && result.body.workers.paymentRecovery === 'healthy') break;
                await delay(50);
            }
            assert.deepEqual(result, { status: 200, body: { status: 'ok', database: 'connected', schema: 'ready', runtime: 'ready',
                workers: { reservation: 'healthy', paymentRecovery: 'healthy' } } });
            assert.equal((await json('events')).status, 200);
            assert.match(log(), /reservation_worker_start/);
            assert.match(log(), /payment_recovery_worker_start/);
        });
        console.log('PASS exact generated Client, all migrations, real APIs and both workers agree');

        const migration = '20261206050000_capture_settlement';
        const [original] = await db.$queryRaw`SELECT finished_at FROM _prisma_migrations WHERE migration_name = ${migration}`;
        await db.$executeRaw`UPDATE _prisma_migrations SET finished_at = NULL WHERE migration_name = ${migration}`;
        try {
            await withServer({}, log => blocked(log, 'MIGRATION_HISTORY_INCOMPATIBLE'));
        } finally {
            await db.$executeRaw`UPDATE _prisma_migrations SET finished_at = ${original.finished_at} WHERE migration_name = ${migration}`;
        }
        console.log('PASS unfinished required migration fails closed');

        await db.$executeRaw`ALTER TABLE notifications RENAME COLUMN deduplication_key TO fixture_renamed_key`;
        try {
            await withServer({}, log => blocked(log, 'SCHEMA_OBJECTS_MISSING'));
        } finally {
            await db.$executeRaw`ALTER TABLE notifications RENAME COLUMN fixture_renamed_key TO deduplication_key`;
        }
        console.log('PASS missing critical column with intact migration records fails closed');

        await withServer({ EVENTHUB_EXPECTED_DATABASE_FINGERPRINT: '0'.repeat(64) }, log => blocked(log, 'DATABASE_IDENTITY_MISMATCH'));
        console.log('PASS a valid connection with a mismatched deployment identity fails closed');

        const unreachable = new URL(databaseUrl);
        unreachable.port = '1';
        await withServer({ DATABASE_URL: unreachable.href, EVENTHUB_EXPECTED_DATABASE_FINGERPRINT: databaseFingerprint(unreachable) },
            log => blocked(log, 'DATABASE_PREFLIGHT_FAILED', false));
        console.log('PASS unreachable database leaves only liveness and diagnostics available');

        await withServer({ NODE_ENV: 'production', FRONTEND_URL: 'https://demo.example.invalid',
            PASSWORD_RESET_URL: 'https://demo.example.invalid/reset-password' }, async () => {
            const ready = await json('health/ready');
            assert.equal(ready.status, 200);
            assert.equal(ready.body.workers.paymentRecovery, 'disabled');
            const webhook = await json('payments/webhook', { method: 'POST', body: 'untrusted fixture' });
            assert.equal(webhook.status, 503);
            assert.equal(webhook.body.error, 'PAYMENT_PROVIDER_UNAVAILABLE');
        });
        console.log('PASS corrected schema works after restart and production still rejects the local simulator');

        await verifyHttpsSession();
        console.log('PASS production HTTPS proxy preserves secure cookie flags, origin checks, refresh rotation and logout');
    }
} finally {
    await db.$disconnect();
}
