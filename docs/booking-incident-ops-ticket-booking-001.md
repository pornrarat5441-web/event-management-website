# OPS-TICKET-BOOKING-001

Owner observation on 6 December 2026, 16:44 Asia/Bangkok, during M6 development at localhost:5173. Craft & Coffee Fest 2026, General Admission (1-Day Pass), 250 THB. The page displayed `An unexpected error occurred`, indicated a pending earlier booking, and changed the button to `ตรวจสอบผลการจองเดิม`. The owner could not proceed to payment. Actual HTTP status and response, backend exception, running source revision and whether an order was committed are unknown.

Owner-reported environment at M7 start was six migrations on temporary `eventhub-m5-review`, three on original Neon, eight in the repository. Source/database mismatch, rollback, a lost response after commit, and booking recovery defects were hypotheses. The owner environment and both Neon databases were outside the execution scope.

## Isolated reproduction

Both commands archived the accepted M6 source/schema from `1e3668fe9608613a589001341fb70f5ada8099e2`, generated Prisma Client 7.10.1 and used separate synthetic PostgreSQL clusters with verified loopback identity and data directory.

| Command and synthetic case | HTTP outcome and persisted result |
| --- | --- |
| `bash backend/integration/run-local-m2.sh m7-baseline-booking`, 8 migrations, free | POST 201 and replay 201. Detail 200. One CONFIRMED Order, one Ticket, one idempotency record, zero Payments. |
| Same command, 8 migrations, 250 THB, disabled | POST 201 and replay 201. Detail 200. One PENDING_PAYMENT Order with original 250.00 and deadline, zero Tickets, one idempotency record. Initiation 503 PAYMENT_PROVIDER_UNAVAILABLE and zero attempts. |
| Same command, 8 migrations, 250 THB, enabled | Same booking and deadline behavior. Initiation 201 and exactly one attempt. |
| `bash backend/integration/run-local-m2.sh m7-m5-compat`, 6 migrations, free | POST 500 INTERNAL_SERVER_ERROR. Zero Orders, Tickets and successful idempotency records. |
| Same command, 6 migrations, 250 THB | POST 201 and replay 201 committed one PENDING_PAYMENT Order at 250.00 and its original deadline and idempotency receipt, with zero tickets. Detail 500 INTERNAL_SERVER_ERROR. Disabled initiation 503 with zero attempts. |

Both commands exited 0 with their respective assertions. M6 order details read fields introduced by its entitlement migration, including `tickets.admission_suspended_at`. Free issuance also writes a notification using the M6 generated schema, which includes `notifications.deduplication_key`. The isolated pre-M6 schema reproduced the failure class. The precise historical root cause and the existence of any Neon Order remain unconfirmed.

## Targeted recovery correction

The M6 UI cleared a stale local key without authoritative history and grouped several error statuses together even on resumed attempts. It also surfaced the raw detail-read error after a write already returned a committed Order ID. Recovery now retains that Order ID and key across reload/navigation, rechecks private current detail, and uses a read-only scoped lookup at the retention boundary. The lookup takes the same request advisory lock, checks the retained hash/evidence, and checks authoritative Order/Ticket history under the Event lock when the receipt is missing. A new request is offered only after safe reconciliation. Standard same-key retry under retention, immutable deadline, C10 and payment boundaries remain applicable.

Classification includes migration/environment incompatibility reproduced, expected disabled Sandbox behavior, and clean booking on the fully migrated accepted implementation. Historical root cause is unconfirmed. This incident remains open for RB01–RB03 target-environment verification during M8.

## M8 read-only update

The original Neon endpoint in the preserved owner backup has the three original migrations. The current runtime endpoint has six. Both have matching recorded checksums for applied migrations and lack `tickets.admission_suspended_at` and `notifications.deduplication_key`. Read-only Prisma comparison found schema drift on both endpoints. Both targets answered a local probe's liveness and database health with 200, while M8 readiness and an Events API read returned 503 `SERVICE_NOT_READY`. The probe used verified direct TLS, read-only connection options, no financial Sandbox and stopped workers.

The active runtime has eight total Orders and the original has five. Aggregate counts cannot link any Order to the historical observation. Actual historical HTTP result, running source and whether that booking committed remain unresolved. RB02/RB03 await the approved target with eight migrations and authorized synthetic booking, recovery and persisted evidence. [Environment inventory](deployment-architecture.md) · [Release gates](release-readiness.md)

## M8 Latest Operational Update — 7 December 2026 (Asia/Bangkok)

The owner corrected `PASSWORD_RESET_URL` and `FRONTEND_URL` and started the backend at `localhost:3000`. The owner reported Release Preflight `MIGRATION_HISTORY_INCOMPATIBLE` with two pending migrations.

- `20261206043000_entitlement_refunds`
- `20261206050000_capture_settlement`

The reported history summary was `changed: []`, `unfinished: 0`, `unexpected: 0`, and `orderMatches: true`. Business APIs returned `SERVICE_NOT_READY` through the Readiness Guard. The owner reported no migration, `DATABASE_URL` switch, source change or preflight override during the check.

The pending set matches the earlier six-of-eight migration incompatibility. This run confirms the guard behavior as reported by the owner. The original booking HTTP result and any persisted Order remain unresolved. RB01–RB03 require identity and migration verification, approved free and 250 THB synthetic bookings, and same-key recovery with persisted outcomes on the dedicated Demo Database. [E06 continuation](agent-progress.md#m8-latest-operational-update-and-e06-continuation--7-december-2026-asiabangkok) · [Release gates](release-readiness.md)
