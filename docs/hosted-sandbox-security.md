# EventHub hosted Sandbox security proposal

Status **Blocked pending E04–E06**. This document defines a decision for M8. Runtime still rejects the current local Sandbox in normal production and on Neon. Existing HMAC verification and the isolated test boundary are active.

| Threat | Proposed controls and acceptance |
| --- | --- |
| Demo against an operational database | Dedicated synthetic cluster/DB and separate roles, networking and secret store. Bind the demo to verified deployment, endpoint fingerprint, database identity and separately provisioned environment marker; fail closed if any one is inconsistent. A connection hostname or database name alone cannot enable finance. |
| Browser or ordinary user simulates capture | Protected host operator CLI over authorized admin channel. Financial UI can initiate its own order/application attempt, read state and show simulation context. Operator signing authority stays outside the frontend. Webhook authenticates exact bytes and accepted timestamp before accepting an event. |
| Replayed or conflicting provider effects | Reuse M5/M6 durable event and capture deduplication, exact satang, terminal compatibility, one entitlement, capture-aware refund allocation and existing payout recovery. |
| State lost across a restart | Dedicated persistent PG data and secure backup. Keep trusted ledger entries and original provider references. Exercise restart and retry with manufactured synthetic events. |
| Wrong profile, secret or production flags | Explicit approved hosted-demo profile with independently validated database identity, HTTPS and host operator access. Default and normal production fail closed. Keep local test behavior isolated. |
| Need to stop simulated transfers | Disable the hosted profile/provider through protected config, stop/restart worker in a controlled window, verify no new financial mutation, and preserve provider inbox and ledger for restart or reconciliation. |
| Unclear financial labels or real-money linkage | Label checkout, refunds and payout as simulated. Use internal operator and trusted signed events with no external payment rails, account transfers or live credentials. |

Before enabling a hosted profile, exercise wrong-environment and database identity, missing/invalid secret, disabled toggle, browser-sourced confirmation denial, replay, changed payload, wrong amount/currency, ordinary roles, duplicate refund/payout, interrupted provider/worker, and protected operator access. Record actual target settings and results. Test changes only on an approved dedicated synthetic target.
