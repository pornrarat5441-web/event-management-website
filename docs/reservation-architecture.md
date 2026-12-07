# EventHub reservation transactions

M4 อ้างอิง D01–D06 และ C19 จากเจ้าของงาน. Transaction graph ของ M3 อยู่บน checkpoint `542f80e9015d877cd03f9865a67b0de3bfddcd5d`.

## Lock audit ก่อน M4

| Operation | Entry และลำดับเดิม | ช่องว่างที่ต้องปิด |
| --- | --- | --- |
| Ticket order และ free issuance | shared advisory key → Event FOR UPDATE → Ticket Type FOR UPDATE → order/item → issuer ล็อก order | ใช้ event lock สำหรับความจุรวมทุกประเภท. ใช้เวลาหลัง locks และรักษาการออกฟรีใน transaction เดียว |
| Ticket cancellation | key → order → payments ตาม ID | ขาด Event lock ที่ใช้กับ booking และ worker. ต้องตรวจ issued ticket, payer และหลักฐาน provider ก่อนเปลี่ยนสถานะ |
| Vendor reserve/reclaim | key → อ่าน Event/Profile → Booth FOR UPDATE → update application/payments เดิม → สร้าง application และ hold | ขาด Event/Profile/category/price locks. Reclaim เข้าจากบูธ แต่ cancellation เข้าจาก application จึงเสี่ยงวงจร deadlock |
| Vendor cancellation | key → application → update pending payments → booth | ต้องเริ่มจาก Event/Booth และใช้ predicate แบบ matching release พร้อมตรวจผล update |
| Ticket/Vendor/Payment expiration | GET ฉายสถานะและ reclaim บูธส่วนหนึ่งภายในการจอง | ต้องใช้ transition เดียวกับ worker, validate relation ก่อนปล่อย และเก็บ anomalies แยกจากการหมดอายุปกติ |
| Organizer publish | key → Event FOR UPDATE (รวม replay authorization) → readiness → update → replay record | ต้องใช้ lock ตัวเดียวกันกับ reservation เพื่อ serialize การเปลี่ยน phase |
| Vendor category replacement | Profile FOR UPDATE → category ตาม ID FOR SHARE → mappings/profile | Vendor booking ต้องอ่านใต้ profile lock และตรวจหมวดที่ ACTIVE ก่อนจอง |
| Dormant Payment initiation | key → application/order → attempt write, อ่านราคาจาก Booth Type | M4 คง HTTP containment. M5 ต้องเริ่มจาก Event/Inventory/Parent และใช้ Decimal snapshot |
| Dormant confirmation/refund/payout | confirmation เริ่มที่ Payment ก่อนเปลี่ยน parent, issue ticket หรือ booth | เป็นลำดับกลับข้างที่ยังใช้งานไม่ได้ใน M4. M5/M6 ต้อง resolve parent ก่อนล็อก money rows และยืนยัน provider evidence |

## Canonical lock order ของ M4

`idempotency advisory key → Event → Vendor Profile / category memberships → Booth / Booth Type หรือ Ticket Type → Application / Order → Payment ตาม ID → Refund → Payout`.

Ticket booking ใช้ Event FOR UPDATE แล้ว Ticket Type. Ticket lifecycle ใช้ Event ก่อน Order. Vendor reserve ใช้ Event FOR SHARE เพื่อประสาน Organizer publish ตามด้วย Vendor Profile FOR SHARE, active categories/mappings FOR SHARE, Booth FOR UPDATE และราคาจาก Booth Type FOR SHARE. Vendor cancel/expire ใช้ Event ก่อน Booth และ Application. การอ่าน candidate IDs ก่อนล็อกมีไว้ระบุ path เท่านั้น ทุก transition อ่านความสัมพันธ์ซ้ำภายใน transaction. Foreign-key checks ใช้ key-share ของ parent rows. Source writes ที่มี inventory lock จะไม่กลับไปขอ event lock ภายหลัง.

เวลาอ้างอิงมาจาก server หลัง locks ที่เกี่ยวข้องครบ โดยใช้ timestamp เดียวสำหรับการตัดสินใจและ writes ของ transition. ไม่มี external network call ภายในธุรกรรม. Payment expiry เข้าจาก parent แล้วล็อก payment rows ตาม ID แม้ candidate จะเป็น payment ID. งาน M5/M6 ต้องรักษา order เดียวกันโดยเริ่มจาก authoritative parent IDs.

### Transaction outcomes

- Ticket cancel and expiry share the order lock and payment locks with `finishTicketOrder`. Before releasing capacity, verify unpaid state, the absence of issued tickets, payment payer/parent, and absence of external evidence. Booking and capacity GETs omit ordinary expired unpaid reservations. Conflicting pending records remain counted against capacity until reconciliation.
- Vendor create locks source price as PostgreSQL Decimal, rechecks time after any reclaim, and assigns the booth with an AVAILABLE-and-unheld predicate. `finishVendorHold` is shared by cancellation, worker expiry and reclaim. It verifies event, booth, application, deadline and unambiguous unpaid state, then changes only the matching hold. A failed row-count check aborts the transaction. A nullable legacy deadline is usable for a release only when the matching booth provides a valid old deadline.
- Independent payment expiry resolves the parent, locks it and its payment rows, and re-reads the selected attempt. A locally expired attempt with no capture evidence may become EXPIRED while the parent remains live. A provider reference, PAID status/timestamp, inconsistent payer/parent/amount, refunds or payout evidence blocks automatic unpaid handling.
- The shared idempotency table stores the successful response with the business transaction. Vendor replay rechecks current owner before returning the old result. The client reads authoritative detail after replay. Concurrent lost responses, distinct keys and stale workers cannot extend the original deadline or replace a newer hold.

## Schema and compatibility

Migration `20261206021500_reservation_integrity` adds `vendor_applications.amount_snapshot DECIMAL(12,2)`, `reservation_expires_at TIMESTAMP(6)`, and `reservation_exceptions`. Both snapshot columns are nullable for preexisting records. The trigger requires valid fields on new inserts and guards both from later mutation. The database check rejects negative, zero and non-finite snapshots. The immutable deadline retains the reservation evidence after clearing a booth deadline. Ticket snapshots and the existing Payment exactly-one-parent check are unchanged.

Four status/deadline/ID indexes support the ordered candidate lanes. The exception primary key `(resource_type, resource_id, reason)` is a stable identifier and prevents duplicates. It covers polymorphic subjects without declaring a false FK to a single parent. No default amount or backfill is applied to old applications. An approved future backfill would need separate evidence review and a narrowly scoped write path around the immutable trigger.

Before any separately authorized shared rollout, inspect legacy evidence using read-only queries, check DDL lock timing and table size, stop older writers that do not populate the new fields, and deploy the matching API and migration together. For rollback, use a compatible server and preserve the new columns and history. A legacy writer cannot continue creating reservations after the trigger is installed.

## Worker runbook

`backend/src/server.js` starts an immediate sweep after the HTTP listener and DB readiness query. Subsequent sweeps use a single timer per process and run after the preceding sweep finishes. SIGINT/SIGTERM stops scheduling, drains current requests and the active sweep, then disconnects Prisma.

| Environment | Default | Behavior |
| --- | --- | --- |
| `RESERVATION_WORKER_ENABLED` | enabled | Set `false` for an effective-state-only test, or during an authorized maintenance window |
| `RESERVATION_SWEEP_INTERVAL_MS` | 30000 | Delay between sweeps, range 100–3600000 ms |
| `RESERVATION_SWEEP_BATCH_SIZE` | 25 | Max candidates per resource lane each sweep, range 1–250 |

Candidate discovery uses persisted deadlines, stable ordering and bounded limits for TICKET_ORDER, VENDOR_APPLICATION, PAYMENT and BOOTH. Each candidate rechecks state in a separate transaction. More than one instance can discover the same ID, with only one effective transition under shared database row locks. There is no worker HTTP endpoint. Within a sweep lock timeout is 2 seconds and transaction timeout is 10 seconds. Known transient DB errors retry the whole transaction up to two more times with backoff. Unsuccessful records are temporarily deferred in that process so other candidates can advance. Permanent exceptions are deduplicated in the DB and omitted from discovery while unresolved. Restart needs only persisted records and the regular startup sweep.

Logs contain structured sweep counts, duration and last successful time, without IDs or financial credentials. Investigate recurring `failed`, `discoveryFailures`, or increasing exceptions before changing batch size. An authorized operator can inspect a selected database using the read-only query below. Closing exceptions and repairing business records require the relevant owner-approved procedure.

```sql
SELECT resource_type, resource_id, reason, detected_at, last_detected_at, resolved_at
FROM reservation_exceptions
WHERE resolved_at IS NULL
ORDER BY detected_at, resource_type, resource_id
LIMIT 50;
```

### PostgreSQL driver warning

`NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all` reproduces the M3 warning with `pg` 8.23.1 and Prisma/`@prisma/adapter-pg` 7.10.1. The stack starts at `pg/lib/client.js` → `PgTransaction.performIO` → `PgTransaction.queryRaw` → generated Prisma interpreter. `rg -n 'Promise\.all' backend/src --glob '!**/generated/**'` finds only parallel password/OTP computation before auth transactions. M4 service queries await results sequentially inside each interactive transaction. Concurrency tests use independent transactions and PostgreSQL lock monitoring. The warning remains reproducible through the adapter and regression cases still demonstrate atomicity and rollback. Verify adapter behavior before any pg 9 or Prisma upgrade.

## M5 payment integration

Payment initiation and receipt processing reuse `lockTicketOrder`, `lockVendorParent` and `lockReservationPayments`. The reservation worker distinguishes pending trusted capture evidence from a contradictory legacy reference. It defers a hold or order while a trusted event is unresolved, then retries discovery. Capture disposition decides whether a receipt preserves an entitlement, requires review, or enters compensation. A compensated late capture does not preserve the expired inventory hold. Existing issued tickets, confirmed holds and legacy anomalies remain protected.

Default configuration preserves the 503 write gates and QR redaction. The internal sandbox runs only when explicitly configured against a verified isolated loopback database. See [Payment architecture](payment-architecture.md) and [Sandbox runbook](payment-sandbox-runbook.md) for activation, recovery and the M6 boundary.

## M6 cancellation and paid hold coordination

An EventHub operator writes CANCELLED and the durable cancellation operation under the exclusive Event lock. The normal booking, payment and review predicates see the gate immediately. Independent cancellation recovery uses per-resource transactions with the same Event, inventory, parent and Payment order. The acceptance time passed to the reservation transitions is sampled with the lock held. Paid protected booths use REFUND_HOLD until trusted revocation applies to the exact assignment. Historical or contradictory evidence is retained for reconciliation. [Financial lock graph and recovery](financial-settlement-architecture.md)
