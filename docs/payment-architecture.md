# EventHub internal payment sandbox

## Baseline at M4

`payments.routes.js` mounts the shared initiation, webhook and authenticated GET. Both POST handlers return 503. Private reads always redact the QR. Dormant `createPayment` starts from the Order/Application rather than the coordinated Event/inventory lock. Dormant `handleWebhook` starts from Payment and accepts a client-shaped status. That reverses M4's locking order and does not establish durable capture provenance. The existing issuer already checks confirmed Order status under a row lock and issues a ticket and notification in one transaction.

| Boundary | M5 design |
| --- | --- |
| Sandbox provider | Persist intent, provider-originated events and refund operations in PostgreSQL. An internal intent and its Payment commit together using the caller's transaction. Provider simulation runs from an isolated operator CLI. |
| Financial evidence | Use separate attempt, provider event and capture identities. An event can be durable and accepted before application processing. Capture facts are immutable. One legitimate fulfillment per parent and one compensation per eligible capture are database invariants. |
| Lock order | Shared idempotency/event/operation advisory key → Event → inventory when applicable → Order/Application → Payments in ID order → provider intent → Capture → Refund. An unlocked lookup discovers the parent, which is checked again after locking. An internal provider write without a business parent transaction commits separately before delivering a webhook. |
| Trust | Keep the disabled default; enable only on an explicitly selected isolated non-production database. HMAC covers the timestamp and original request bytes. The timestamp limits transport replay while immutable event identity deduplicates delayed delivery. |
| Deadlines | D01 defines the original reservation deadline and P06 requires live entitlement when confirmation locks are held. Capture evidence and entitlement have independent outcomes. |
| Scope | Use M4 reservation expiry and shared ticket issuance. Keep terminal legacy evidence conservative. Limited P08 refunds use a distinct provider operation and trusted completion. Organizer review and general finance stay in M6. |

## Transaction boundaries

- `payments.service.js` validates ownership, ACTIVE account, amount and capacity under `payment-parent.js` and the M4 locks. `createPaymentIntent` uses the open PostgreSQL transaction. Payment, provider intent and HTTP replay identity either all commit or all roll back. Refund and refund intent submission likewise share a database transaction. Neither performs network I/O with business locks held. `GET /api/payments/:paymentId` rereads authorization and QR eligibility, including after an HTTP idempotency replay. The persisted idempotency body holds only the Payment ID.
- `sandbox-provider.js` writes provider state and immutable event facts before signing or delivery. Simulator payment/refund writes coordinate through the parent locks. `sandbox-protocol.js` checks the timestamp and exact raw HMAC before decoding JSON. A webhook must match the durable provider event exactly. Successful acknowledgement is 202 after recording acceptance. The payable outcome is handled by the worker. Durable provider events can be recovered directly from the trusted provider store. The operator can deliberately defer delivery and later replay using a fresh transport timestamp.
- `payment-events.service.js` first persists an immutable capture using the same ancestor locks. The fulfillment transaction independently acquires its advisory and ancestor locks, then rereads Payment and capture. It checks account, event, inventory, amount and deadlines. Ticket issuance, Payment PAID, Order CONFIRMED and the fulfillment link commit together. Vendor fulfillment updates the exact matching Booth plus Application, locks the parent against concurrent attempt and cancellation, and writes a deduplicated notification in the outcome transaction. The unique provider capture reference handles different event IDs for the same capture. The nullable unique fulfillment links cap approved entitlement at one per parent.
- A verified receipt can be recorded for an attempt whose parent expired or was cancelled. `COMPENSATE` records the exact capture amount in its Refund and preserves existing terminal state. `REVIEW` preserves reported currency and amount in the capture and records a reconciliation exception. `PAID` denotes a receipt under sandbox accounting. It persists after full compensation and does not imply fulfillment. Pending trusted events defer M4 expiry in the queue until the worker resolves the receipt. A valid late compensation can release expired capacity through the usual M4 transition.
- The Refund workflow uses a stable reference from `refund_no`, a unique capture link and accepted provider evidence for completion. The provider supports failure and explicit retry using the same Refund and reference. No inventory update is part of compensation. Failure remains visible and keeps a reconciliation record until trusted completion. Both workers use bounded batches, intra-process overlap prevention, independent PostgreSQL locks across instances and graceful shutdown.

## State and recovery

| Record | States and transitions |
| --- | --- |
| Payment | PENDING → PAID, FAILED, EXPIRED or CANCELLED. A later verified receipt can move a local terminal attempt to PAID for accounting. REVIEW evidence keeps the attempt blocked. |
| Provider intent | PENDING → CAPTURED, FAILED or EXPIRED. An authorized synthetic late capture persists a CAPTURED event even after failure or expiry. The deadline and expected satang stay fixed. |
| Trusted event | Provider-recorded → accepted → processed. Failure of business writes leaves `processed_at` null and a backoff deadline. Replays preserve the immutable facts and one outcome per event. |
| Capture | PENDING → FULFILLED, COMPENSATE or REVIEW. The verified facts survive rollback and the final disposition is immutable. Different captures from one intent have separate records. |
| Ticket Order | Valid paid order → CONFIRMED and the existing issuer grants one ticket. Expired/cancelled order retains its state. M4 can persist expiry after the late receipt is classified. |
| Vendor/Booth | Live PENDING_PAYMENT plus matching PAYMENT_HOLD → PAID_PENDING_REVIEW plus RESERVED_PENDING_REVIEW, preserving application assignment and original snapshot. |
| Refund | PENDING → PROCESSING → COMPLETED or FAILED. Explicit sandbox provider recovery can complete the same FAILED obligation. The database requires verified capture and accepted completion evidence. |

`reservation_exceptions` records event content conflicts, incompatible captures, refund failure or submission retry, and uncertain amounts or parents. The recovery worker processes a bounded, ordered lane of events and a bounded Refund lane. A failed event persists retry backoff, and a failed Refund submission is deferred via its reconciliation record. Startup recovery reuses ordinary processing. The M4 worker remains in charge of reservation expiry and matching releases.

## Sandbox activation

`PAYMENT_SANDBOX_ENABLED=true`, `PAYMENT_PROVIDER=internal_sandbox`, and `PAYMENT_WEBHOOK_SECRET` of 32–64 random hex-encoded bytes are all required. NODE_ENV must be `test` or `development`. The runtime also verifies the database name, loopback host and exact data directory. The API also enforces production containment independently of service configuration. Payment status is private and the QR is returned only to the payer with a live parent and eligible attempt. The frontend uses the same status read for both roles and stores neither QR nor authentication credentials. [Sandbox runbook](payment-sandbox-runbook.md)

## M6 resume boundary at the accepted M5 checkpoint

Use the parent-linked `payment_captures` row with outcome `FULFILLED` to identify the legitimate receipt. For Vendor review, start from Application `PAID_PENDING_REVIEW` and the matching Booth `RESERVED_PENDING_REVIEW` under the documented Event → Booth → Application → Payment → Capture → Refund sequence. Preserve reviewer ownership, the original entitlement and each excess or late capture. `createRefundIntent`, verified event processing and owner-scoped Refund reads are available for reuse. The current Compensation guard accepts only `COMPENSATE` captures in the M5 scope. Extending to Organizer rejection needs an explicitly designed and approved transition for the original fulfilled capture before enabling its Refund or booth release.

T41–T42 review, T43–T44 general refund/release and T45 fee, payout and settlement remain pending. C13 still requires policies for Organizer rejection and general refunds, event cancellation, fee, bank details, payout timing and reconciliation/settlement. Organizer list finance APIs, payout reads/mutations and general notification center keep their future milestones.


## M6 extension

F01–F08 complete the shared sandbox architecture for verified entitlement review, general refunds, matching release, immediate admission suspension, recoverable EventHub cancellation and capture-level settlement. The accepted M5 transport, idempotency and database isolation continue to apply. The provider-event table accepts exactly one Payment or Payout parent. Payout events carry exact satang, payout reference, payout/Organizer/Event identity and provider attempt. Trusted confirmation consumes the original durable operation.

The payment recovery worker also runs bounded cancellation and payout claim lanes. An event can be in cancelled state while its cascade or refunds remain outstanding. An entitlement refund stays outstanding after provider failure. Provider-confirmed completion can be replayed for a rolled-back local effect, and permanent stale effects are reconciled without resubmitting money. Default and production sandbox protection stay enforced by the configuration and API boundary.

[Financial settlement architecture and M7 handoff](financial-settlement-architecture.md) · [Protected operator procedures](backoffice-financial-runbook.md)
