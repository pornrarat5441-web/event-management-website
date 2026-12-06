# EventHub M8 release report

## Zero-cost continuation

**M8 Incomplete. No hosted Release Candidate or deployed demo.** The owner selected Render Free with same-origin React/Express, a new dedicated synthetic Neon Free database and Brevo Free. The same-origin hosting baseline is `ee21a328e8c074bfe0c584cd7b10a212d0758672`. E06 Hosted Finance is implemented and locally verified at `14c95c21128eea467ec7334d619759bffccefdb7`. The exact approved deployment target and RC remain pending. No push, deploy, paid action, cloud provisioning, branch mutation, persistent migration or external email has occurred. [Exact proposed targets and execution package](deployment-architecture.md)

The owner confirmed Neon project `mute-rain-75303628` and Review expiry `2026-12-07 13:08:08` as displayed in Console. Authorized original and Review backups completed at 22:28 ICT on 6 December, followed by a successful portable restore of both application schemas with catalog and migration checksum verification. Whole archives remain in FileVault-protected private storage outside Git. No provider-only schema restore was performed. The Review branch still has its scheduled expiry. [Backup evidence and preservation](database-backup-recovery-runbook.md)

Build, Prisma generate, lints, targeted backend tests and isolated same-origin production browser smoke passed. The tested template provides one Free service, auto-deploy off, no paid add-ons and manual demo migrations from the Mac only after exact target approval. Browser deep-link and session behavior was verified with built assets through an HTTPS loopback proxy and a separate temporary PostgreSQL after eight migrations. [Commands and counts](agent-progress.md#m8-zero-cost-resume) · [Runbook](deployment-runbook.md)

## Earlier M8 readiness checkpoint

The following results are the readiness baseline before the zero-cost decision and are retained for comparison.

**M8 Incomplete. Deployed demonstration unavailable. Final release approval pending.** The owner accepted the E01–E08 principles and reserved target identification and execution approval. [Decision package](deployment-architecture.md)

| Record | Actual |
| --- | --- |
| Baseline implementation and documentation | `3170223ae2d53a585aa79ed0e90b2966b5dfce1d`, `6976d7188b63f7c3e417b18186a2d3b3601ad252` |
| Local M8 implementation | `7a4c6f9914657262cd9fb527f5360025fc98dce3` on `feat/agent-final-integration` |
| Documentation | `git log -1 -- docs/release-report.md` |
| RC and deployed SHA or URL | Pending. No deployment was executed. |
| GitHub | The read-only listing matched all ten branch refs. No push or merge. |
| Permanent and demo target | Pending exact selection. No hosting or persistent resource created. |

## Database rollout report

Original Neon `acf68e071c7c` is at 3/8 and current runtime `c4d92e8bf00c` at 6/8. The separate shadow has no app tables. Verified TLS 1.3 and PostgreSQL 18.7 read-only connections. Migration checksums match and there are no unfinished applied migrations. Prisma drift on both named endpoints is real. Both returned connectivity HTTP 200 but rejected startup readiness and business traffic with HTTP 503 from an M8 read-only local API probe. No workers ran on those probes. See [actual catalog and aggregate findings](deployment-architecture.md#existing-neon-and-review-expiry).

Persistent operations executed **zero**. Both Neon databases and the shadow were left unchanged. The Original and Review read-only backups and portable application restores were verified as recorded above. Future migration awaits named demo-target approval. The local synthetic rehearsal applied the populated 3→4→6→8 path, archived the fixture, restored into a separate database in the same disposable cluster, compared schema, rows and sequences and verified capture/refund/payout integrity and guards. [Exact pending migration sets and recovery](database-rollout-plan.md) · [Backup procedure](database-backup-recovery-runbook.md)

OPS-TICKET-BOOKING-001 remains open. Current schema evidence confirms the same incompatibility class reproduced by M7. The actual historical source, HTTP and committed order are unknown. M8 blocks incompatible business routes while retaining the original recovery endpoint and tested behavior. No free/paid booking or persisted mutation verifications have been executed on a persistent or deployed target. [Incident and evidence](booking-incident-ops-ticket-booking-001.md)

## Deployment and hosted Sandbox

The local release validates required origin, reset route and production DB endpoint identity/TLS before opening traffic. It reports liveness, database connectivity, schema, runtime, and the reservation and payment worker lanes separately. The regenerated ignored Prisma Client now matches the release schema. The owner runtime configuration was left intact, including the retained legacy reset URL setting. Apply the approved current origin and `/reset-password` value through the selected target's secret/config process.

Normal production retains its default financial isolation. The explicitly enabled Hosted Sandbox profile, Mac operator CLI and synthetic DB control schema are implemented and tested in isolated PostgreSQL. The rehearsal exercised trusted HMAC facts, command and capture deduplication, refund, payout, recovery and check-in with simulated funds. Real Neon/Render activation, port 2525 from Render and Brevo delivery remain target checks. [E06 evidence](agent-progress.md#m8-e06-hosted-sandbox-local-checkpoint) · [Operations runbook](deployment-runbook.md) · [Hosted security profile](hosted-sandbox-security.md)

## E06 checkpoint verification

| Command or layer | Actual |
| --- | --- |
| Hosted demo `m8-hosted` | 6/6 on isolated PostgreSQL 18.6 with eight migrations, real DB privileges, saved demo provision, trusted payment and worker restart. Tests include financial and Organizer check-in HTTP integration. |
| Focused Local Sandbox and M6 finance regression | `m5-integration` 18/18 and `m6-integration` 18/18 on separate disposable clusters. |
| Ordinary backend and lint | 317/317 in 30 files. Backend and frontend lint passed. |
| Same-origin production smoke `m8-render` | Frontend build and production Chrome smoke passed with HTTPS loopback and a disposable database. Deep links, Events, secure session rotation and logout passed. |
| Scope | Render/Neon cloud identities and real cold start are pending. Brevo port 2525/STARTTLS is a documented candidate. Actual handshake and approved delivery remain pending. |

The earlier verification below is retained as the pre-E06 baseline. The code continues to use the existing Prisma/pg adapter versions and frontend bundle split. The pg concurrency deprecation and the 500 kB Vite advisory remain visible.

## Earlier M8 verification

| Layer | Actual M8 evidence |
| --- | --- |
| Ordinary backend | 309/309 in 28 files. Includes four runtime configuration tests. |
| PostgreSQL suite | 122/122 in seven files using synthetic clusters and real connections. Focused M7 integration 11 cases passed as a subset. |
| Browser | M2 14, M3 9, M4 8, M5 8, M6 enabled 13 and disabled 1, M7 enabled 11 and disabled 1, booking recovery 1. Total 66 isolated Chrome groups. First parallel M7 round timed out waiting for the paid UI update. Recovery processed a provider event and the full independent retest passed. |
| Preflight | Seven matching/mismatch/worker/HTTPS smoke scenarios plus one actual six-migration startup refusal. Both live read-only probes rejected incompatible DBs. |
| Production cookies and origins | Actual HTTPS loopback reverse proxy, production service, verified Secure/HttpOnly/SameSite=Lax with auth path, denied wrong Origin, rotation, logout and post-logout 401. |
| Prisma | Validate/generate, fresh 8/8, status and no drift in disposable PostgreSQL. Populated 3→4→6→8 and restored data/guards passed. Live drift is still open. |
| Lint/build | Backend/frontend lint and production Vite build passed. 110 modules, 537.46 kB / gzip 146.53 kB main chunk, lazy jsQR 129.97 kB / gzip 47.49 kB. |
| Production dependency audit | npm reported zero production advisories from current backend and frontend lockfiles. |
| Driver | Existing warning traced from pg 8.23.1 to Prisma adapter 7.10.1. Real transaction/worker paths and regression passed on this version. pg 9 and deployed workload compatibility remain unverified. |
| Physical devices, other browsers, external SMTP and target journeys | Pending. Chrome used synthetic media for QR. M7 Chrome exercised actual reset delivery through an isolated loopback TLS mailbox. |
| Owner acceptance | Pending actual RC and authorized synthetic use. Checklist prepared in Thai. |

No failed or skipped cases in the final isolated automated suites. Production build retains the Vite 500 kB advisory. Scope, commands, dependency checks and intermediate failures are recorded in [Agent Progress](agent-progress.md#m8--final-qa-and-release-integration).

## Release dependencies and next checkpoint

1. Confirm actual Neon project/branch identities, Review expiry/restore window, data ownership and exact selected database.
2. Approve the named database rollout and protected backup/restore, then verify migration, compatibility and preservation.
3. Record actual host and origin, provider account eligibility, allowed SMTP recipients and target test/deploy scope under the approved zero-cost architecture.
4. Deploy approved RC, run target and owner verification, record RB01–RB13 evidence and obtain RB14.

Current gate owners and closure criteria appear in the [RB01–RB14 register](release-readiness.md). Use the [Thai owner checklist](owner-manual-acceptance.md) after the RC exists.
