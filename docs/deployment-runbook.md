# EventHub deployment and operations runbook

Target, credentials, domain, hosted Sandbox and external SMTP await E04–E08. Use a deployment job with an approved SHA and secret injection. Pin a Node version supported by the release dependencies and validate from the artifacts. Tests here used Node 26.9.0 and Prisma 7.10.1.

## Build and configuration

```bash
npm --prefix frontend ci
VITE_API_URL=https://<approved-origin> VITE_ORGANIZER_CONTACT_EMAIL=<contact-address> npm --prefix frontend run build

cd backend
npm ci --ignore-scripts
npx --no-install prisma validate --config prisma.release.config.ts
npx --no-install prisma generate --config prisma.release.config.ts
```

Include `backend/prisma/schema.prisma`, `backend/prisma/migrations`, generated Client artifacts, runtime dependencies and backend source in the release image. Prisma CLI uses explicitly injected `EVENTHUB_MIGRATION_DATABASE_URL` for migration commands under the [database rollout plan](database-rollout-plan.md). Publish only `frontend/dist` on the frontend. Build with visible configuration confined to origin and public contact information.

| Layer | Expected keys or settings |
| --- | --- |
| Backend | `NODE_ENV=production`, `PORT`, `FRONTEND_URL=https://<approved-origin>`, `PASSWORD_RESET_URL=https://<approved-origin>/reset-password`. The last two share an origin. |
| PostgreSQL | `DATABASE_URL` for runtime, `EVENTHUB_EXPECTED_DATABASE_FINGERPRINT` for the approved runtime endpoint, `sslmode=verify-full` for remote production. Keep migration credentials separate. Ensure the runtime role can read `public._prisma_migrations` and required business fields. |
| Auth | `JWT_ACCESS_SECRET` as a 32-byte value encoded in hex, `JWT_ISSUER`, `JWT_AUDIENCE`. Keep secrets out of Vite. |
| SMTP | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. Existing mailer requires TLS and rejects Ethereal in production. |
| Workers | `RESERVATION_WORKER_ENABLED`, `RESERVATION_SWEEP_INTERVAL_MS`, `RESERVATION_SWEEP_BATCH_SIZE` as operational choices. Verify bounded sweeps and restart evidence. The current financial worker runs only in the accepted local sandbox. |
| Proxy and SPA | Proxy `/api/*` unchanged to the loopback Node listener. Serve built assets and SPA fallback for deep links. Keep the HTTPS origin consistent with the backend. Do not cache API or reset responses. Verify real client IP handling and limiter behavior as part of proxy acceptance. |

Generate the fingerprint from an already verified, externally injected runtime URL. This command displays only the digest and assumes the secret is in the execution-session environment.

```bash
node --input-type=module -e 'import { databaseFingerprint } from "./src/config/runtime.js"; console.log(databaseFingerprint(new URL(process.env.DATABASE_URL)))'
```

## Start and verify

From backend, start with `npm start` through the approved service supervisor. Use the supervisor to stop via SIGTERM and confirm graceful worker shutdown. Restart after correcting a boot-time compatibility issue. Keep normal API traffic off until ready. A reverse proxy or deployment target should use readiness for cutover, with liveness as a separate process probe.

```bash
curl --fail --silent --show-error 'https://<approved-origin>/api/health'
curl --fail --silent --show-error 'https://<approved-origin>/api/health/db'
curl --fail --silent --show-error 'https://<approved-origin>/api/health/ready'
```

A connected database can be incompatible. Compare the readiness schema and worker fields, startup preflight logs and latest sweep counters. Startup checks identify pending/changed migrations, missing objects or mismatched environment identity. Health responses omit internal details. Decline business traffic during a failed preflight. Verify SPA paths, cookie attributes, CORS, configured origins, trusted HTTPS and external mail only after the corresponding approval.

## Maintenance

- For unexpected pending booking, preserve the request key and inspect authenticated Order history and recovery. Read existing reservation exceptions and reuse the authorized workflow. Keep exception rows through diagnosis.
- For refund, cancellation, settlement/payout and adjustment inspection, use authorized operator access. Existing CLI commands and resource states are documented in the [financial runbook](backoffice-financial-runbook.md). Those commands use the local sandbox today. Hosted operator execution awaits [security approval](hosted-sandbox-security.md).
- Watch worker restart and discovery failures. Record sweep outcomes and age of last successful run. Review persisted obligations and exceptions before replaying an existing event.
- Rotate credentials through the target secret store with deployment coordination. Preserve signature validation, verify authorized sessions after auth-key rotation, and account for pending signed inbox events before rotating the simulator key.
- For a broken deployment, roll back to a known-compatible SHA (including generated Client), keep the write gate closed where compatibility is uncertain, and follow the [recovery runbook](database-backup-recovery-runbook.md). Keep a timeline and sanitized request IDs for booking incidents.
