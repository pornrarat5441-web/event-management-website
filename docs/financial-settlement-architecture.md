# EventHub M6 review and settlement

The [approved F01–F08 policies](agent-decisions.md#มติที่เจ้าของอนุมัติสำหรับ-m6) apply to the isolated internal sandbox. All financial movements are simulated.

## Review and the original receipt

The legitimate receipt is the THB `FULFILLED` capture with the exact unique fulfillment link, an accepted processed provider event, and matching Payment, payer, parent snapshot and durable provider intent. Extra receipts remain separately identified by capture. Organizer review takes the owned Event lock and rechecks the Organizer, Application and matching booth, with the clock sampled after lock waits and provenance checks. Approval records reviewer and timestamps, confirms the Application and reserves the booth. Rejection records the reason, places that booth in `REFUND_HOLD`, and creates the original capture's refund. Review notification and HTTP idempotency response commit with the outcome. A contending same key can receive `REQUEST_IN_PROGRESS`; after commit the same payload replays.

## Refund and admission

`refunds.capture_id` remains unique. `NONE` is compensation and leaves entitlement unchanged. `RELEASE_BOOTH` revokes a Vendor entitlement; `REVOKE_TICKET` revokes a Visitor entitlement. The refund guard checks capture identity, outcome, currency and full amount. The recovery lane submits through the original provider reference. Accepted provider confirmation, current matching intent and the database guard establish `COMPLETED`. Failure keeps the obligation outstanding.

- A rejected or cancellation-affected paid Application keeps the physical booth in `REFUND_HOLD`. Completion updates only that event, booth and assignment, requires one affected row and records `effect_applied_at`. A missing or newer assignment records a reconciliation exception. A completed refund remains visible even when the effect requires reconciliation.
- A confirmed unused paid ticket is suspended by `tickets.admission_suspended_at` in the refund transaction. Detail stops exposing the QR and `canUseAdmission` rejects old credentials. On trusted completion the ticket and order become `REFUNDED`. Used history and C10 are retained. Failed refunds keep suspension. Free tickets affected by cancellation become `CANCELLED` without a financial obligation.
- Event cancellation writes one `event_cancellations` operation and `events.status=CANCELLED` under the Event lock. Publication history is preserved under C02. A separate bounded sweep processes each pending order, paid unused ticket and applicable Vendor booking in its own transaction. Resource terminal states, refund links and exceptions retain progress across restart. Provider events, outstanding refunds and exceptions remain visible in operator status. A permanent anomaly does not block unrelated candidates. Cancellation may close an unsettled COMPLETED event. Under the same lock it can invalidate a READY payout with no provider intent. Claimed, historical and finalized settlements require lifecycle or payout reconciliation.

## Lock order

| Operation | Lock sequence |
| --- | --- |
| Review | HTTP idempotency advisory → owned Event exclusive and Organizer relationship → Booth → Application → Payment attempts in ID order → capture/refund checks → payout protection as applicable |
| Ticket refund | Event exclusive → Order → Payments → Ticket rows in ID order → capture/refund checks → payout protection |
| Worker fulfillment, expiry and refund completion | Provider event advisory where applicable → Event (shared for ordinary Vendor parent) → Booth/Application or Order → Payments → intent, Capture and Refund. Matching booth effects use the locked Booth. Ticket effects use the same exclusive Event/Order boundary. |
| Event cancellation | Event exclusive to commit the gate and operation. Each cascade item then takes Event exclusive → canonical parent locks → writes the effect and notification. |
| Settlement, submission and confirmation | Event exclusive → read protected inventory and capture population → Payout and capture allocations or durable intent. Confirmation begins with the same provider-event advisory key as capture and refund handling. |
| Adjustment record | Event exclusive and the same parent/capture protection as entitlement refund → paid allocation check → Refund → Adjustment in one transaction. |

The provider originates immutable receipt, refund and payout event facts in the protected sandbox database. The worker accepts these durable provider records and applies local effects. The webhook verifies raw-body HMAC and timestamp and compares the entire payload to the provider record. Provider actions and customer reads use the existing identity guard. No external transfer occurs inside these transactions.

## Settlement snapshot and recovery

A read-only preview reports event-wide verified THB receipts, completed refunds, unresolved obligations, earlier settlements and the proposed batch. A new batch needs a valid Organizer, persisted COMPLETED state and elapsed end time. Unresolved reservations, Vendor reviews, receipts or provider events, failure, disagreements, missing provenance and existing financial exceptions block eligibility. THB only. Gross and refunds sum the same verified capture set in integer satang, including fully compensated receipts that contribute exactly zero. The platform fee is zero. Allocation history is capture-specific. A partial unique index protects active allocations and snapshots must equal their allocated amounts.

| Boundary | Persisted evidence |
| --- | --- |
| Prepared | READY with immutable totals, unique capture allocation set and stable sandbox reference. |
| Invalidated before claim | FAILED with `invalidated_at`. Releases only the prepared allocation locks, keeping the earlier allocation rows and snapshot for audit. |
| Claimed | Revalidate population while holding Event. One durable provider intent and PROCESSING commit atomically. A conflicting entitlement refund waits for payout reconciliation. |
| Provider accepted, outcome uncertain to app | The original intent and immutable provider event retain provider status. Processing resumes from the durable event, even if the HTTP response was lost. |
| Definitive failure | Trusted FAILED event. After revalidation an operator retries the original intent/reference with a new attempt number. |
| Verified complete | PAID requires accepted matching provider evidence. The payout, source allocations and confirmation history are immutable. Later authorized ticket refund creates an open, deduplicated adjustment referencing the unchanged batch and original capture. |
| Zero net | READY with `no_transfer_at`, shown as NO_TRANSFER. No provider reference, intent or fabricated confirmation. The accounting snapshot and allocations remain durable. |

## Migration and legacy compatibility

`20261206043000_entitlement_refunds` adds reviewer identity, admission suspension, notification deduplication, the cancellation operation, explicit refund effects and strengthened refund/review guards. `20261206050000_capture_settlement` adds the capture ledger, adjustments, sandbox payout intent and receipt link, partial uniqueness and deferred aggregate guards. Legacy payout item identities and Payment-level links are preserved. Legacy refunds and payouts remain distinguishable from verified sandbox records. No historical amounts or capture links were backfilled. Unknown provenance, unsupported currency, amount mismatch, contradictory evidence, used-ticket exceptions and post-payout adjustment execution require reconciliation.

These M6 migrations were run against disposable loopback PostgreSQL only. Before any separately authorized shared rollout, review old-writer compatibility, DDL locks, record sizes and provenance, and coordinate application and schema versions.

## M7 resume boundary

Use [admission-eligibility.js](../backend/src/tickets/admission-eligibility.js) for the same core predicate as private Ticket Detail. Ticket states are ACTIVE, USED, CANCELLED, EXPIRED and REFUNDED. Order states are PENDING_PAYMENT, CONFIRMED, EXPIRED, CANCELLED and REFUNDED. `checked_in_at` preserves usage. Apply C12-approved time window and owned-event authorization, then atomically recheck Event → Order → Ticket and set `USED` and `checked_in_at` once. Keep token resolution inside the backend, with no token in the URL, list, logs or browser storage.

Reuse the existing notifications table and `financialNotification` in [entitlement-refunds.service.js](../backend/src/payments/entitlement-refunds.service.js). M6 writes VENDOR_APPLICATION, REFUND, EVENT and PAYOUT, alongside prior PAYMENT and TICKET writes. Use `deduplication_key` for new business effects. Organizer financial aggregates are available in [organizer-finance.service.js](../backend/src/finance/organizer-finance.service.js). General analytics, attendees, scanner, notification center/list/mark-read and C14 scope remain pending. Relevant remaining acceptance IDs are T46 for check-in behavior, T48 for notification delivery/UI, T53/T54 for supporting Organizer/check-in journeys and release-wide T55/T56. T47's C12-dependent validity terms remain open.
