# EventHub Render Free deployment runbook

The owner selected one Render Free Web Service. [render.yaml](../render.yaml) is the local template. It uses the existing branch, Singapore, the Free plan, one web process, automatic deploys off, explicit lockfile installs and no database or pre-deploy migration. Applying the template can create a service and trigger its first deploy. Wait for execution approval and a verified free workspace before applying it. Use an approved pinned SHA. [Candidate IDs and approval package](deployment-architecture.md)

## Build and environment template

The template runs lockfile installs in both packages, builds the frontend and generates Prisma Client with the release schema. It never runs a migration.

```bash
npm --prefix backend ci --include=dev --no-audit --no-fund
npm --prefix frontend ci --include=dev --no-audit --no-fund
VITE_API_URL=/ npm --prefix frontend run build
(cd backend && npx --no-install prisma generate --config prisma.release.config.ts)
```

| Where | Values |
| --- | --- |
| Render | `NODE_VERSION=26.9.0`, `NODE_ENV=production`, `EVENTHUB_SERVE_FRONTEND=true`. Render injects `PORT` and `RENDER_EXTERNAL_URL`. Express uses `0.0.0.0:$PORT` only in the combined serving mode. |
| Origins | `FRONTEND_URL` is the exact assigned `https://<service>.onrender.com` origin, and `PASSWORD_RESET_URL` is that origin plus `/reset-password`. The app verifies the configured Render origin. The build calls relative `/api/*` paths. |
| PostgreSQL | `DATABASE_URL` for the dedicated synthetic runtime role, verified TLS with `sslmode=verify-full`, and `EVENTHUB_EXPECTED_DATABASE_FINGERPRINT` matching the exact authorized endpoint, port and database name. Runtime role needs migration inventory read access. No Original, Review or Shadow credentials in Render. |
| Auth | `JWT_ACCESS_SECRET` as 32 random bytes in hexadecimal, `JWT_ISSUER`, `JWT_AUDIENCE`. Keep secrets in workspace configuration. The client build uses public values only. |
| Brevo | `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=2525`, `SMTP_SECURE=false` for STARTTLS (Nodemailer requires TLS), plus separately approved `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM`. Treat port reachability, sender eligibility and delivery as target checks. |
| Financial | `PAYMENT_SANDBOX_ENABLED=false` in this template. The dedicated hosted profile starts off with its kill switch on. Use the exact [Hosted Sandbox environment and setup template](hosted-sandbox-operator-runbook.md#2-enter-configuration-through-protected-stores). |
| Storage | React assets and generated Client come from the build. Prisma schema and migration files must be present in the project checkout. Use Neon for persisted business data. Render's Free filesystem is ephemeral. |

Generate the fingerprint from an already verified, externally injected runtime URL. This command prints the digest only.

```bash
cd backend
node --input-type=module -e 'import { databaseFingerprint } from "./src/config/runtime.js"; console.log(databaseFingerprint(new URL(process.env.DATABASE_URL)))'
```

## Rollout and target verification

### RC1 service creation approval

The owner approved the pinned RC1 source and exact dedicated Neon rollout. Authenticated Render MCP inventory returned a single accessible workspace, `My Workspace` (`tea-dcas277lk1mc73bcdr6g`), with zero listed services. The workspace plan, billing method, quota remaining and Render's GitHub App access to the private repository still need confirmation. The E06 owner commands require the assigned service ID and origin before the guarded database rollout. [Exact Demo target](database-rollout-plan.md#exact-demo-execution-approval)

| Item | Proposed creation and deployment scope |
| --- | --- |
| Workspace | Proposed `My Workspace` (`tea-dcas277lk1mc73bcdr6g`), subject to owner confirmation of Hobby, sufficient free build and runtime quota, and no payment method or paid add-ons |
| Service | One `eventhub-zero-demo` Web Service, Node, Singapore, `plan: free`, `autoDeployTrigger: off` |
| Source | Private GitHub repo `pornrarat5441-web/event-management-website`, branch `feat/agent-final-integration`, pinned RC1 `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9` |
| Build and runtime | Existing build and start commands from `render.yaml`, one instance, root directory empty, health check `/api/health/ready`, Render HTTPS subdomain |
| Bootstrap | Creation can start the initial build from the verified branch tip. Keep runtime secrets unset and the financial and SMTP modes disabled. A bootstrap build does not establish application readiness. |
| Configured deploy | After exact cloud identity, authorized DB rollout and protected configuration, manually deploy the same pinned commit and verify the deployed SHA. |

The live MCP catalog can list workspaces and services. Its service creation tool has no health-check path field and its deploy trigger has no commit field. Use the Render API with a workspace-scoped credential or the Dashboard to set the complete specification and pin the configured deploy. The API has a paid default instance if the plan is omitted. Set Free explicitly and verify it in the service record. Verify **Billing** in `My Workspace` for Hobby, the month-to-date counters and payment-method status. The Git Provider repository picker can verify that Render's GitHub integration can see the intended private repo and branch. The repo owner's GitHub App authorization is required if it is missing. After exact approval, create the service with the settings above and record its assigned `srv-…` identifier and HTTPS origin. [Render Free](https://render.com/docs/free) · [GitHub App permissions](https://render.com/docs/git-provider#fixing-github-app-permissions) · [Create Service API](https://api-docs.render.com/reference/create-service) · [Render deploys](https://render.com/docs/deploys)

### Runtime rollout

1. Confirm owner execution approval, the exact new demo endpoint and zero-cost constraints. Do not use provider trial credits that require a paid subscription. Use a Render workspace without a payment method or paid add-ons. Check build/bandwidth quota and authorized repo linkage.
2. Use the [database rollout plan](database-rollout-plan.md) from an authorized Mac. Verify release schema against the direct synthetic endpoint and apply migrations manually using the dedicated migration credential. Render Free has no one-off jobs or remote shell. Never inject the migration role into the running app.
3. Approve push and manual deploy by commit. After verifying the assigned HTTPS URL, supply the origin/reset paths and protected settings. Check that the deployed commit and site match the approval.
4. Smoke test `GET /api/health`, `/api/health/db` and `/api/health/ready`. Readiness is the Render probe. In combined mode its connectivity probe is coalesced with a ten-second cache and excluded from the API request budget. Validate actual Render forwarding and rate-limit behavior before target invite. Keep proxy-header trust unchanged until the exact ingress trust chain is verified.
5. Verify direct browser visits and reloads on React routes. Missing API routes and assets must keep their HTTP errors. Test production Secure/HttpOnly/SameSite=Lax cookies, same-origin session refresh and logout. Verify cold start after idle and recheck the reservation and financial worker status.
6. Test Brevo port 2525 and STARTTLS from the actual approved Render service before sending. Send OTP/reset only to approved recipients with the verified sender after owner authorization. Use the Free HTTPS API fallback only if separately approved and verified.
7. Execute [owner acceptance](owner-manual-acceptance.md) on synthetic accounts only. Monitor remaining Render and Neon limits between sessions. No automatic ping scheduler. Keep feature acceptance and subsequent release approval separate.

## Maintenance

- Render Free can sleep or restart. Start the browser/operator session shortly before a demo. Watch recovery on startup, last successful sweep, and pending/reconciliation counts. Never treat a local log as the durable ledger.
- Monitor startup preflight, health and business API results. A reachable PostgreSQL endpoint can still be incompatible. Correct environment issues and manually restart. Remediate schema only through [approved rollout](database-rollout-plan.md).
- Follow [local existing financial procedures](backoffice-financial-runbook.md) for the local Sandbox. Use the [Hosted Sandbox owner and operator runbook](hosted-sandbox-operator-runbook.md) after target approval.
- Rotate credentials through approved stores. Check sessions after auth-key rotation and account for pending signed inbox work when rotating simulator keys. If deployment fails, restore a schema-compatible SHA while safeguarding pending writes. Keep the Neon recovery plan separate from application rollback.
