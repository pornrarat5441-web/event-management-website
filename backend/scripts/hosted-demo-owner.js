import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/index.js';
import { identityQuery, operatorRole, readHostedDatabase, readHostedManifest, verifyHostedIdentity } from '../src/hosted-demo/config.js';
import { advanceHostedSample, provisionHostedSample } from '../src/hosted-demo/provision.js';

const backend = fileURLToPath(new URL('../', import.meta.url));
const operations = new Set(['migrate', 'install-inbox', 'add-operator', 'enable', 'disable', 'provision', 'open-check-in', 'complete-event']);
const [operation, operator, ...extra] = process.argv.slice(2);
const roleRequired = ['install-inbox', 'add-operator'].includes(operation);
let client;
let prisma;
let stage = 'validate-operation';
try {
    if (!operations.has(operation) || extra.length || (roleRequired ? !operatorRole.test(operator ?? '') : operator !== undefined)) {
        throw new Error('Invalid owner operation');
    }
    stage = 'validate-demo-target';
    const manifest = readHostedManifest();
    const config = { manifest, ...readHostedDatabase(process.env.EVENTHUB_HOSTED_OWNER_DATABASE_URL, manifest, /^eventhub_demo_owner$/) };
    client = new pg.Client({ connectionString: config.connectionString, connectionTimeoutMillis: 5000, query_timeout: 8000 });
    await client.connect();
    const { rows: [target] } = await client.query(`
        SELECT current_database() AS database, current_user::text AS role, session_user::text AS session_role,
               pg_get_userbyid(datdba)::text AS owner, to_regclass('hosted_demo.identity') IS NOT NULL AS marked,
               to_regclass('public.users') IS NOT NULL AS existing_app
        FROM pg_database WHERE datname = current_database()
    `);
    if (target?.database !== manifest.databaseName || target.role !== config.role || target.owner !== config.role
        || target.session_role !== config.role) throw new Error('Database owner identity failed');
    if (target.marked) {
        verifyHostedIdentity((await client.query(identityQuery)).rows, config);
    } else if (!['migrate', 'install-inbox'].includes(operation)) {
        throw new Error('Hosted Sandbox marker required');
    } else if (target.existing_app && (await client.query('SELECT EXISTS (SELECT 1 FROM public.users) AS populated')).rows[0].populated) {
        throw new Error('The unmarked demo has application data');
    }
    stage = operation;

    if (operation === 'migrate') {
        const result = spawnSync('npx', ['--no-install', 'prisma', 'migrate', 'deploy', '--config', 'prisma.release.config.ts'], {
            cwd: backend, env: { ...process.env, EVENTHUB_MIGRATION_DATABASE_URL: config.connectionString }, stdio: ['ignore', 'pipe', 'pipe'],
        });
        if (result.status !== 0) throw new Error('Release migration failed');
    } else if (roleRequired) {
        const url = new URL(config.connectionString);
        const file = operation === 'install-inbox' ? 'prisma/hosted-demo-control.sql' : 'prisma/hosted-demo-operator.sql';
        const result = spawnSync('psql', ['-X', '-w', '-v', `manifest=${JSON.stringify(manifest)}`, '-v', `operator_role=${operator}`, '-f', file], {
            cwd: backend, stdio: ['ignore', 'pipe', 'pipe'],
            env: { PATH: process.env.PATH, PGHOST: url.hostname, PGPORT: url.port || '5432', PGDATABASE: manifest.databaseName,
                PGUSER: config.role, PGPASSWORD: decodeURIComponent(url.password), PGSSLMODE: 'verify-full',
                PGSSLROOTCERT: 'system', PGCONNECT_TIMEOUT: '5' },
        });
        if (result.status !== 0) throw new Error('PostgreSQL control schema operation failed');
    } else if (['enable', 'disable'].includes(operation)) {
        const result = await client.query('UPDATE hosted_demo.identity SET enabled = $1 WHERE manifest = $2::jsonb',
            [operation === 'enable', JSON.stringify(manifest)]);
        if (result.rowCount !== 1) throw new Error('Marker changed');
    } else {
        const pool = new pg.Pool({
            connectionString: config.connectionString, max: 2, connectionTimeoutMillis: 5000,
            onConnect: async conn => verifyHostedIdentity((await conn.query(identityQuery)).rows, config),
        });
        prisma = new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: true }) });
        const output = operation === 'provision' ? await provisionHostedSample(prisma, process.env) : await advanceHostedSample(prisma, operation);
        console.log(JSON.stringify(output));
    }
    console.log(`Hosted Sandbox owner operation completed: ${operation}`);
} catch {
    console.error(`Hosted Sandbox owner operation refused or failed: ${stage}`);
    process.exitCode = 1;
} finally {
    await Promise.allSettled([client?.end(), prisma?.$disconnect()]);
}
