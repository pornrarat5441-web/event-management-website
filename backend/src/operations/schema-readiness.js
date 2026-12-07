import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { Prisma } from '../generated/prisma/index.js';

const sourceSchema = new URL('../../prisma/schema.prisma', import.meta.url);
const generatedSchema = new URL('../generated/prisma/schema.prisma', import.meta.url);
const migrationsDir = new URL('../../prisma/migrations/', import.meta.url);

const criticalUniqueIndexes = [
    'idempotency_keys_user_id_http_method_request_path_idempoten_key', 'notifications_deduplication_key_key',
    'payments_sandbox_provider_reference_key', 'payments_sandbox_active_order_key', 'payments_sandbox_active_application_key',
    'refunds_capture_id_key', 'payouts_active_sandbox_event_key', 'payout_capture_active_key',
];
const criticalIndexes = [
    'ticket_orders_status_payment_due_at_id_idx', 'vendor_applications_status_reservation_expires_at_id_idx',
    'booths_status_hold_expires_at_id_idx', 'payments_status_qr_expires_at_id_idx', 'sandbox_payment_event_queue_idx',
];
const criticalConstraints = ['f:refunds_capture_id_fkey', 'c:refunds_effect_check', 'c:sandbox_payout_terms'];
const criticalTriggers = [
    'vendor_applications.vendor_reservation_snapshot_guard', 'vendor_applications.immutable_vendor_review',
    'payments.sandbox_payment_terms', 'payment_captures.immutable_sandbox_capture', 'payment_captures.sandbox_capture_links',
    'refunds.sandbox_compensation_terms', 'payouts.immutable_payout_snapshot', 'payouts.sandbox_payout_allocation_totals',
    'sandbox_payout_intents.sandbox_payout_intent_terms', 'payout_capture_allocations.capture_allocation_terms',
    'payout_capture_allocations.sandbox_payout_capture_totals', 'sandbox_payment_events.immutable_sandbox_event',
    'sandbox_payment_events.immutable_sandbox_event_payout',
];

function normalize(schema) {
    const blocks = schema.matchAll(/^(model|enum|generator|datasource|view|type)\s+(\w+)\s*\{\s*\r?\n([\s\S]*?)^\}/gm);
    return JSON.stringify([...blocks].map(([, kind, name, content]) => {
        const lines = content.split('\n').map(line =>
            (line.match(/"(?:\\.|[^"\\])*"|[^\s"]+/g) ?? []).join(' '))
            .filter(line => line && !line.startsWith('//'));
        // Prisma's generator moves model attributes to the end of a block and aligns columns.
        return [`${kind}:${name}`, kind === 'enum' ? lines : lines.sort()];
    }).sort(([first], [second]) => first.localeCompare(second)));
}

async function releaseArtifacts() {
    const [source, generated, dirs] = await Promise.all([
        readFile(sourceSchema, 'utf8'), readFile(generatedSchema, 'utf8'), readdir(migrationsDir, { withFileTypes: true }),
    ]);
    const names = dirs.filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    const expected = await Promise.all(names.map(async name => {
        const sql = await readFile(new URL(`${name}/migration.sql`, migrationsDir));
        return { name, checksum: createHash('sha256').update(sql).digest('hex') };
    }));
    return { compatibleClient: normalize(source) === normalize(generated), expected };
}

async function missingObjects(prisma) {
    const columns = await prisma.$queryRaw`
        SELECT table_name || '.' || column_name AS name FROM information_schema.columns WHERE table_schema = 'public'
    `;
    const expectedColumns = Prisma.dmmf.datamodel.models.flatMap(model => model.fields
        .filter(field => field.kind !== 'object')
        .map(field => `${model.dbName ?? model.name}.${field.dbName ?? field.name}`));
    const indexes = await prisma.$queryRaw`
        SELECT i.relname AS name, x.indisunique AS "unique"
        FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid
        JOIN pg_namespace n ON n.oid = i.relnamespace
        WHERE n.nspname = 'public' AND x.indisvalid AND x.indisready
    `;
    const constraints = await prisma.$queryRaw`
        SELECT c.contype::text || ':' || c.conname AS name FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = 'public' AND c.convalidated
    `;
    const triggers = await prisma.$queryRaw`
        SELECT c.relname || '.' || t.tgname AS name FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND t.tgenabled IN ('O', 'A')
    `;
    function missing(expected, actual) {
        const set = new Set(actual.map(row => row.name));
        return expected.filter(name => !set.has(name));
    }
    return {
        columns: missing(expectedColumns, columns), indexes: missing(criticalIndexes, indexes),
        uniqueIndexes: missing(criticalUniqueIndexes, indexes.filter(row => row.unique)),
        constraints: missing(criticalConstraints, constraints), triggers: missing(criticalTriggers, triggers),
    };
}

export async function checkReleaseSchema(prisma, config) {
    if (!config.databaseIdentityMatches) return { code: 'DATABASE_IDENTITY_MISMATCH' };
    let artifacts;
    try {
        artifacts = await releaseArtifacts();
    } catch {
        return { code: 'RELEASE_ARTIFACTS_UNAVAILABLE' };
    }
    if (!artifacts.compatibleClient || !artifacts.expected.length) return { code: 'PRISMA_CLIENT_OR_RELEASE_MISMATCH' };

    const [identity] = await prisma.$queryRaw`
        SELECT current_database() AS database, current_schema() AS schema,
               to_regclass('public._prisma_migrations') IS NOT NULL AS "hasHistory"
    `;
    if (identity.database !== config.databaseName || identity.schema !== 'public') return { code: 'DATABASE_IDENTITY_MISMATCH' };
    if (!identity.hasHistory) return { code: 'MIGRATION_HISTORY_MISSING' };

    const history = await prisma.$queryRaw`
        SELECT migration_name AS name, checksum, finished_at IS NOT NULL AS finished
        FROM public._prisma_migrations WHERE rolled_back_at IS NULL ORDER BY started_at, id
    `;
    const expectedNames = new Set(artifacts.expected.map(row => row.name));
    const applied = new Map(history.map(row => [row.name, row]));
    const pending = artifacts.expected.filter(row => !applied.get(row.name)?.finished).map(row => row.name);
    const changed = artifacts.expected.filter(row => applied.has(row.name) && applied.get(row.name).checksum !== row.checksum)
        .map(row => row.name);
    const unfinished = history.filter(row => !row.finished).length;
    const unexpected = history.filter(row => !expectedNames.has(row.name)).length + history.length - applied.size;
    const orderMatches = history.filter(row => row.finished && expectedNames.has(row.name))
        .every(({ name }, index) => name === artifacts.expected[index]?.name);
    if (pending.length || changed.length || unfinished || unexpected || !orderMatches) {
        return { code: 'MIGRATION_HISTORY_INCOMPATIBLE', pending, changed, unfinished, unexpected, orderMatches };
    }

    const missing = await missingObjects(prisma);
    if (Object.values(missing).some(names => names.length)) return { code: 'SCHEMA_OBJECTS_MISSING', missing };
    return { code: 'READY' };
}
