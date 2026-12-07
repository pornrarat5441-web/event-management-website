# EventHub Frontend Design Handoff

Status: preparation for the functional release. The current hosted baseline is RC1.1 at `3e4f90fe566c4a6c79df0f5a209db131d3292607`. The RC1.2 restoration changes below are local evidence. Record the accepted source SHA, Render deployment ID, database compatibility and Owner Functional Acceptance here after the coordinated hosted run. MAIN reserves remote tagging and creation of the owner design branch for separate approval. [Functional gates](release-readiness.md) · [Original work audit](original-work-recovery-audit.md)

## Start here

- `frontend/index.html` owns the document shell and global API health message. `frontend/index.js` owns React entry, routing, auth, Favorites and Notifications providers and the health request. Keep the normalized same-origin API base from `src/api/apiUrl.js`.
- `frontend/src/pages/` contains route entries. `frontend/src/components/` contains shared UI and role layouts. `frontend/src/api/` contains real API callers, auth state and common loading or error patterns. `frontend/src/routes/ProtectedRoute.jsx` is the UI role gate. Express checks authentication, authorization and ownership separately. [API contract](api-contract.md)
- Visual edits usually belong in component JSX and Tailwind classes, `frontend/style.css`, `src/styles/theme.css` or the scoped `src/styles/public-phase1.css`. The Vite entry and provider order, request bodies, statuses and deadlines are functionally sensitive.
- Tailwind v4 comes from `@import "tailwindcss"` and the Vite Tailwind plugin in `frontend/vite.config.js`. Theme variables live with CSS. The existing public wordmark is the EventHub `.eh-brand` link in the role headers and shared footer. Preserve its asset treatment and any icon assets provided by the team. The document shell currently declares no custom favicon link.
- Public Phase 1 uses self-hosted IBM Plex Sans Thai with its OFL license under `frontend/public/fonts/ibm-plex-sans-thai/`. The public brand accent is `#373785` and the page uses light blue and lavender surfaces. Reuse the scoped custom properties. Relevant public breakpoints include 40rem and 60rem. Before proposing a visual change, check 360/390, 768, 1024 and 1440 pixels and reduced motion. Keep the signed-in short footer and Guest footer rules. [Design direction](ui-direction-homepage.md)

## Route and source map

All paths in the source column are relative to `frontend/src/`.

| Screen and audience | Route | Source and functional dependencies |
| --- | --- | --- |
| Role-aware Homepage | `/`, legacy `/home` redirects | `pages/home.jsx`, `components/RoleNavbar.jsx`, `components/PublicDiscovery.jsx`, `components/EventResults.jsx`, `components/SiteFooter.jsx`. Public categories and event APIs, query state, and sticky search overlay. |
| Public browse, Visitor purchase and About | `/events`, `/events?intent=purchase`, `/events/:slug`, `/about` | `pages/events.jsx`, `pages/event-detail.jsx`, `pages/about.jsx`, `components/EventCard.jsx`. Canonical category IDs, query filters, event visibility and ticket `canBook`. The same Visitor flow opens existing ticket selection. |
| Guest auth routes | `/login`, `/register`, `/register/vendor`, `/verify-email`, `/forgot-password`, `/reset-password` | `pages/login.jsx`, `pages/register.jsx`, `pages/register-vendor.jsx`, `pages/verify-email.jsx`, `pages/password-recovery.jsx`. `api/authApi.js` and `api/AuthProvider.jsx`. Preserve return targets, normalization, token handling, cooldown, input bounds and errors. |
| Visitor settings, Favorites and tickets | `/profile`, `/favorites`, `/my-tickets`, `/my-tickets/:ticketId` | `pages/profile.jsx`, `pages/favorites.jsx`, `pages/my-tickets.jsx`, `pages/ticket-detail.jsx`; `components/VisitorLayout.jsx`. Authenticated read access, account-scoped Favorites, eligible QR visibility. |
| Visitor ticket selection and Orders | `/events/:slug/tickets`, `/orders`, `/orders/:orderId` | `pages/select-ticket.jsx`, `pages/orders.jsx`, `api/ticketsApi.js`, `components/SandboxPayment.jsx`. Keep idempotency, canonical stored prices, booking recovery, server deadlines and order ownership. |
| Vendor discovery and booking | `/vendor-search-event`, `/vendor/events/:slug`, legacy `/vendor-event` redirect | `pages/vendorPage/vendorSearch.jsx`, `pages/vendorPage/reserveAndPayment/venderEventDetail.jsx`, `components/VendorNavbar.jsx`. Shared Event Category source; separate Vendor eligibility, options from database, authenticated booth state. |
| Vendor store and management | `/vendors/:id`, `/vendors/:id/edit`, `/vendors/:id/reservation`, `/vendors/:id/history`, `/vendors/:id/payment` | `pages/vendorPage/vendorProduct.jsx`, `vendorShopEdit.jsx`, `vendorReserve.jsx`, `vendorHistory.jsx`, `vendorPayment.jsx` in the same directory; `components/VendorPageLayout.jsx`, `components/sidebarLayout.jsx`. Profile ownership, store photos/product forms, Vendor status, and application payment query. |
| Organizer workspace and original dashboard | `/organizer/dashboard/:id`, `/organizer/events/:id`, `/organizer/history/:id`, `/organizer/profile/:id` | `pages/organizerPage/OrganizerOwnedEvents.jsx`, `organizerDashboard.jsx`, `organizerMyEvents.jsx`, `organizerHistory.jsx`, `organizerProfile.jsx`, `OrganizerWorkspace.jsx` in the same directory. Original restored `components/OrganizerSummaryCards.jsx` reads owner-scoped records. If totals exceed the API page, the summary shows the link to the full list instead of a partial count. |
| Organizer event tools | `/organizer/event/details/:id`, `/organizer/event/details/{booths,vendors,tickets,map,analytics}/:id` | `pages/organizerPage/myEvent/`, `api/organizerApi.js`, `api/useOrganizerResource.js`. Owner-scoped event, booth, approval, attendees, QR, map and analytics. |
| Organizer financial tools | `/organizer/event/details/payments/:id`, `/organizer/event/details/payments/{payments,refunds,payouts}/:id` | `pages/organizerPage/myEvent/organizerEventPayment.jsx` and `pages/organizerPage/myEvent/payments/`. Real financial summaries and read views. Protected Operator permissions stay outside Organizer UI. |
| Errors | `/403` and unknown routes | `pages/error-page.jsx`. Keep missing route and denial messages distinct. |

## Edit one screen at a time

1. Match the actual URL to `frontend/index.js` and the table above. In VS Code, open that page and the specific shared component it renders. Use the Guest or correct private Demo role to capture the current screen without QR or credentials.
2. Change markup and classes inside the page for layout and spacing. Use the existing theme and form states. Review the diff for API clients, URLs, role guards, state transitions and validation that moved unintentionally. Preserve controlled inputs and label associations, focus targets, errors, pending/disabled states, empty results and retries.
3. Verify desktop and mobile, keyboard and role navigation, including direct links, browser back and reload. Validate the one affected journey and confirm data still comes from the real API. For shared headers or cards, check all roles that mount the component.
4. Keep work on the approved design branch after handoff. Use focused commits and preserve the tagged functional source plus migrations and tests. Page-specific notes, approved references and deferred visuals are in the design backlog. [Homepage direction and deferred UI](ui-direction-homepage.md)

## Functionally sensitive components

- `AuthProvider` retains access state in memory. Refresh uses HttpOnly cookies, shared session restoration and revocation. `ProtectedRoute` handles UI redirects. Favorites and Notifications state are account-scoped. Preserve role-specific navigation and account switching.
- Ticket and booth payments render the existing `SandboxPayment` and server-derived state. Keep aria text, authoritative countdown, retry, and request recovery logic. Preserve the distinct payment and admission QR types. Capture, refunds and payout completion use the trusted Operator. [Payment demonstration runbook](owner-payment-demo-runbook.md)
- Visitor `qrcode.react` renders authorized admission data. Organizer `CheckInPanel.jsx` uses camera permission and local jsQR fallback. Preserve release of camera resources, manual entry, token privacy, ownership and one-use behavior. [Owner QR checklist](owner-manual-acceptance.md)
- Store profile and product requests must keep current decimal/currency and HTTPS validations. Organizer data uses assigned-event authorization and persisted measures. Developer B's older unmounted Vendor screens use mock objects and remain useful as layout references only. Existing Vendor/Organizer sidebar, dashboard workspace and navigation stay available. [Original UI evidence](original-work-recovery-audit.md)

## Local verification and deployment

Install locked dependencies in `frontend` and `backend`. Use `npm --prefix frontend run dev` and the documented local backend command. Use an identified disposable PostgreSQL database. Some saved local database files point to historical targets. The isolated runner excludes all repo `.env*` inputs, creates a dedicated loopback cluster and validates identity before applying the eight migrations. Use protected configuration for hosted work. [Safe local verification](local-integration-testing.md) · [Database boundaries](database-rollout-plan.md)

```bash
npm --prefix frontend run lint
VITE_API_URL=/ npm --prefix frontend run build
bash backend/integration/run-local-m2.sh m89r-purchase-browser
bash backend/integration/run-local-m2.sh m3-browser
bash backend/integration/run-local-m2.sh m89r-catalog
```

Deploy the separately authorized exact SHA to the current Render Free service with Auto-deploy off, same-origin API, protected runtime settings and preflight. Verify SHA, worker health, protected sessions and the approved Demo target. For source rollback, pin the previous verified SHA. Check any newly published catalog assets and keep existing records and backups. The source rollback does not call a migration reset or database restore. [Deployment runbook](deployment-runbook.md) · [RC1.1 rollback and evidence](m8-parallel-verification.md)

## Deferred Owner-led design

Keep Liquid Glass and transitions, typography refinements, event card styling, Vintage Ticket treatment, full-page Figma alignment, character of role layouts and final responsive/visual regression in the Owner design backlog. Apply visual changes after the accepted functional checkpoint. Retain RB15–RB19 for final review and RB14 for final authorization.
