# EventHub notifications, analytics and supporting pages

## Notifications

Own-account GET and mark-read are scoped to ACTIVE Visitor, Vendor and Organizer. Pages order by descending creation time and ID. The unread count is independent of page and filter. A guarded update writes the first server read timestamp. Later or concurrent reads return that timestamp. The center holds account-specific state, refreshes on initial load, opening, stale tab return and successful relevant mutations, and aborts reads when the account changes. Links derive from known internal resource IDs.

| Producer | Recipient and stored identity | Durable boundary |
| --- | --- | --- |
| Ticket issued | Visitor, TICKET, Event and Order | Existing issue-once transaction and issued Ticket. |
| Verified payment | Payer, PAYMENT, Order/Application and Payment | Existing trusted fulfillment with unique legitimate capture. |
| Vendor approved or rejected | Vendor, VENDOR_APPLICATION, Event/Application/Payment, rejection reason if applicable | Existing unique application review key and review transaction. |
| Reservation expired | Visitor/Vendor, TICKET or VENDOR_APPLICATION, Event and parent | Order or Application expiry key in the persisted expiry/release transaction. |
| Refund request, completion or failure | Payer, REFUND, exact refund/capture parent | Existing stable refund keys and obligation or trusted outcome transaction. |
| Event cancellation | Affected participant, EVENT and Event ID | Existing unique Event/recipient key in the cascade. |
| Paid payout | Organizer, PAYOUT, Event/Payout | Existing deduplicated write after trusted confirmation. |

The shared writeNotification helper centralizes the existing durable deduplication primitive. OTP and recovery mail use the authentication delivery path. Historical notifications remain intact and no schema change is required.

## Analytics

Organizer analytics use an owned Event and repeatable-read snapshot. Booth counts derive from physical inventory and M4 validation/expiry helpers. Confirmed occupancy uses matching RESERVED Booth and CONFIRMED Application divided by all physical booths. Inventory availability is independent of booking eligibility. Attendance counts all issued Tickets, valid unused entitlements and preserved check-ins. Valid Attendees equals valid unused plus checked-in. Booth and check-in rates are percentages, with zero for an empty denominator.

Event-wide financial totals and blockers come from M6 inspectSettlement and settlementSummary. Verified THB receipts enter the series via capture occurrence and trusted Refund completion. Exact satang sums precede JSON presentation. Historical settlement items remain readable in finance. Verified paid amounts use the approved capture-level sandbox history.

Daily series use Bangkok calendar dates. Ticket issue and successful check-in derive from stored Ticket timestamps. Receipt and completed refund series use the same verified capture walk as totals. Each row represents one date with activity. The UI uses complete authorized data and handles empty and request-error states.

## Supporting pages and runtime inventory

| Scope | Source and behavior |
| --- | --- |
| Event ticket workspace and analytics | organizerEventTicket adds the scanner and attendees. organizerEventAnalytics replaces the deferred panel with the owner analytics API. |
| Organizer dashboard and history | OrganizerOwnedEvents reads the owned event API. Dashboard links to actual per-event analytics. |
| Floor plan | OrganizerEventMap and OrganizerBoothList use stored image and actual booth inventory, with list/empty fallback. Vendor retains read-only floor plan/booth selection. |
| Public, Visitor and Vendor | Existing public Events/Tickets, own Orders/Tickets and canonical Vendor Application/Payment APIs remain authoritative. Guest Contact Us retains mailto. |
| Old Vendor prototypes | vendorEvent.jsx and vendorEventPreview.jsx still import old mock fixtures. Neither is imported by the runtime entry or reachable published routes. The legacy Vendor URL is an authenticated redirect. Existing fixtures remain available outside runtime. |
| Static content | Marketing copy, image URL fallbacks and isolated synthetic test fixtures retain their purpose. |

Organizer event list uses page/limit and pagination. The other list families preserve their respective page/pageSize limits and meta shapes. Markdown API Contract is canonical.

## Password recovery

Login links to /forgot-password. /reset-password reads the mailer's fragment token and immediately removes it with history replacement. The token stays in transient memory and disappears on reload. Forms use existing POST endpoints and password policy. The Express handlers return HTTP 200 for both successful requests. Forgot displays generic eligibility. Reset uses the existing server revocation flow and clears the client session before fresh Login. The M7 browser fixture uses a loopback TLS mail sink and synthetic users. Deployed SMTP, OTP and session behavior remain RB12.
