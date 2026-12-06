# EventHub M8 zero-cost deployment decision

Owner decision received 6 December 2026, Asia/Bangkok. Budget is **0 THB**. EventHub will use one Render Free Web Service for the React production build and the existing Express API on the same HTTPS origin. The business database for the demonstration will be a separate synthetic Neon Free project. Brevo Free is the first SMTP option. The earlier paid VM proposal has been superseded. E06 hosted implementation, cloud provisioning, migration, external email, Git push and deployment still require the specific approval below.

## Existing Neon and Review expiry

The owner identified `event-management` (`mute-rain-75303628`, AWS Singapore, Free) with branches `production`, `eventhub-m5-review` and `prisma-shadow`. The Console shows `2026-12-07 13:08:08` for Review expiry. Neon deletes the branch and its compute endpoints at expiry. The zero-cost preservation option is **Branches → eventhub-m5-review → Update expiration → uncheck Automatically delete branch after → Save**, subject to confirming the Free plan and capacity. Retaining a branch still consumes Free branch/storage quota. The change awaits approval or owner action in Console. No expiry, branch or plan was changed. [Neon branch expiration](https://neon.com/docs/guides/branch-expiration)

| Existing endpoint | Schema | Read-only backup on 6 December 2026 (ICT) | Portable application restore |
| --- | --- | --- | --- |
| Original `acf68e071c7c` | 3/8 migrations, matching checksums | 22:28:30, 223,265 bytes, SHA-256 `3e1e9218…e2a88` | 31 public tables, 89 indexes, 51 foreign keys |
| Review `c4d92e8bf00c` | 6/8 migrations, matching checksums | 22:28:18, 267,068 bytes, SHA-256 `463466e6…a89996` | 36 public tables, 112 indexes, 58 foreign keys and 9 enabled custom triggers |
| Shadow `ee31ab705e70` | No application migration history | Outside this backup scope | Outside the demo |

Both whole archives were created using TLS with hostname verification and read-only PostgreSQL sessions. The private Mac backup directory is outside the repo on a FileVault-encrypted volume, with directory access 0700 and files 0600. Whole archive inventories and SHA-256 were checked. The local application restore omitted original roles/ACLs, provider-managed schemas, and only Neon's `pg_attver` storage metadata in the derived restore input. Entire source archives were retained unchanged. Rehearsal cluster accepted only a private Unix socket and was removed after verification. [Backup evidence and recovery procedure](database-backup-recovery-runbook.md)

Local comparison of shared columns by row ID found 3 Review-only Orders and Order Items, 1 Review-only Vendor Application and no Original-only rows in the 11 tables compared. Shared differences were 3 Orders, 2 Applications, 2 Booths and 2 Payments. Users, Events and Tickets matched in the compared data, with 21, 16 and 2 rows respectively. These results support retaining both archives and deciding any data reconciliation separately. Neither database nor its archive is a source for the synthetic demo.

## Candidate targets for execution approval

| Resource | Proposed exact definition to approve | Actual identity still to verify |
| --- | --- | --- |
| Render | `eventhub-zero-demo`, Singapore, one Hobby workspace Free Node Web Service, existing GitHub repo `pornrarat5441-web/event-management-website`, branch `feat/agent-final-integration`, automatic deployment off. Expected provider URL `https://eventhub-zero-demo.onrender.com` if available. | Owner workspace, no payment method or paid add-on, quota headroom, service name availability, resulting service ID and assigned URL |
| Neon | New **separate** Free project `eventhub-zero-demo`, AWS Singapore, initial branch `production` in that new project, database `eventhub_demo`, dedicated roles, verified direct TLS. Use the minimum compute setting with auto-suspend and load synthetic fixtures only. | Project/branch/database IDs and direct endpoint issued for the new project, Free plan and quota. Reverify exact identity before migrations/seed. |
| SMTP | Brevo Free transactional `smtp-relay.brevo.com:2525`, STARTTLS, approved verified sender and approved test recipients entered through private provider configuration | Account activation, verified sender/from address and recipients, actual Render port 2525 egress. Use Brevo's HTTPS transactional API as the Free fallback if approved separately. |
| Git and RC | Use the implementation commit listed in [Agent Progress](agent-progress.md#m8-zero-cost-resume). The eventual hosted-finance RC will be pinned after the E06 implementation and its isolated tests. | Authorization to push the specified branch/SHA, run migrations against the exact new Neon project, create the one Render service, deploy the pinned commit and run the listed target tests |
| Review preservation | Keep the branch in `mute-rain-75303628` under the existing Free plan. Remove expiry from `eventhub-m5-review` only if Free quota is confirmed. | Owner action or narrow authorization for that named Console change. Archive remains available either way. |

There is no authenticated Render or Brevo workspace access or Neon control-plane credential available in this session. Public plan availability has been checked. Account-specific eligibility, actual quotas and cloud resource IDs are still unverified. No paid resource, payment method, plan change, domain purchase, persistent worker or auto-upgrade is part of this decision.

## Free service limits and controls

| Service | Official limits checked for this plan | Release implications |
| --- | --- | --- |
| Render Free | 0.1 CPU and 512 MB, 750 running hours/workspace/month, current Hobby workspace 5 GB outbound bandwidth and 500 build minutes/month. Sleeps after 15 idle minutes, wake takes about one minute, local filesystem ephemeral, no shell/SSH, one-off jobs or paid persistent disk. Outbound ports 25/465/587 blocked. Public outbound load and workspace bandwidth/build quotas apply. | Use one web process with recovery on startup and no external keep-alive scheduler. Use no payment method so documented overage behavior is suspension or paused builds. Monitor workspace usage. Test first request after idle and bounded operator wake. |
| Neon Free | 100 CU-hours/project/month, 1 GB storage/project, 5 GB public transfer/project/month, 10 branches/project, automatic suspend after 5 minutes of DB inactivity, up to 6 hours or 1 GB instant restore history. | Do not attach new compute to original or Review for demo. Keep backup outside provider and use a separate project to isolate usage and identity. Worker and health queries can keep Neon awake while Render is active. Check real consumption before release. |
| Brevo Free | 300 sends/day including transactional, provider verified sender rules, STARTTLS on port 2525 supported. | Port 2525 is outside Render's documented block and has not been verified from an actual instance. Confirm sender and allowed recipients in Brevo and test handshake without sending. A verified free mailbox may be rewritten by Brevo if its domain cannot be authenticated. Confirm deliverability with the authorized test addresses before using the flow. |
| Railway contingency | Officially advertises a free credit-based tier. Account eligibility and sufficient effective credit over the intended demo interval have not been verified. | Keep Render as primary. Consider Railway only after proving it fits the required interval at zero cost without a payment method. |

[Render Free limits](https://render.com/docs/free) · [Render usage and billing](https://render.com/docs/faq) · [Compute](https://render.com/docs/compute-plans) · [Bandwidth](https://render.com/docs/outbound-bandwidth) · [Build minutes](https://render.com/docs/build-pipeline) · [Neon Free and quota enforcement](https://neon.com/docs/introduction/plans) · [Brevo Free](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) · [Brevo SMTP](https://developers.brevo.com/docs/smtp-integration) · [Brevo sender rules](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-Domain-authentication) · [Brevo HTTPS API](https://developers.brevo.com/reference/send-transac-email) · [Railway plans](https://docs.railway.com/pricing/plans)

## Consolidated execution package

1. Confirm exact free Render workspace/service name and Neon organization/project as above, authorize creation of only those Free candidates, and record actual resulting IDs/endpoint. Verify no billing method, plan upgrade or paid add-on.
2. Treat preservation independently of deploy. Confirm whether the owner will remove only the Review branch TTL in Console or authorize that specific change. Existing branch data stays untouched.
3. Approve or revise the [hosted demo trust boundary](hosted-sandbox-security.md). Then implement and test on an isolated database before accepting a finance-enabled RC.
4. Verify the generated Neon project/branch/database/endpoint and Free plan. Obtain named-target migration and synthetic-fixture approval before running repository migrations. Use the approved branch/SHA and the [Render deployment runbook](deployment-runbook.md).
5. Confirm SMTP sender and exact test recipients through an authorized channel. Approve the push and manual deployment of the pinned RC and the [target acceptance scope](owner-manual-acceptance.md). Check cold start, worker recovery, origin, cookie security, OTP/reset, role journeys, capture/refund/payout and physical QR. RB01–RB14 remain the release controls.
