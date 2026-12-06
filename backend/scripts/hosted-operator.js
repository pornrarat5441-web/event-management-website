import pg from 'pg';
import { loadHostedOperator } from '../src/hosted-demo/config.js';
import { parseOperatorArgs, runOperatorCommand } from '../src/hosted-demo/operator.js';

let client;
try {
    const config = loadHostedOperator();
    const action = parseOperatorArgs(config, process.argv.slice(2));
    client = new pg.Client({ connectionString: config.connectionString, connectionTimeoutMillis: 5000, query_timeout: 8000 });
    await client.connect();
    const record = await runOperatorCommand(client, config, action);
    console.log(JSON.stringify(record));
    if (action.command && record.status === 'QUEUED') {
        // The readiness request contains no database credentials, command or HMAC.
        await fetch(new URL('/api/health/ready', config.manifest.origin), { redirect: 'error', signal: AbortSignal.timeout(8000) })
            .then(response => response.body?.cancel())
            .catch(() => console.error('Command recorded. The Render wake probe did not complete.'));
    }
} catch {
    console.error('Hosted Sandbox operator request refused. Check target, credentials, command and inbox status.');
    process.exitCode = 1;
} finally {
    await client?.end().catch(() => {});
}
