# AGENTS.md — EventHub Engineering Instructions

## 1. Project Context

EventHub is an existing full-stack event management application developed by two developers.

The objective is to complete, integrate, stabilize, test, and prepare the existing application for deployment.

Do not rebuild the project from scratch.

## 2. Technology Stack

Preserve the existing technology stack:

- React and JavaScript
- React Router
- Tailwind CSS
- Vite
- Node.js and Express
- Prisma ORM
- PostgreSQL hosted on Neon
- Zod
- JWT authentication
- HttpOnly refresh-token cookies
- Vitest
- ESLint

Do not introduce an alternative framework, database, authentication architecture, or unnecessary dependencies.

## 3. Required Reading

Before modifying any source code, read:

1. AGENTS.md
2. docs/eventhub-master-implementation.md
3. docs/api-contract.md
4. docs/auth-handoff.md
5. docs/frontend-handoff.md
6. docs/technical-handoff.md
7. docs/design-system.md, if populated
8. Existing database documentation in docs/database/
9. backend/prisma/schema.prisma
10. Existing Prisma migrations
11. Backend and frontend package.json files
12. Existing automated tests
13. docs/agent-audit.md, if available
14. docs/agent-progress.md, if available

Inspect the current repository and Git history.

Handoff documents may describe an earlier commit.
Verify the current implementation before making
any implementation decisions.

If requirements, API contracts, schema, and
implementation conflict, document the discrepancy.
Do not silently change business rules.

## 4. Initial Repository Audit

Before implementing features:

- Inspect Git status and branch history.
- Inspect changes introduced by both developers and previous coding agents.
- Inspect backend routes, route mounting, services, middleware, validation, database queries, and transactions.
- Inspect frontend routing, layouts, components, API clients, and pages.
- Identify all runtime mock-data dependencies.
- Inspect Prisma models and migrations.
- Run baseline tests, lint, and build.
- Identify missing, incomplete, duplicated, and conflicting implementations.
- Create docs/agent-audit.md.

Classify each feature as:

- Implemented and verified
- Implemented but unverified
- Partially implemented
- Mock implementation
- Missing
- Conflicting
- Out of scope

Do not create duplicate APIs.

## 5. Implementation Principles

- Preserve working features and existing architecture.
- Reuse existing services, middleware, components, and API clients.
- Make focused and reviewable changes.
- Maintain consistent naming and coding conventions.
- Respect existing API response structures.
- Keep frontend and backend contracts synchronized.
- Replace runtime mock data incrementally.
- Do not remove mock fixtures that are still needed by tests.
- Do not hide implementation failures with fabricated data.
- Do not implement unnecessary features outside the approved scope.

## 6. Authentication and Authorization

Preserve the existing authentication architecture.

Supported application roles:

- VISITOR
- VENDOR
- ORGANIZER

Guest users are unauthenticated users, not a database role.

There is no public Admin role or Admin UI.

Organizer accounts and event provisioning follow the existing back-office requirements.

Enforce authentication, role authorization, ownership, and account eligibility on the backend.

Frontend route protection is not a substitute for backend authorization.

Never expose passwords, access tokens, refresh tokens, OTPs, QR credentials, or sensitive user information unnecessarily.

## 7. Database Safety

- Never reset or delete an existing database.
- Never execute destructive database commands without explicit authorization.
- Never modify production data without approval.
- Use an isolated test database for integration tests.
- Do not run development seeds against an unidentified database.
- Review existing schema and migrations before making schema changes.
- Do not use Prisma db push as a shortcut around migration management.
- Obtain approval before applying migrations to shared or production databases.
- Preserve relational integrity and database constraints.
- Use transactions and appropriate concurrency controls for business-critical operations.

Never expose or commit environment variables, database connection strings, credentials, or secrets.

## 8. Business-Critical Operations

Preserve the approved business rules for:

- Visitor ticket booking
- Ticket capacity
- Ticket issuance
- Vendor eligibility
- Booth availability
- Booth reservation and expiration
- Vendor applications
- Organizer approval and rejection
- Payment lifecycle
- Cancellation
- Refunds
- Payouts
- QR check-in

Reuse the existing idempotency infrastructure where appropriate.

Prevent duplicate ticket issuance, duplicate payments, unauthorized cancellation, double booking, and unauthorized state transitions.

Payment, cancellation, and reservation operations must use consistent transaction and locking strategies.

## 9. Payment Sandbox

Implement a clearly identified payment sandbox unless a real payment provider has been explicitly approved.

Sandbox payment operations must update real application records through backend services and validated state transitions.

Do not treat frontend button clicks as proof of real payment.

Do not transfer real money.

Do not expose unrestricted payment-confirmation endpoints.

Restrict sandbox operations to explicitly enabled non-production environments.

Validate ownership, amount, currency, reservation status, expiration, and idempotency.

Handle duplicate events and late payments safely.

## 10. Frontend Requirements

- Preserve existing layouts, navigation, and design direction.
- Protect role-specific routes.
- Integrate frontend pages with real backend APIs.
- Use the existing AuthProvider and authenticatedFetch conventions.
- Implement loading, empty, success, and error states.
- Prevent accidental duplicate submissions.
- Maintain responsive layouts.
- Remove hardcoded business data from runtime pages.
- Do not perform security-sensitive business decisions exclusively on the frontend.

## 11. Testing Requirements

Preserve existing automated tests.

Add meaningful tests for newly implemented features and bug fixes.

Test:

- Happy paths
- Invalid input
- Unauthenticated requests
- Unauthorized roles
- Ownership violations
- Invalid state transitions
- Duplicate requests
- Reservation expiration
- Concurrency where relevant
- Payment sandbox lifecycle

Do not weaken existing tests merely to obtain passing results.

Do not disable lint rules to hide errors.

Before marking a milestone complete, run the relevant tests and verify that existing features have not regressed.

Final validation must include backend tests, backend lint, frontend lint, frontend build, and relevant end-to-end flows.

Clearly distinguish mocked tests from real database integration tests.

## 12. Git Safety

- Work on an approved feature branch.
- Never modify or push main automatically.
- Never force-push.
- Never discard existing uncommitted user changes.
- Do not use git add . indiscriminately.
- Stage only relevant files.
- Keep changes reviewable.
- Do not commit secrets or local configuration.
- Do not merge a pull request without user approval.

Stop and report unexpected concurrent changes rather than overwriting another developer's work.

## 13. Milestone Execution

Follow docs/eventhub-master-implementation.md

Prioritize features necessary for a complete MVP demonstration.

Avoid unnecessary rewrites, cosmetic changes, and speculative optimizations.

At the end of every milestone, update docs/agent-progress.md with:

- Completed tasks
- Changed files
- Implemented endpoints
- Test commands and results
- Remaining issues
- Unverified behavior
- Next recommended task

Keep the application in a recoverable and testable state.

## 14. Definition of Done

A feature is not complete merely because source code exists or a page renders.

A feature is complete only when its approved requirements are implemented, relevant authorization and validation are enforced, frontend and backend integration works, applicable tests pass, and limitations are documented.

Do not claim that untested functionality works.

The final objective is a coherent, secure, demonstrable EventHub MVP that preserves the work already completed by both developers.