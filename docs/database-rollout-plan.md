# EventHub database rollout plan

Status **Exact Demo rollout authorized. Restricted roles verified. Migrations await the Render identity.** Original, Review and Shadow remain outside the demo. The two historical archives and their protected local restore evidence are retained. [Backup runbook](database-backup-recovery-runbook.md)

## Exact Demo execution approval

| Field | Verified target |
| --- | --- |
| Pinned RC1 | `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9` |
| Organization and plan | `org-aged-snow-86135863`, Free |
| Project | `eventhub-zero-demo`, `soft-glade-06808763`, AWS Singapore, PostgreSQL 18 |
| Root branch | `production`, `br-withered-sky-bi6pxma7`, default, no parent |
| Database | `eventhub_demo`, Neon ID `155379`, SQL catalog OID `16397`, owner `eventhub_demo_owner`, empty `public` catalog |
| Direct endpoint | `ep-divine-salad-biw2k2n0.c-5.ap-southeast-1.aws.neon.tech:5432`, TLS 1.3 with hostname verified |
| Runtime database fingerprint | `8ebff7f2620cc2f5396c3d00ae172e00b6af3b6e27e8aaa01fe8b02da7f4af4f` |

MAIN authorized all eight RC1 migrations, the restricted roles `eventhub_demo_runtime` and `eventhub_operator_demo`, the additive `hosted_demo` control schema with its marker disabled and the repository's synthetic fixtures. Both restricted roles have been created and authenticated against the exact direct TLS endpoint. Prisma reports eight pending migrations and Release Preflight reports `MIGRATION_HISTORY_MISSING`. The existing owner commands validate the full manifest, including the assigned Render Service ID and approved HTTPS origin, before connecting. Record migration history, zero Prisma drift, required catalog objects, restricted grants and fixture integrity after completing the remaining steps. [Hosted Sandbox runbook](hosted-sandbox-operator-runbook.md)

| Starting target | Exact pending migration directories |
| --- | --- |
| Original, 3/8 | `20261206021500_reservation_integrity`, `20261206030000_internal_payment_sandbox`, `20261206034500_sandbox_compensation_guard`, `20261206043000_entitlement_refunds`, `20261206050000_capture_settlement` |
| Review runtime, 6/8 | `20261206043000_entitlement_refunds`, `20261206050000_capture_settlement` |
| Fresh synthetic demo | All eight from the approved release SHA, applied from the Mac after the actual new Neon project/branch/direct endpoint is verified. Install the additive Hosted Sandbox control schema after Prisma and only in the approved demo database. |

## SQL impact

- Reservation SQL adds nullable immutable snapshot/deadline fields, reconciliation table and worker indexes. Existing records without verified snapshots stay historical.
- M5 adds provider tables, unique capture and active attempt keys, and consistency triggers for trusted captures and compensation. Historical rows retain their provenance.
- M6 adds nullable admission suspension and notification deduplication, refund-effect and review protection, a cancellation operation, capture allocations, settlement/payout guards and adjustment tables. No historical payment amounts or capture IDs are fabricated. Some ALTER TABLE and ordinary CREATE INDEX operations acquire locks. Measure duration and blocking on an authorized rehearsal of scenarios representative of the target.
- Review and original differ in orders and applications. Preserve both backup sets as required. A migration upgrades schema units. Decide data preservation or transfer separately.

## Approved rollout procedure

1. Verify approved release SHA, direct endpoint and exact database/project/branch identity, migration checksums, expected pending set and operator migration role.
2. Verify backup and restore rehearsal. Save timestamp, archive checksum, migration count and sanitized aggregate evidence.
3. For a populated target, arrange a maintenance window and quiesce its writers/workers. The approved synthetic target must start empty, with only the intended migration role and no workload. Never import the Original or Review archives into it.
4. Inject the approved direct URL into `EVENTHUB_MIGRATION_DATABASE_URL` through the protected environment. Run `npx --no-install prisma migrate status --config prisma.release.config.ts` from backend and reconcile to the pre-approved inventory. Pending migrations can make this pre-rollout status exit nonzero.
5. With approval and completed preconditions, run the [Hosted Sandbox owner command](hosted-sandbox-operator-runbook.md#3-migrate-and-provision-the-synthetic-demo) `hosted-demo-owner.js migrate` for the synthetic demo. It invokes `prisma migrate deploy` with the verified owner URL and applies the existing migrations in order. On any error, keep business traffic stopped and inspect committed migration and schema state before deciding how to proceed.
6. Run migration status and `npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.release.config.ts`. Check trigger/constraint/index runtime readiness, compare IDs and relationships through sanitized aggregate evidence, and verify exact target compatibility after activating the release.
7. Run `install-inbox` and `provision` for the named demo as documented in the [Hosted Sandbox runbook](hosted-sandbox-operator-runbook.md#3-migrate-and-provision-the-synthetic-demo). The isolated proof uses the same application migrations, control SQL and synthetic provisioner. DB owners control the marker. The runtime and operators have restricted roles.
8. Use the [deployment runbook](deployment-runbook.md) and authorized target smoke. Confirm persisted outcomes of representative flows and worker recovery before promoting.

An app rollback requires compatibility with the live schema and any new writes. If a rollback leaves an older app at risk, keep the write gate closed and prepare roll-forward. Restoring over an existing target needs separate owner approval and assessment of writes since backup.
