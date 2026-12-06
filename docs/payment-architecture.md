# EventHub internal payment sandbox

## Baseline at M4

`payments.routes.js` mounts the shared initiation, webhook and authenticated GET. Both POST handlers return 503. Private reads always redact the QR. Dormant `createPayment` starts from the Order/Application rather than the coordinated Event/inventory lock. Dormant `handleWebhook` starts from Payment and accepts a client-shaped status. That reverses M4's locking order and does not establish durable capture provenance. The existing issuer already checks confirmed Order status under a row lock and issues a ticket and notification in one transaction.

| Boundary | M5 design |
| --- | --- |
| Sandbox provider | Persist intent, provider-originated events and refund operations in PostgreSQL. Creating an internal intent and its Payment can commit together using the caller's transaction. Provider simulation runs from an isolated operator CLI. |
| Financial evidence | Use separate attempt, provider event and capture identities. An event can be durable and accepted before application processing. Capture facts are immutable. One legitimate fulfillment per parent and one compensation per eligible capture are database invariants. |
| Lock order | Shared idempotency/event/operation advisory key → Event → inventory when applicable → Order/Application → Payments in ID order → provider intent → Capture → Refund. An unlocked lookup discovers the parent, which is checked again after locking. An internal provider write without a business parent transaction commits separately before delivering a webhook. |
| Trust | Keep the disabled default; enable only on an explicitly selected isolated non-production database. HMAC covers the timestamp and original request bytes. The timestamp limits transport replay while immutable event identity deduplicates delayed delivery. |
| Deadlines | D01 defines the original reservation deadline and P06 requires live entitlement when confirmation locks are held. Capture evidence and entitlement have independent outcomes. |
| Scope | Use M4 reservation expiry and shared ticket issuance. Keep terminal legacy evidence conservative. Limited P08 refunds use a distinct provider operation and trusted completion. Organizer review and general finance stay in M6. |
