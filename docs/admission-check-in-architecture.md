# EventHub M7 admission

A valid unused entitlement is a consistent issued ACTIVE ticket from a CONFIRMED Order with no prior check-in, suspension or entitlement refund. The Visitor QR read retains M6 display rules through the end of a PUBLISHED/ONGOING event and can display before start. Organizer admission adds the server-time window [startAt, endAt). Check-in never changes Event status. A paid scan verifies the legitimate fulfillment capture and financial evidence. Unresolved historical provenance requires reconciliation. Free admission works with Sandbox disabled.

## Mutation and errors

POST /api/organizer/events/:eventId/check-ins accepts the issued 64-character hexadecimal nonce. The router requires an ACTIVE ORGANIZER. The transaction takes the exact Organizer-owned Event lock first, resolves a candidate by Event and QR, and then locks Order, Payments in ID order, and Ticket. It rereads the relationships, reads the clock after lock waits and validation, and updates exactly one ACTIVE Ticket with no usage or suspension timestamp.

Error precedence is authorization and owner scope, event-scoped QR resolution, order/attendance relationship integrity, then current window and usage/state. A wrong-event or unknown token yields TICKET_NOT_FOUND before revealing any matching-ticket details. A repeated otherwise eligible scan returns TICKET_ALREADY_USED with the same-event ticket code and original check-in time. This supports a lost mutation response. Raw QR credentials stay out of the response.

Check-in, refund and cancellation share the exclusive Event lock. Refund first keeps admission suspended. Scan first commits USED, and the later ordinary refund records reconciliation. Cancellation first closes admission. Scan first preserves the used ticket and timestamp. The existing ticket identity, state, suspension, timestamp and ancestor locks support these invariants without a new migration or attendance table.

## Scanner and attendee list

The existing Organizer ticket workspace includes explicit camera controls and a manual form that uses the same endpoint. The browser prefers native QR decoding, then lazy-loads jsQR 1.4.0 (Apache 2.0, zero runtime dependencies) for local canvas decoding. Frames stay in the browser. A detected frame pauses scanning pending deliberate resume. Tracks and timers stop on component exit, event change, logout or explicit stop. A stale permission result stops its own tracks. QR text is treated as a credential, kept in transient memory and discarded after submission. [jsQR package and license](https://github.com/cozmo/jsQR/blob/master/package.json)

The attendee API filters by name or ticket code, stored status and derived admission status, with bounded pagination and stable descending issue date/ID. The DTO omits QR and contact email/phone. The roster and analytics use the same snapshot query for consistent counts. Its paid entitlement projection checks the exact capture, intent, accepted/processed event and unresolved reservation evidence. A used ticket remains visible after the event ends or is cancelled. Unpaid Orders remain outside the roster. The actual QR decoder was exercised using a rendered EventHub QR in a synthetic canvas stream. Physical-camera verification is part of RB10. [Release gate register](release-readiness.md)
