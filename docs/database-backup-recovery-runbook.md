# EventHub database backup and recovery

The persistent backup target and protected storage remain pending E01–E03. Current working evidence comes from an isolated PostgreSQL 18 populated migration fixture. The original owner environment backup is preserved and is separate from a database backup.

## Backup before rollout

1. Match the approved project, branch, direct endpoint fingerprint, database, role and backup timestamp. Verify PostgreSQL client compatibility. Export aggregate and schema/migration evidence without user records.
2. Verify Neon Console restore window and branch expiry, and identify a protected backup destination with named access, encryption, retention, and deletion responsibility. Use the least privilege backup role available. Keep provider-management actions within scope granted by the owner.
3. Use direct verified TLS. Supply connection values through an approved secret store and a protected PostgreSQL service file. Set file access to the operator only. Set the PostgreSQL service's `sslmode=verify-full`. The service name below is a placeholder. Keep shell tracing off and omit raw URLs from command output.
4. Back up after quiescing writers where a consistent cutover point is needed. Write the archive outside the repository with access scoped to backup operators.

```bash
umask 077
pg_dump --dbname=service=eventhub-approved-backup --format=custom --file="$EVENTHUB_PRIVATE_BACKUP"
pg_restore --list "$EVENTHUB_PRIVATE_BACKUP" > "$EVENTHUB_PRIVATE_BACKUP.inventory"
openssl dgst -sha256 "$EVENTHUB_PRIVATE_BACKUP"
```

Record archive size/checksum, time, PostgreSQL version, sanitized target identifier and migration inventory in the restricted rollout log. Validate storage encryption and access. A VM disk snapshot is supplementary to a verified PostgreSQL backup and restore plan. [Neon backup FAQ](https://neon.com/faqs)

## Restore rehearsal

Use a new protected target approved for restore or the disposable synthetic fixture below. Confirm the target identity and that the target has no business data before restore.

```bash
pg_restore --dbname=service=eventhub-empty-rehearsal --no-owner --no-privileges --single-transaction --exit-on-error "$EVENTHUB_PRIVATE_BACKUP"
bash backend/integration/run-local-m2.sh m8-backup
```

The synthetic runner creates and validates two databases in its own loopback cluster. It exercises the populated 3→4→6→8 upgrade, backup and restore, compares schema and synthetic rows and sequences, and repeats the M6 catalog and negative-write checks. A protected target rehearsal compares record counts, migration checksums, key relationships and catalog constraints. Keep fault injection on synthetic data. Do not import a real dump into integration fixtures.

## Incident and rollback

A deploy rollback replaces app artifacts and requires the old writer to be compatible with the live schema. A schema rollback or restore is operationally separate. Pause affected writers and isolate any pending booking, refund, cancellation or payout issues. Inventory newer commits in the business ledger since backup and obtain approval before restoring over a persistent database. A roll-forward is preferable when it preserves committed financial facts. Archive evidence and confirm the new readiness and business integrity before reopening. See [rollout plan](database-rollout-plan.md).
