# EventHub database rollout plan

Status **Blocked pending exact synthetic target execution approval**. Original, Review and Shadow remain outside the demo. Original and Review were inspected and backed up read-only. Their public application schemas were restored locally in a protected cluster. No Neon mutation or migration took place. See [environment and proposed synthetic IDs](deployment-architecture.md#candidate-targets-for-execution-approval) and the [backup runbook](database-backup-recovery-runbook.md).

| Starting target | Exact pending migration directories |
| --- | --- |
| Original, 3/8 | `20261206021500_reservation_integrity`, `20261206030000_internal_payment_sandbox`, `20261206034500_sandbox_compensation_guard`, `20261206043000_entitlement_refunds`, `20261206050000_capture_settlement` |
| Review runtime, 6/8 | `20261206043000_entitlement_refunds`, `20261206050000_capture_settlement` |
| Fresh synthetic demo | All eight from the approved release SHA, applied from the Mac after the actual new Neon project/branch/direct endpoint is verified. Hosted Sandbox control schema, if approved, requires its own reviewed additive change. |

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
5. With approval and completed preconditions run `npx --no-install prisma migrate deploy --config prisma.release.config.ts` once. It applies the existing migrations in order. On any error, keep business traffic stopped and inspect committed migration and schema state before deciding how to proceed.
6. Run migration status and `npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.release.config.ts`. Check trigger/constraint/index runtime readiness, compare IDs and relationships through sanitized aggregate evidence, and verify exact target compatibility after activating the release.
7. Use the [deployment runbook](deployment-runbook.md) and authorized target smoke. Confirm persisted outcomes of representative flows and worker recovery before promoting.

An app rollback requires compatibility with the live schema and any new writes. If a rollback leaves an older app at risk, keep the write gate closed and prepare roll-forward. Restoring over an existing target needs separate owner approval and assessment of writes since backup.
