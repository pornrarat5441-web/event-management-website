# EventHub Hosted Sandbox owner and operator runbook

E06 authorizes local implementation and isolated tests. The services below are the owner's selected architecture at 0 THB. Cloud creation, target migrations and fixtures, Git push, deploy, and external mail still require approval for the exact target and commit. Maintain the two verified Original and Review archives in the private off-repository backup location. [Execution approval](deployment-architecture.md#consolidated-execution-package) · [Backup procedure](database-backup-recovery-runbook.md)

## 1. Record and create the free targets after approval

1. In **Neon Console**, check **Billing** for the Free plan and available project, compute and storage quota. Choose **New Project**. Set project name to `eventhub-zero-demo`, provider to AWS, region to **Asia Pacific (Singapore)** and PostgreSQL to the approved target version. Use a fresh project with the default `production` branch and minimum compute with automatic suspend. Record the actual project ID and branch ID. [Neon projects](https://neon.com/docs/manage/projects) · [Neon plans and quota](https://neon.com/docs/introduction/plans)
2. In that **new project**, select **Branches → production → Roles → Add role** and create `eventhub_demo_owner`. Keep the Console-created privileged role in the owner's private store. Under the same branch's **Databases → Add database**, set `eventhub_demo` and select `eventhub_demo_owner` as owner. Use **Connect** with **Connection pooling** off to record the actual direct host and obtain the owner connection privately. Confirm the database is empty. [Neon roles](https://neon.com/docs/manage/roles) · [Neon databases](https://neon.com/docs/manage/databases)
3. While connected as the demo owner to the verified new database, create separate runtime and operator roles via SQL. Neon applies its managed elevated role to Console/API-created roles, so use SQL for the two restricted logins. For an additional operator, use a unique suffix with 1–24 lowercase ASCII letters, digits or underscores. Generate and store distinct passwords in the protected local operational store. Use a noninteractive `psql -X -w` session over the verified direct TLS endpoint and supply the password clauses through a private input pipe. Keep SQL echo off and keep credentials out of shell arguments, SQL history and captured logs. The syntax below uses placeholders. [Neon role privileges](https://neon.com/docs/manage/roles)

   ```sql
   CREATE ROLE eventhub_demo_runtime LOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '<runtime password>';
   CREATE ROLE eventhub_operator_demo LOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '<operator password>';
   ```

   The live Demo endpoint rejected the SCRAM verifier sent by `\password` and rolled back the transaction. The protected SQL input method succeeded. Verify both logins and membership and attribute restrictions before installing the control schema.
4. In a **Render Hobby** workspace, check free usage and billing. Use **New → Web Service**, authorize access to the intended Git repository, select `feat/agent-final-integration`, and choose **Node**, **Singapore**, and the **Free** instance. Name the service `eventhub-zero-demo`. Leave Root Directory empty. Use the build and start commands from [render.yaml](../render.yaml), set Health Check Path to `/api/health/ready`, and disable Auto-Deploy. Leave persistent disks, previews, extra instances, paid features and migration commands unset. Prefer the existing service subdomain. [Render Web Services](https://render.com/docs/web-services) · [Render Free limits](https://render.com/docs/free)
5. Service creation can start an initial build and deploy. Include that step in the execution approval for the pinned commit before creating the service. Use the verified RC as the branch tip for this initial build. Keep the Hosted Sandbox disabled and the live DB or SMTP secrets unconfigured during bootstrap until their own target approvals. Record the assigned HTTPS origin and `srv-…` Service ID from Render. The complete manifest uses those actual values. On subsequent deploys, select **Manual Deploy → Deploy a specific commit** and verify the deployed SHA. [Render deploy controls](https://render.com/docs/deploys)

## 2. Enter configuration through protected stores

Create an independently approved manifest from the Console values. Generate a new lowercase random UUIDv4 for `deploymentId`. Use the same reviewed manifest on the owner Mac, operator Mac and Render runtime. The placeholder values below are examples of the format only.

```json
{
  "deploymentId": "<new lowercase UUIDv4>",
  "projectName": "eventhub-zero-demo",
  "projectId": "<new Neon project ID>",
  "branchId": "<new Neon branch ID beginning br->",
  "databaseHost": "<direct ep-… Singapore host>",
  "databaseName": "eventhub_demo",
  "renderServiceId": "<assigned srv-… ID>",
  "origin": "<assigned HTTPS eventhub-zero-demo Render origin>"
}
```

| Store | Variables |
| --- | --- |
| Owner Mac only | `EVENTHUB_HOSTED_MANIFEST`, `EVENTHUB_HOSTED_OWNER_DATABASE_URL` for `eventhub_demo_owner`. The URL ends in `/eventhub_demo?sslmode=verify-full`, with URL-escaped password and the direct endpoint. |
| Each operator Mac only | `EVENTHUB_HOSTED_MANIFEST`, `EVENTHUB_OPERATOR_DATABASE_URL` for that operator's own SQL role, `EVENTHUB_OPERATOR_KEY` for that role's own 32 random bytes as lowercase hex. The operator DB URL has the same direct TLS shape. |
| Render runtime | `DATABASE_URL` for `eventhub_demo_runtime`, `EVENTHUB_EXPECTED_DATABASE_FINGERPRINT` from the approved endpoint using the [deployment runbook](deployment-runbook.md), `EVENTHUB_HOSTED_MANIFEST`, `EVENTHUB_HOSTED_OPERATOR_KEYS` as a JSON object keyed by exact SQL role, and `PAYMENT_WEBHOOK_SECRET` as separate 32 random bytes in lowercase hex. Never reuse keys between operators or for payment events. |
| Render startup | `NODE_ENV=production`, `EVENTHUB_SERVE_FRONTEND=true`, `FRONTEND_URL` from the manifest, and `PASSWORD_RESET_URL` with the same origin and `/reset-password`. Set the JWT values as in the [deployment runbook](deployment-runbook.md). Render provides its service name, ID and external URL. |
| Render financial switches | Keep `PAYMENT_SANDBOX_ENABLED=false`. For profile preflight set `EVENTHUB_HOSTED_SANDBOX_ENABLED=true` and `EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH=true`. The database switch starts disabled. After target preflight and activation approval, set the Render kill switch to `false` and enable the DB marker from the owner Mac. |
| Brevo | Use the approved configuration in section 4. Keep `EVENTHUB_HOSTED_SMTP_MODE=disabled` until ready for the authorized transport check. |

Use Keychain/the team's private password vault or a private file outside the repository with mode 0600 and a protected parent directory. Keep passwords, URLs with credentials and HMAC keys out of Git, screenshots, transcripts, shell arguments and chat. Record and share the non-secret target IDs and approved scope only.

Use the following private file templates with `node --env-file`. Fill in URL passwords and the actual manifest only in the protected store.

**Owner Mac**

```dotenv
EVENTHUB_HOSTED_MANIFEST='<approved single-line manifest JSON>'
EVENTHUB_HOSTED_OWNER_DATABASE_URL='postgresql://eventhub_demo_owner:<escaped-password>@<direct-host>/eventhub_demo?sslmode=verify-full'
EVENTHUB_DEMO_ORGANIZER_PASSWORD='<unique sample password>'
EVENTHUB_DEMO_VENDOR_PASSWORD='<unique sample password>'
EVENTHUB_DEMO_VISITOR_PASSWORD='<unique sample password>'
EVENTHUB_DEMO_VISITOR2_PASSWORD='<unique sample password>'
```

**Operator Mac**

```dotenv
EVENTHUB_HOSTED_MANIFEST='<approved single-line manifest JSON>'
EVENTHUB_OPERATOR_DATABASE_URL='postgresql://eventhub_operator_demo:<escaped-password>@<direct-host>/eventhub_demo?sslmode=verify-full'
EVENTHUB_OPERATOR_KEY='<operator-specific 64 lowercase hexadecimal digits>'
```

## 3. Migrate and provision the synthetic demo

Run only from the approved commit and after approval names the exact new endpoint, database, owner operation and commit. Prepare the backend dependencies and run Prisma generate first. Use psql 18 on the team Mac so the control schema installer can use the trusted system CA store. The owner tool refuses mismatched URLs before connecting, checks database ownership and SQL session identity, and checks the marker before running on an initialized demo.

```bash
(cd backend && npx --no-install prisma generate --config prisma.release.config.ts)
node --env-file /private/path/eventhub-demo-owner.env backend/scripts/hosted-demo-owner.js migrate
node --env-file /private/path/eventhub-demo-owner.env backend/scripts/hosted-demo-owner.js install-inbox eventhub_operator_demo
node --env-file /private/path/eventhub-demo-owner.env backend/scripts/hosted-demo-owner.js provision
```

`migrate` runs Prisma `migrate deploy` with the pinned owner URL. `install-inbox` provisions the independent `hosted_demo` schema and its grants with the DB switch off. For further operator roles, use `add-operator eventhub_operator_<suffix>`, then configure only that role's key in Render. Migrations and control-schema installation run outside Render. Never restore Original or Review onto the demo. [Database rollout plan](database-rollout-plan.md)

For `provision`, set four different, newly generated sample passwords of 20–72 bytes in the private owner file. The keys are `EVENTHUB_DEMO_ORGANIZER_PASSWORD`, `EVENTHUB_DEMO_VENDOR_PASSWORD`, `EVENTHUB_DEMO_VISITOR_PASSWORD`, and `EVENTHUB_DEMO_VISITOR2_PASSWORD`. The output lists the synthetic account names and event IDs/slugs and omits passwords. Provisioning uses an empty application database with a matching marker. A repeat recognizes the same sample and leaves it intact. It creates two events, a vendor category, sample booths and free and paid ticket types. It sends no email. Use only these designated login credentials for the financial demo and distribute them privately.

## 4. Configure Brevo Free without sending mail during setup

1. Create or select the approved **Free** Brevo account using the owner's authorized email and complete account verification. Open **Transactional** and confirm SMTP sending has been activated. Check the current daily quota and plan. The documented Free quota is 300 sends per day. [Brevo Free limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)
2. Open **Settings → Senders, Domains & Dedicated IPs → Senders**. Add the approved sender name and address and complete Brevo's verification. If using a domain the owner controls, follow **Domains → Add a domain** and publish the required existing DNS records. Brevo can rewrite addresses from domains that cannot be authenticated. Treat a free mailbox and actual deliverability as target checks. Do not buy a domain or upgrade to clear a sender issue. [Brevo domain and sender guidance](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-Domain-authentication)
3. Open **Settings → SMTP & API → SMTP**. Generate a dedicated SMTP key for this service. In Render, set `SMTP_USER` to the listed SMTP login, `SMTP_PASS` to that SMTP key, `MAIL_FROM` to the approved verified From value, `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=2525` and `SMTP_SECURE=false`. EventHub requires STARTTLS. Render documents outbound blocks on 25, 465 and 587 for Free web services. Actual port 2525 reachability remains a target check. [Brevo SMTP setup](https://developers.brevo.com/docs/smtp-integration) · [Render SMTP restrictions](https://render.com/articles/can-i-send-email-over-smtp-from-render)
4. After target transport approval, set `EVENTHUB_HOSTED_SMTP_MODE=verify` for one startup. Look for the sanitized Render log `hosted_smtp_verify` with outcome `connected`. This checks SMTP authentication and TLS without sending. Then return to `disabled` or, after explicit email approval, use `approved` and enter a comma-delimited list of up to ten approved test addresses in `EVENTHUB_HOSTED_SMTP_RECIPIENTS`. Verify OTP, resend and password reset only to those addresses. A failed TLS/auth check blocks SMTP acceptance and requires a separately approved change. [RB12](release-readiness.md)

## 5. Run the operator commands and exercise the demo

With the verified runtime, owner can enable the database marker. Confirm `GET /api/health/ready` reports `workers.hostedSandbox: enabled` and payment recovery becomes healthy.

```bash
node --env-file /private/path/eventhub-demo-owner.env backend/scripts/hosted-demo-owner.js enable
node --env-file /private/path/eventhub-demo-operator.env backend/scripts/hosted-operator.js submit inspect-payment "$PAYMENT_NUMBER"
node --env-file /private/path/eventhub-demo-operator.env backend/scripts/hosted-operator.js submit capture "$PAYMENT_NUMBER"
node --env-file /private/path/eventhub-demo-operator.env backend/scripts/hosted-operator.js status "$COMMAND_UUID"
```

| Command | Resource and prerequisite |
| --- | --- |
| `inspect-payment`, `capture` | The `PAY-SBX-…` number displayed in the authenticated sandbox payment panel or the internal `sbx_pi_…` reference. The existing payer creates the attempt first. Capture uses the stored THB amount and the existing late-payment rules. |
| `request-refund` | The paid Visitor Order ID from the booking detail. Returns the refund reference or a safe outcome code such as `USED_TICKET_RECONCILIATION`. Organizer rejection of a paid Vendor application instead creates its refund through the normal Organizer UI. |
| `inspect-refund`, `complete-refund` | The returned or displayed `sbx_rf_…` refund number. Wait for `PROCESSING` before submitting completion. Verify `COMPLETED` and the resulting ticket or booth state. |
| `cancel-event`, `inspect-cancellation` | The dedicated sample cancellation event ID from provisioning. Wait for existing cancellation/refund recovery work. Finish any prepared refunds and inspect until complete or a reconciliation count is visible. |
| `preview-settlement`, `create-settlement` | The market event ID after it ends and all blockers are resolved. Settlement creation returns the eligible payout reference or a no-transfer outcome. |
| `inspect-payout`, `complete-payout` | The `sbx_po_…` reference returned from settlement. Wait for `PROCESSING`, then complete and verify `PAID` and the settlement amount. |

For a short demo, complete free and paid booking and the Vendor review flow first. Refund an unused paid ticket and retain a different paid ticket. The owner can run `open-check-in` using the owner command to advance only the seeded market from `PUBLISHED` to `ONGOING`. Scan a retained ticket in the Organizer flow and verify that a second scan is rejected. Then use `complete-event` to advance the same synthetic market to `COMPLETED` and exercise settlement. Do not advance before the earlier browser actions are complete. The cancellation scenario remains independent. [Owner acceptance](owner-manual-acceptance.md)

## 6. Recovery and kill switch

- A submitted command shows its UUID and `QUEUED`. The CLI makes one bounded readiness request to wake Render. If cold start takes longer, the queued command persists. There is no polling scheduler outside Render. Reconnect and run `status UUID` from the Mac.
- Reuse the original UUID by passing it as the final `submit` argument when a response was lost. If the service accepted a provider event, the result is `ACCEPTED_FOR_RECOVERY`. Confirm its financial outcome via the permitted read or browser state. Concurrent duplicate captures for one attempt keep one provider event and one capture.
- Requests are valid for five minutes from issuance with up to 30 seconds of positive clock skew. The database allows ten new submissions per operator per one-minute window. A retry of the same visible UUID does not create another row. On expiry, confirm the old command is terminal and check the target resource before authorizing and signing a new command. On `RECONCILIATION_REQUIRED`, halt new requests for that resource and have the owner inspect the accepted event and ledger. Do not edit the financial records to force a result.
- For an immediate stop, run the owner command `disable` for the verified DB marker. Then set `EVENTHUB_HOSTED_SANDBOX_KILL_SWITCH=true` in Render and confirm readiness reports Hosted Sandbox disabled and authenticated payment creation returns HTTP 503. Work already inside a guarded transaction may finish. Inbox rows, result status and ledger remain available. The public payment webhook stays disabled throughout Hosted Sandbox operation. Re-enable after owner approval and verify the queued or expired commands before resuming.
- Rotate or revoke one operator by disabling the DB switch, revoking that SQL login and removing its HMAC key from Render. Review outstanding commands before resuming. Retain the inbox and financial evidence for audit according to the owner's retention decision.
