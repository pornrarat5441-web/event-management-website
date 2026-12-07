# EventHub Agent Progress

## M5 — Shared Payment Sandbox

เริ่มบน `feat/agent-final-integration` ที่ M4 checkpoint `bbf822674397c0052bfd102a7aae42ee22843674` โดย working tree และ index สะอาด. `git ls-remote --heads origin` ใน sandbox ออก 128 เพราะ DNS, รอบ read-only ที่อนุญาตออก 0 และทั้ง 10 refs ตรงกับฐาน M4. `main` ยังเป็น `8835884a5fbd0f9f8f0be8e21f0135825c4faab6`. ไม่มี Developer B/Gemini ref ใหม่ให้รวม. [มติ P01–P08](agent-decisions.md#มติที่เจ้าของอนุมัติสำหรับ-m5)

M5.0 ตรวจ bare routes, legacy reads, M4 locks/expiry, issuer และ idempotency. M5.1 กำหนด durable provider state, trusted event inbox, capture และ compensation. HTTP สอง write paths ยังคืน 503 ระหว่างสร้างและยืนยัน pipeline. ผล M4 เป็น historical baseline สำหรับรัน regression ใหม่. [Payment architecture](payment-architecture.md)

M5.2 migration `20261206030000_internal_payment_sandbox` เพิ่ม provenance, provider intents/events/captures/refund intents และ constraints เฉพาะ sandbox. รัน `npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh integration` บน loopback ออก 0 สำหรับ schema slice (ordinary 298, PostgreSQL 69). รอบที่เพิ่ม sandbox fixtures ยืนยัน Prisma validate/generate/deploy/status/diff อีกครั้งผ่านครบ 5 migrations และไม่มี drift. รอบนั้นมี fixture fail 1 เนื่องจากจอง paid ด้วยบัญชีที่ออกตั๋วฟรีในงานเดียวกัน แยก actor เพื่อคง C10 แล้วรอรันซ้ำ. ยังต้องยืนยัน populated upgrade, full sandbox lifecycle และ browser journeys.

M5.3–M5.9 Backend ผ่าน `NODE_OPTIONS=--trace-deprecation npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh all` ออก 0 (ordinary 301, PostgreSQL 81 รวม M5 ใหม่ 12, Chrome M2 14). เพิ่ม `20261206034500_sandbox_compensation_guard` สำหรับ capture link, exact amount และ accepted evidence ก่อน refund COMPLETED. Prisma validate/generate/deploy/status/diff ผ่าน 6 migrations, backend lint ผ่าน. Chrome M5 ระหว่างพัฒนาผ่าน Visitor checkout, duplicate/failed/expired attempts, late Visitor และ Vendor paid-pending-review. กรณี late Vendor ยังรอยืนยัน client refresh หลัง trusted completion ในรอบถัดไป.

M5.10–M5.12 Chrome M5 รอบถัดไปผ่าน 8 กลุ่ม รวม late Vendor หลัง reassign, account switching และ mobile focus. Chrome M3 9 และ M4 8 กลุ่มผ่านด้วย. `m5-upgrade` ตรวจฐาน M4 ที่มี Application/Payment/Refund เก่าก่อนลง M5 และ Prisma diff ว่าง. Demo smoke เช็กหน้า 200, webhook ที่ไม่มี signature 401 และไฟล์ credential mode 0600 จากนั้น Ctrl+C หยุดคลัสเตอร์และล้างเนื้อหาไฟล์ทดสอบ. เพิ่ม regression สำหรับ rollback หลังสร้าง intent, notification และ refund submission ก่อน checkpoint สุดท้าย.

### M5 checkpoint วันที่ 6 ธันวาคม 2026 (Asia/Bangkok)

M5 ผ่าน exit gate ของ Shared Payment Sandbox. Working tree บน `feat/agent-final-integration` สะอาด. GitHub heads ทั้ง 10 ตรงกับ cached refs หลังจบ. Commits จาก M4 คือมติ/architecture `a26a9d9943cd605cc6a77a3bef569a6f8e6bbf35`, schema `8f8b6043e56f9667c380e51bd0a4488756490781`, backend `89faf8ac91e167da20364343ce097f6856cdc515` และ checkout/CLI/verification `16b5cec1e7a0668f1e3a7ab2e933f84a95a0da58`. ใช้ `git log -1 -- docs/agent-progress.md` ดู documentation checkpoint SHA. ใช้ `git diff --name-status bbf822674397c0052bfd102a7aae42ee22843674..HEAD` ดูรายการไฟล์ทั้งหมด.

| Slice | Status | หลักฐาน |
| --- | --- | --- |
| M5.0–M5.3 | Complete and verified | P01–P08, financial lock graph, schema/trigger, persistent provider state, safe activation และ CLI |
| M5.4–M5.5 | Complete and verified | Initiation reuse, exact amount, owner/role, raw signed webhook, event/capture identity, lost-response และ early rollback |
| M5.6–M5.7 | Complete and verified | One ticket และ matching Vendor booth, issuance/notification rollback และ retry |
| M5.8–M5.9 | Complete and verified สำหรับ P08 | Durable full refund ต่อ eligible capture, no over-refund, failed refund retry ด้วย operation เดิม, accepted event recovery, real lock waits และ multiple workers |
| M5.10–M5.12 | Complete and verified | Visitor/Vendor checkout ผ่าน canonical APIs, QR privacy, polling, late compensation, Chrome network และ regression |
| M5.13 | Complete and verified | Ordinary tests, PostgreSQL, browser, lint/build, migrations และเอกสาร runbook/checkpoint |

`backend/src/payments/` ใช้ shared initiation, sandbox provider, trusted protocol, event worker และ Refund read. `backend/src/reservations/` ประสาน pending capture กับ expiration. `backend/src/app.js` เมานต์ raw webhook ก่อน JSON parser และเพิ่ม `GET /api/refunds/:refundId` สำหรับการอ่านตามสิทธิ์. Checkout ทั้งสองใช้ `SandboxPayment.jsx` บน routes เดิม. `backend/scripts/payment-sandbox.js` เป็น CLI สำหรับ isolated operator. [Test IDs และ API inventory](agent-audit.md#m5--shared-payment-sandbox) · [Architecture/M6 boundary](payment-architecture.md)

### คำสั่งและผล M5

Node 26.9.0, npm 11.19.1, PostgreSQL 18.6, Prisma/adapter 7.10.1, pg 8.23.1 และ Chrome 158.0.8127.108 บน macOS. ผล regression สุดท้าย 0 failed / 0 skipped.

| Exact command | Exit / ผล |
| --- | --- |
| `NODE_OPTIONS=--trace-deprecation npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh all` | 0. Ordinary backend **302 ใน 26 files**, real PG **87 ใน 5 files** (69 baseline + 18 M5), backend lint, Chrome M2 **14 groups**, 6 migrations และ no drift |
| `EVENTHUB_M2_PG_PORT=55967 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m5-integration` | 0. M5 **18 real PG tests** ใน 1 file |
| `EVENTHUB_M2_PG_PORT=55567 EVENTHUB_M2_API_PORT=55568 EVENTHUB_M2_VITE_PORT=55569 EVENTHUB_M2_BROWSER_PORT=55570 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m3-browser` | 0. Chrome M3 **9 groups** |
| `EVENTHUB_M2_PG_PORT=55767 EVENTHUB_M2_API_PORT=55768 EVENTHUB_M2_VITE_PORT=55769 EVENTHUB_M2_BROWSER_PORT=55770 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m4-browser` | 0. Chrome M4 **8 groups** |
| `EVENTHUB_M2_PG_PORT=55667 EVENTHUB_M2_API_PORT=55668 EVENTHUB_M2_VITE_PORT=55669 EVENTHUB_M2_BROWSER_PORT=55670 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m5-browser` | 0. Chrome M5 **8 groups** |
| `EVENTHUB_M2_PG_PORT=55867 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m5-upgrade` | 0. M4 populated upgrade รักษา legacy IDs/FKs, amount และ null provenance. ตรวจ trigger/partial indexes, reject wrong payer/amount และ reject orphan intent. Prisma no drift |
| `EVENTHUB_M2_PG_PORT=56067 EVENTHUB_M2_API_PORT=56068 EVENTHUB_M2_VITE_PORT=56069 EVENTHUB_M2_BROWSER_PORT=56070 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m5-demo` | Frontend smoke 200, unsigned webhook 401, credential files 0600. หยุดด้วย Ctrl+C ออก 130 และปิดไฟล์ credential |
| `npm --prefix frontend run lint` และ `VITE_API_URL=http://127.0.0.1:3000 npm --prefix frontend run build -- --mode audit` | 0. 101 modules, JS 490.28 kB / gzip 135.34 kB |
| `bash -n backend/integration/run-local-m2.sh` และ `git -c core.whitespace=cr-at-eol diff --check bbf8226..HEAD` | 0. คง CRLF เดิมของ API contract |

Runner ใช้ `env NODE_ENV=test PAYMENT_WEBHOOK_SECRET= npm test`, `npm run lint`, `npx --no-install vitest run --config vitest.integration.config.js`, Prisma `validate`, `generate`, `migrate deploy`, `migrate status`, `migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` กับ `--config prisma.test.config.ts`. ตรวจ `$queryRaw` ผ่าน `pg_stat_activity` ใน lock-wait fixture. การลง migration และ browser/operator tests ใช้ loopback cluster ที่ตรวจ database, host และ data directory แล้วเท่านั้น.

**ตัวอย่างหลักฐานใน DB ทดสอบ** capture 12.34 THB สองครั้งที่ reference ต่างกันได้ยอดรับจำลอง 24.68 THB และ Ticket หนึ่งใบ. Refund ที่สำเร็จเป็น 12.34 THB ผูก capture ส่วนเกิน. Capture แบบ event replay มี receipt เดียว. กรณี Vendor เก็บ snapshot 100.00 THB แม้ booth type ขึ้นเป็น 129.90 THB แล้วได้ `PAID_PENDING_REVIEW` และ booth `RESERVED_PENDING_REVIEW` ของใบสมัครเดิม. Late Vendor หลัง reassignment ได้ Refund ของ Payment เดิมและผู้ถือบูธใหม่คง ID/deadline. Injected failures หลัง provider intent, ticket, Vendor notification และ refund submit ตรวจ rollback และ retry ที่รักษา identity เดิม.

**ผลระหว่างทำงาน** ชุด ordinary เคย fail 2 จาก mock Payment ที่ขาด payer/parent projection และ PG fail 1 เพราะใช้บัญชีเดียวจอง paid หลังออกตั๋วฟรีในงานเดิม. แก้ test fixtures ให้ตรง contract. Chrome รอบแรกพบ worker ลง reconciliation ถาวรระหว่างมี trusted capture รอ delivery. ปรับให้ defer ชั่วคราวแล้วตรวจซ้ำหลัง disposition. Chrome กรณี late Vendor เช็ก persisted refund และกดอ่านสถานะใหม่หลังเข้า terminal state. ทุกชุดสุดท้ายผ่าน. `pg` ยังเตือนซ้อน query ผ่าน `PgTransaction.performIO/queryRaw` และ generated Prisma interpreter ตาม trace. ไม่มีการ upgrade driver. Compatibility กับ pg 9 ยังไม่ได้ยืนยัน.

**ขอบเขตหลัง checkpoint** Payment Sandbox ปิดโดยปริยายและใน production. ไม่มีการ deploy, push, merge เข้า main, migrate shared Neon หรือโอนเงินจริง. M6 รออนุมัติสำหรับ Organizer review/rejection, general refunds, booth release หลัง reject, event cancellation, fees, payout และ settlement ตาม C13 ที่เหลือ. [Sandbox demo และ operator commands](payment-sandbox-runbook.md) · [M6 resume boundary](payment-architecture.md#m6-resume-boundary)

## M4 — Reservation & Expiration

เริ่มต่อบน `feat/agent-final-integration` ที่ M3 checkpoint `542f80e9015d877cd03f9865a67b0de3bfddcd5d`. ตอนกู้สถานะมี 9 tracked changes, 7 untracked files และ index ว่าง. GitHub heads ทั้ง 10 ตรงกับ cached refs, `main` อยู่ที่ `8835884`. เก็บ partial changes ทั้งหมดไว้และตรวจ call sites ของ cancellation/expiry ก่อนแก้.

### สถานะตอนรับช่วง M4

| Slice | สถานะที่พบ | หลักฐานหรือขั้นต่อ |
| --- | --- | --- |
| M4.0 มติเจ้าของ | Complete and verified | D01–D06 และ C19 อยู่ใน agent-decisions.md แล้ว |
| M4.1 Lock graph | Implemented but not verified | มี architecture audit และ lock helpers ต้องรัน overlap จริง |
| M4.2 Schema/snapshot | Implemented but not verified | มี migration ใหม่, trigger และ exception model ต้องทดสอบ fresh/upgrade |
| M4.3–M4.4 Vendor reservation/cancel | Partially implemented | ใช้ transition ร่วมแล้ว ต้องตรวจ advisory/hold, price, rollback และ concurrency |
| M4.5 Ticket expiry | Partially implemented | transition และ capacity read มีแล้ว ต้องตรวจ cancellation regression และ worker |
| M4.6 Vendor/payment expiry | Partially implemented | transaction service มีแล้ว ต้องตรวจ linkage, unsafe evidence และ expired attempts |
| M4.7 Worker/reconciliation | Partially implemented | มี scheduling และ candidate service ที่ยังไม่ผูก server lifecycle |
| M4.8 Canonical migration | Partially implemented | DTO/legacy headers มีแล้ว หน้า Vendor ทั้งสามยังเรียก legacy client |
| M4.9–M4.11 Verification/checkpoint | Missing implementation | ต้องปรับ fixtures ให้เข้ากับ snapshot trigger แล้วรัน PostgreSQL, Chrome และ lint/build |

ไฟล์ใหม่ที่กู้ได้คือ migration `20261206021500_reservation_integrity`, `backend/src/reservations/{reservation-locks,reservation-state,reservation-transitions,reservation-expiration.service,reservation-worker}.js` และ [reservation-architecture.md](reservation-architecture.md). เริ่มจากตรวจ migration/ordinary regression และรวม worker เข้ากับ lifecycle ก่อนทดสอบชุด M4.

### Checkpoint การกู้และ migration

- `npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh integration` รอบกู้ครั้งแรก validate/generate/deploy/status/diff ผ่านกับ migrations ทั้ง 4 รายการ. Ordinary tests ออก 1 เพราะ doubles ของ cancellation ยังสะท้อน lock graph เดิม (290 ผ่าน, 8 failed). ปรับ mock ให้ตรวจ Event → Order → Payment และเพิ่มการตรวจ issued ticket ใน transaction.
- `NODE_OPTIONS=--trace-deprecation npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh integration` ต่อมาผ่าน 298 ordinary tests และ 61 PostgreSQL tests. เก็บ migration กับ Backend ที่เขียน snapshot ใน commit เดียวกันเพื่อให้ trigger และ application ใช้งานคู่กันได้ทุก checkpoint.
- `EVENTHUB_M2_PG_PORT=55567 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh upgrade` ออก 0. Deploy สาม migrations ของ M3, ใส่ synthetic legacy application/payment, deploy migration M4 แล้วตรวจ IDs, FKs, historical amount, legacy null, indexes, trigger และการปฏิเสธ snapshot ที่ผิด. Prisma diff ว่างทั้ง fresh และหลังอัปเกรด.
- Backend slice `c34e9567e1bce05877922f97b25fa5a47bcd0133` ผ่าน ordinary tests 298 และ PostgreSQL 68 (M4 ใหม่ 19) พร้อม backend lint. เก็บข้อจำกัด rollout, lock graph, worker config, reconciliation และ `pg` warning ใน [reservation-architecture.md](reservation-architecture.md).
- UI slice ย้าย Vendor reservation/history/payment ไปใช้ข้อมูล canonical. Chrome M4 ผ่าน 8 กลุ่ม, M3 ผ่าน 9 และ M2 ผ่าน 14. Frontend lint และ build ผ่าน. ตรวจ browser network ว่าไม่มี legacy read หรือ payment initiation.

### M4 checkpoint วันที่ 6 ธันวาคม 2026 (Asia/Bangkok)

M4 ผ่าน exit gate ของ Reservation & Expiration. Implementation commits คือ Backend `c34e9567e1bce05877922f97b25fa5a47bcd0133`, Vendor UI/Chrome `73bef11052df5b4620c568e3c547351b9de9e0ba` และ Vendor read hardening กับ targeted runner `5636b9bf31f908d666c56dca1a65ec76a93c2834`. ใช้ `git log -1 -- docs/agent-progress.md` ดู SHA ของ documentation checkpoint และ `git diff --name-status 542f80e9015d877cd03f9865a67b0de3bfddcd5d..HEAD` ดูไฟล์ทั้งหมด. `git ls-remote --heads origin` อ่าน refs อย่างเดียว ทั้ง 10 heads ตรงกับ cached refs ก่อนเริ่มและก่อนปิดงาน. `main` อยู่ที่ `8835884a5fbd0f9f8f0be8e21f0135825c4faab6` ไม่มี ref ใหม่จาก Developer B/Gemini ให้ integrate. Migration ใช้เฉพาะคลัสเตอร์ชั่วคราวที่ตรวจ identity แล้ว. Working tree ของ `feat/agent-final-integration` สะอาดที่ checkpoint.

| Slice | Final status | หลักฐาน |
| --- | --- | --- |
| M4.0–M4.2 | Complete and verified | มติ D01–D06/C19, canonical lock graph, fresh deploy และ M3 populated upgrade, immutable snapshot/deadline และ database trigger |
| M4.3–M4.4 | Complete and verified | Concurrent booking/cancel/reclaim, exact time boundary หลัง locks, historical amount, one hold per booth, stale operations, matching release, rollback และ replay. T22/T27/T30/T32–T35 |
| M4.5–M4.6 | Complete and verified สำหรับ M4 | Real PG ตรวจ ticket/vendor expiry, capacity เดิม, independent attempt, terminal states, paid/issued/refund protection, effective GET และ containment. T18–T25/T31/T35/T39/T47 |
| M4.7 | Complete and verified | Database lock monitoring, startup/restart, bounded worker batches, multi-instance, in-flight shutdown, retry และ reconciliation. T25/T35 |
| M4.8–M4.10 | Complete and verified | Existing canonical APIs และ React paths, PostgreSQL overlap/rollback, legacy deprecation, Chrome network, countdown/reload, role switching, mobile และ keyboard. T11/T13/T23/T26/T29/T34/T49–T53/T55/T56 |
| M4.11 | Complete and verified | Backend/frontend lint, build, Prisma validate/generate/migrate/status/diff, documents, DBML และ Git checks |

`backend/src/reservations/` รวม lock graph, deadline/evidence, transition, discovery และ worker. `server.js` ต่อเข้ากับ lifecycle. `ticket-orders`, `vendorApplication`, `events`, `payments` และ shared idempotency ใช้ข้อมูลจริงและ state guards ใน scope M4. Prisma/DBML บันทึก vendor amount/deadline, exception table และ 4 candidate indexes. `VendorApplications.jsx`, `vendorReservationStorage.js`, reservation/history/payment และ Event Detail ใช้ canonical endpoints เดิม. รายละเอียดขอบเขตและ tests เพิ่มเติมอยู่ใน [agent-audit.md](agent-audit.md#m4--reservation--expiration).

### คำสั่งและผล M4

Node 26.9.0, npm 11.19.1, PostgreSQL 18.6, Prisma 7.10.1 และ Chrome 158.0.8127.108 บน macOS. ทุกชุดสุดท้ายมี 0 failed และ 0 skipped.

| Exact command | Exit / ผล |
| --- | --- |
| `NODE_OPTIONS=--trace-deprecation npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh all` | 0. Ordinary 298/25 files, PostgreSQL 69/4 files (Auth 10, M2 25, M3 14, M4 20), Chrome M2 14 groups, backend lint, fresh Prisma deploy ครบ 4 และ no schema drift |
| `EVENTHUB_M2_PG_PORT=55767 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m4-integration` | 0. PostgreSQL M4 20/1 file |
| `EVENTHUB_M2_PG_PORT=55667 EVENTHUB_M2_API_PORT=55668 EVENTHUB_M2_VITE_PORT=55669 EVENTHUB_M2_BROWSER_PORT=55670 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m3-browser` | 0. Chrome M3 9 groups |
| `EVENTHUB_M2_PG_PORT=55567 EVENTHUB_M2_API_PORT=55568 EVENTHUB_M2_VITE_PORT=55569 EVENTHUB_M2_BROWSER_PORT=55570 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m4-browser` | 0. Chrome M4 8 groups พร้อม worker จริงและ API network assertions |
| `EVENTHUB_M2_PG_PORT=55667 npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh upgrade` | 0. Deploy M3, ใส่ legacy data, deploy M4, preserve IDs/FKs/history/legacy nulls, ตรวจ trigger/indexes และ Prisma no schema drift |
| `npm --prefix frontend run lint` และ `VITE_API_URL=http://127.0.0.1:3000 npm --prefix frontend run build -- --mode audit` | 0 ทั้งสองคำสั่ง. 99 modules, JS 483.65 kB / gzip 133.54 kB |
| `bash -n backend/integration/run-local-m2.sh` และ `git -c core.whitespace=cr-at-eol diff --check 542f80e..HEAD` | 0. คง CRLF เดิมของ API contract |

Runner เรียก `npm ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0`, `env NODE_ENV=test PAYMENT_WEBHOOK_SECRET= npm test`, `npm run lint` และ `npx --no-install vitest run --config vitest.integration.config.js`. Prisma ใช้ `npx --no-install prisma validate --config prisma.test.config.ts`, `generate`, `migrate deploy`, `migrate status` และ `migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` กับ config เดียวกัน. ตรวจ catalog และข้อมูลเก่าด้วย `integration/assert-m4-upgrade.sql` เพิ่มเติม. `rg -n '/api/vendor/applications|createVendorPayment|getVendorApplicationsDetail' frontend/src frontend/index.js` ออก 1 เพราะไม่มี runtime matches ตาม C19.

หลักฐาน PostgreSQL หลัง commit transaction ได้แก่ ผู้ชนะหนึ่งรายต่อบูธและหนึ่งใบสมัครใหม่จาก concurrent contenders, ใบสมัครเก่าคงอยู่เป็น PAYMENT_EXPIRED, pending attempt เป็น EXPIRED, ผู้ถือใหม่คง ID/deadline เดิมหลัง stale expiry/cancel, และการยกเลิกหนึ่งบูธไม่เปลี่ยนบูธที่สอง. Price `19.99` คงเดิมหลังราคาปัจจุบันเป็น `124.52` และการจองใหม่ snapshot `124.52`. บังคับ lock รอครบด้วย `pg_stat_activity`, inject write failure ตรวจ rollback ของ business/idempotency และเริ่ม worker สอง instance หลังถึง deadline โดยได้ final state เดียว. Regression สำหรับ attempt ที่ผูกผิดผู้จ่ายตรวจให้ list/detail คืนสถานะเดียวกัน ซ่อน payment และปิด cancellation โดยรักษา hold และ attempt. Chrome ตรวจ loading/error/empty, payment read redaction และไม่พบ client calls ไปยัง legacy endpoint.

ระหว่างทำงาน `all` เคยออก 1 จาก fixture ของเทสต์ใหม่สองกรณี ปรับการเรียก helper ให้ส่ง Booth object และปรับ cross-event fixture ให้เคารพ unique constraint บน `held_by_application_id`. macOS sandbox เคยปฏิเสธ `initdb` ที่ `shmget` ทั้ง `all` และ `m4-browser` ก่อนสร้างฐานได้ รันซ้ำด้วยการอนุญาตสำหรับ loopback จึงผ่าน. `pg` 8.23.1 ยังเตือนการเรียก query ซ้อนจาก Prisma adapter. Trace และข้อจำกัด pg 9 อยู่ใน [reservation-architecture.md](reservation-architecture.md#postgresql-driver-warning).

### งานหลัง checkpoint

ใช้ [M5 resume boundary](reservation-architecture.md#m5-resume-boundary) เมื่อได้รับอนุมัติ M5. `POST /api/payments` และ `/api/payments/webhook` ยังคืน `503 PAYMENT_PROVIDER_UNAVAILABLE`, private read ใช้ `qrPayload: null`. T36–T38 และ T40 ส่วน trusted payment/fulfillment ยังรอ M5. C09/C13, late-payment compensation, review, refund และ payout รอเจ้าของอนุมัติตาม milestone. ข้อมูล legacy ที่ไม่ทราบยอดคง null. Shared Neon rollout และตรวจ anomalies จริงต้องได้รับอนุมัติแยก. M4 หยุดที่ local checkpoint.

## M3 — Organizer Setup & Vendor Features

วันที่ 6 ธันวาคม 2026 (Asia/Bangkok). M3 ผ่าน exit gate ในขอบเขต Organizer Setup & Vendor Features และหยุดที่ checkpoint. เริ่มจาก M2 documentation checkpoint `f4189367245750a5cbf3ff47b2398d5d357c7c37` ซึ่งมี implementation `85184f80657546600f1e4739dfbc1eafac796980`. Branch `feat/agent-final-integration` สะอาดก่อนเริ่ม. GitHub heads ทั้ง 10 รายการตรงกับ cached refs ทั้งก่อนเริ่มและก่อนปิด checkpoint โดย `main` ยังอยู่ที่ `8835884a5fbd0f9f8f0be8e21f0135825c4faab6`. ไม่มี ref ใหม่จาก Developer B หรือ Gemini ให้ integrate. Implementation commits คือ Backend `9b67fcf5fc18d8690911a5d1e676c40c7885d830` และ UI/Chrome `a4756343779b832b0fcf13b42980609e1599a8a5`. ใช้ `git log -1 -- docs/agent-progress.md` ดู SHA ของ documentation checkpoint.

### งาน M3

- **Vendor** ปรับ `vendor-profiles` และ `vendor-products` ให้ category replacement เป็น atomic, validate HTTPS และราคา, mutation ผูกกับ profile เจ้าของ. เปิด public shop/product routes ตาม C02 และแสดง active product ใน Event Detail เดิม. `vendorApi.js`, `vendorBoothApi.js` และหน้าร้านเดิมรองรับค้นหา/กรอง/แบ่งหน้าและข้อมูลบูธจากเซิร์ฟเวอร์. `vendor-booking-eligibility.js` ใช้ C03/C11 กับ discovery และ application backend. Legacy application reads ใช้รูปเดิม.
- **Organizer** `organizer-events.{routes,service}.js` ใช้ owner-scoped profile/event/booth/ticket/application reads. UI เดิม 14 paths ต่อผ่าน `organizerApi.js`, `useOrganizerResource.js` และ Organizer workspace ที่ใช้ Navbar/Sidebar เดิม. หน้า finance/analytics แสดงสถานะรอเชื่อมระบบ. Organizer event publication ใช้ advisory key และ event lock. UI ยืนยันก่อน publish, ใช้ key เดิมเมื่อ response หาย และอ่านสถานะใหม่จาก Backend.
- **ความปลอดภัยและฐานข้อมูล** เอา payment initiation path ของทั้งสอง role เข้าสู่ containment เดียวกันและปิดการคืน payment QR. Webhook ยัง 503. เพิ่ม 7 method/path entries เป็น 53 รวม `GET /` (52 ใต้ `/api`). Frontend paths 40, schema 30 models, migrations 3. การตรวจ migrate ใช้คลัสเตอร์ใหม่แบบ loopback. [รายละเอียด API, coverage และ lock ordering](agent-audit.md#m3--organizer-setup-และ-vendor-features)
- **Tests/fixtures** เพิ่ม `organizer-vendor.integration.js`, `seed-m3-browser.mjs`, `m3-organizer-vendor-browser.mjs`. ขยาย isolated runner และ fixture cleanup เดิม. [วิธีรันและเตรียม back-office data](local-integration-testing.md)

### คำสั่งและผลทดสอบ

Node 26.9.0, npm 11.19.1, PostgreSQL 18.6, Prisma 7.10.1 และ Chrome 158.0.8127.108 บน macOS.

| Exact command | Exit / ผล |
| --- | --- |
| `git status -sb -uall`, `git log -1 --format='%H %s' -- docs/agent-progress.md`, `git diff --name-status f418936..HEAD` | 0. Baseline ตรงกับ checkpoint M2 ก่อนแก้ |
| `git ls-remote --heads origin` | 128 จาก DNS ใน sandbox. อ่าน refs หลังอนุญาตออก 0 |
| `npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh integration` (ระหว่างทำงาน) | รอบแรก 1 จาก assertion รูป query Organizer owner. คืนรูป relation filter เดิมและรันซ้ำออก 0, ordinary 298 และ PostgreSQL 48 ก่อนเพิ่ม expired-hold case |
| `npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh m3-browser` | 0. Chrome M3 **9 กลุ่มผ่าน / 0 failed / 0 skipped** |
| `NODE_OPTIONS=--trace-deprecation npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh all` | 0. Backend **298 ผ่าน** ใน 25 files, PostgreSQL จริง **49 ผ่าน** ใน 3 files (Auth 10, M2 25, M3 14), Chrome M2 **14 กลุ่มผ่าน**. 0 failed / 0 skipped |
| `npm --prefix frontend run lint` | 0 |
| `VITE_API_URL=http://127.0.0.1:3000 npm --prefix frontend run build -- --mode audit` | 0. 98 modules, JS 494.99 kB / gzip 135.09 kB |
| `git -c core.whitespace=cr-at-eol diff --check f418936..HEAD` | 0. ตรวจ staged diff แต่ละ commit และเก็บ CRLF เดิมของ API contract |

Runner ใช้ `npm ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0` ในสำเนา backend. เรียก `npm test`, `npm run lint` และ `npx --no-install vitest run --config vitest.integration.config.js` ภายใต้ test env และ isolated DB guards. Prisma รัน `npx --no-install prisma validate --config prisma.test.config.ts`, `generate`, `migrate deploy`, `migrate status` และ `migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` กับ config เดียวกัน. Browser ใช้ Chrome CDP + Vite + Express + PostgreSQL จริง.

- คำเตือน `pg` เรื่อง query ซ้อนยังเกิด. Trace ผ่าน `PgTransaction.performIO/queryRaw` ใน `@prisma/adapter-pg` และ interpreter ของ generated Prisma client. การทดสอบ row locks รอ transactions คนละ connection และตรวจ persisted state หลัง commit. ยังต้องติดตาม driver compatibility ก่อน pg 9.
- รอบ Chrome M3 ระหว่างพัฒนาจบ exit 1 จากการจำลอง Enter บน mobile retry button และจากการหา Profile link ก่อนเข้า Organizer sidebar. ปรับ check แยก keyboard focus กับ retry action และทดสอบ navigation ผ่านเส้นทางจริง.

### Acceptance และ resume

- **Complete and verified ในขอบเขต M3** T10/T11/T13/T14/T17/T18/T26–T31/T39/T47/T50/T55. Registration compatibility และ session regressions จากชุดเดิมให้หลักฐานสำหรับ T02. T51 ครอบ Visitor regression ใน Chrome จากบัญชี fixture.
- **Partially implemented** T32–T35 reservation lifecycle, T41–T42 Organizer review, T49 งานการเงิน/analytics, T52 Vendor payment flow, T53 Organizer review และ T56 release-wide accessibility/browser coverage. **Out of scope** Organizer Event/Inventory CRUD ตาม C18, persisted expiry worker, payment activation, refund/payout, check-in, SMTP จริงและ deployment.
- เมื่ออนุมัติ M4 ให้เริ่มจาก static eligibility ใน `vendor-booking-eligibility.js` และ lock order ของ `vendor-applications.service.js` เทียบ ticket order locks ก่อนเพิ่ม matching release/expiry worker. รักษา payment containment จน M5. Legacy Vendor application consumers และ C19 ยังรอตัดสิน migration ตาม [agent-decisions.md](agent-decisions.md). C07/C09/C12/C13/C14/C16 ยังอยู่ตาม milestone ที่กำหนด.

## M2 — Complete Public & Visitor

อัปเดต 6 ธันวาคม 2026 (Asia/Bangkok). M2 ผ่านการตรวจในขอบเขต Public & Visitor และหยุดที่ checkpoint. เริ่มบน `feat/agent-final-integration` จาก checkpoint `f5f8807c74398e0a67897b6b016eed99e99ceb7a` ซึ่งรวม M1 implementation `aaf5af9712606a52e651bbb9da5cfdad425a212e`. ยืนยัน GitHub 10 heads ก่อนแก้และก่อน checkpoint รอบสุดท้าย โดย `main` อยู่ที่ functional base `8835884a5fbd0f9f8f0be8e21f0135825c4faab6`. Working tree สะอาดก่อนเริ่มและไม่มี commit ของทีมเพิ่มจาก checkpoint ที่อนุมัติ. Implementation SHA `85184f80657546600f1e4739dfbc1eafac796980`. ใช้ `git log -1 -- docs/agent-progress.md` ดู SHA ของ documentation checkpoint.

### งานและไฟล์ส่งมอบ

- **C01/C02** คง Favorites router/service/provider/button, owner scope และ composite PK เดิม. ใช้ public visibility subset กับ Favorites และ Visitor booking. `backend/src/events/public-events.{routes,schemas,service}.js`, `public-event-detail.js` และ `app.js` บังคับ matrix ก่อน count/การอ่าน และเพิ่ม `GET /api/event-categories` จาก table ที่ถูกต้อง. `vendorApplication/vendor-applications.service.js` คืน 404 บน hidden events เพื่อให้ direct apply ใช้ขอบเขตเดียวกับ Vendor discovery. คงพฤติกรรมการจองหลัง publish ตาม source ระหว่างรอมติ C03.
- **Public UI** `frontend/src/api/{eventsApi,eventDetailApi,upcomingEvents,vendorBoothApi}.js`, `components/EventResults.jsx`, `pages/{events,event-detail}.jsx` และ `pages/vendorPage/reserveAndPayment/venderEventDetail.jsx` ใช้ role-aware API, server pagination/counts, filter category/province/Bangkok start-date, Home preview และ authorized direct slug. Runtime public/Visitor ไม่มี fallback เป็น mock; JSX/URLs เดิม 40 paths.
- **C08/C10** `backend/src/events/public-ticket-types.js` คง stored SOLD_OUT และแยก projected sold out จาก capacity. `ticket-orders/ticket-orders.{service,read.service}.js` fail closed สำหรับประวัติที่มีการชำระ/ออกตั๋ว, อ่าน overdue/null-deadline pending เป็น EXPIRED และเพิ่ม `paymentStatus` จาก attempt เดียวกับ `paymentId`; บันทึกจริงยังคงตาม M4 boundary. ใช้ order/cancel/issuance/idempotency infrastructure เดิม. `payments/payments.routes.js` ปิดการเริ่มชำระค่าตั๋วของ Visitor; M1 webhook ยังคืน 503.
- **Visitor UI** `frontend/src/pages/{select-ticket,orders}.jsx` และ `api/orderHistoryApi.js` รักษา key/payload หลัง reload และ lost response, อ่าน Order Detail หลัง replay, ส่ง stale key ไปตรวจประวัติโดยไม่สร้างรายการใหม่, ใช้ deadline เดิมและ refetch ตอนครบกำหนด/กลับแท็บ, retry cancellation ด้วย key เดิม และเปิด order history ที่กรองตาม event. `/profile` ใช้ authenticated read เดิม และ My Tickets/QR ใช้ service/renderer เดิม.
- **เทสต์และเอกสาร** แก้ assertion ที่ชนกับ C08 ใน `backend/tests/public-ticket-types.test.js`. เพิ่ม `backend/integration/{public-visitor.integration.js,public-visitor-fixtures.js,local-test-database.js,run-local-m2.sh,seed-m2-browser.mjs,chrome-test-client.mjs,m2-browser.mjs}`. อัปเดต `README.md`, `docs/{agent-progress,agent-audit,agent-decisions,api-contract}.md` และเพิ่ม [local-integration-testing.md](local-integration-testing.md). ไม่มีการลบไฟล์, เพิ่ม package, เปลี่ยน schema/migrations หรือรัน migration บน shared DB.

### ผลการตรวจ

Node 26.9.0, npm 11.19.1, PostgreSQL 18.6, Prisma 7.10.1, Chrome 158.0.8127.108. Backend ใช้ copy ของ source และ clean install จาก lockfile; Vite/Express/Chrome เชื่อม loopback และ PostgreSQL ชั่วคราว. Directory/host/name guard และ cleanup ของ test fixtures ผ่าน.

| Exact command | Exit / ผล |
| --- | --- |
| `git status -sb -uall`, `git log -1 --format='%H %s' -- docs/agent-progress.md`, `git diff --name-status f5f8807..HEAD` | 0; baseline ที่ตรวจตรงกับ M1 |
| `git ls-remote --heads origin` | 128 จาก DNS ใน sandbox ก่อน rerun; หลังอนุญาตอ่าน remote ออก 0 และตรง cached refs ทั้งก่อนและหลังงาน |
| `npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh integration` (รอบแรก) | 0; ordinary 298, PostgreSQL 26 ก่อนเพิ่ม cases จาก Final Authorization |
| `npm_config_cache=/private/tmp/eventhub-m0.5bmL8y/npm-cache bash backend/integration/run-local-m2.sh all` (รอบยืนยัน) | 0; backend 298 tests, PostgreSQL 35 tests, Chrome 14 กลุ่ม ผ่านครบ |
| `npm ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0` (runner, backend copy) | 0; 351 packages ตาม lockfile เดิม |
| `npx --no-install prisma validate --config prisma.test.config.ts` และ `npx --no-install prisma generate --config prisma.test.config.ts` (runner) | 0 ทั้งคู่ |
| `npx --no-install prisma migrate deploy --config prisma.test.config.ts` และ `npx --no-install prisma migrate status --config prisma.test.config.ts` (runner) | 0 ทั้งคู่; apply 3/3 migrations เดิม, schema up to date |
| `npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.test.config.ts` (runner) | 0; schema diff ว่าง |
| `env NODE_ENV=test PAYMENT_WEBHOOK_SECRET= npm test` (runner, backend) | 0; **298 ผ่าน / 0 failed / 0 skipped** ใน 25 files |
| `npm run lint` (runner, backend) | 0; ผ่าน |
| `npx --no-install vitest run --config vitest.integration.config.js` (runner, PostgreSQL จริง) | 0; **35 ผ่าน / 0 failed / 0 skipped** ใน 2 files, แบ่งเป็น 10 Auth และ 25 Public/Visitor tests |
| `node backend/integration/m2-browser.mjs <run-directory> <api-port> <vite-port> <browser-port>` (เรียกจาก runner หลัง start Express/Vite) | 0; 14 กลุ่มผ่าน / 0 failed / 0 skipped. ผ่าน visibility ทั้ง 5 กลุ่มผู้ใช้, keyboard และ mobile viewport 390px |
| `npm --prefix frontend run lint` | 0; ผ่าน |
| `VITE_API_URL=http://127.0.0.1:3000 npm --prefix frontend run build -- --mode audit` | 0; 94 modules; JS 571.87 kB / gzip 146.77 kB, Vite warning chunk > 500 kB |
| `git diff --check -- . ':(exclude)docs/api-contract.md'`, `git -c core.whitespace=cr-at-eol diff --check` | 0; รักษา CRLF เดิมของ API contract |

รอบ Chrome ระหว่างพัฒนาจบด้วย exit 1 จาก selector countdown, จาก API 429 เมื่อเปิดเอกสารใหม่ทุกสถานะใน matrix และจากการรอ URL ก่อน redirect. รอบยืนยันแก้ test harness ให้ตรวจ countdown จาก DOM จริง, ใช้การนำทางใน SPA สำหรับ matrix, รอ URL ปลายทาง และแยก direct URL/reload ไว้ใน journeys ของตัวเอง. การทดสอบยังใช้ rate limit เดิมของแอป. PostgreSQL integration มี driver deprecation warning ของ `pg` เรื่อง query ซ้อนบน client เดียว.

### Acceptance และข้อจำกัด

| ID | สถานะ | หลักฐาน |
| --- | --- | --- |
| T13/T14 | Complete and verified | HTTP/PG matrix, count/page/filter search/category/province/date, category IDs แยก, public DTO/confirmed vendors; Chrome Home/search/empty/retry และ direct/in-app navigation |
| T15/T16 | Complete and verified | PG duplicate saves คงหนึ่งคู่, visible-only list + paging/tie order, 204 ซ้ำและ Account ACTIVE; Chrome save/remove failures, duplicate clicks, reload และ account switch |
| T17 | Complete and verified สำหรับ authorized read | API และ Chrome ตรวจข้อมูล Visitor ของตนเองและไม่คืน secret; ไม่ได้อนุมัติ profile edit |
| T18–T21 | Complete and verified สำหรับ M2 | Sale boundary เปิดแบบ inclusive/ปิดและ event start แบบ exclusive; free transaction, paid deadline/ผูก capacity; PostgreSQL เปิด lock แข่งขันหลายบัญชี/ประเภทและตรวจ row counts จริง |
| T22 | Complete and verified | PostgreSQL same-key concurrency/different payload/user-operation scope/expiry/auth replay guard; item/issuance failure rollback; Chrome lost response, stale key และ retry เหมือนเดิมหลัง reload |
| T23/T24 | Complete and verified | History/detail scopes, event/status/page filters, safe private DTO; cancellation same/new key, pending attempt update, rollback, reject unpaid misuse และ release/rebook. Chrome countdown ไม่ reset และแสดงล่าสุดจาก API |
| T25 | Partially implemented | PostgreSQL overdue/ไม่มี deadline ไม่กันความจุและไม่รับ cancellation; Chrome รอ deadline และจองใหม่. Persisted expiry/restart/reconciliation เป็น M4 |
| T27 | Partially implemented | Visibility regression: real Vendor discovery และ bookableForMe บน VENDOR_OPEN/PUBLISHED ตาม behavior เดิม, Guest/Visitor 401/403 และ hidden apply 404. Policy C03/C11 และ booking flow เต็มยังค้าง |
| T39 | Complete and verified สำหรับ M2 containment | M1 negative tests 5 cases ยังคงผ่าน; PG/HTTP untrusted webhook และ Visitor payment initiator ตอบ 503 โดยไม่มี payment/issuance |
| T40 | Out of scope | Trusted payment pipeline และ cross-domain races ต้องรอ M4/M5 |
| T47 | Complete and verified | PG ownership/no-store/eligible states/รายการไม่ส่ง QR; Chrome browser-only render, no storage/URL/browser/server log และ mobile viewport |
| T50/T55 | Complete and verified สำหรับ M2 | Regression suites, lint/build, M1 auth scenarios, isolated fixture identity/guard/cleanup และ Prisma consistency |
| T51/T56 | Partially implemented | Chrome Visitor flow จากบัญชี fixture, free/QR และ paid reservation/cancel ผ่าน. OTP delivery, paid fulfillment, staging, release-wide usability และ cross-browser QA ยังเป็น scope ถัดไป |

### M3 resume

หลัง owner อนุมัติ M3 ให้ยืนยัน C03/C04/C18 ตาม [agent-decisions.md](agent-decisions.md). เริ่มจาก Organizer list/detail owner scope ที่มี และ Vendor discovery/eligibility เดิม. ดู [coverage และ lock ordering](agent-audit.md#m2--public-และ-visitor-หลังอนุมัติ-c01c02c08c10) ก่อนเพิ่ม write operations. คง T25 persisted expiry ใน M4, T40/payment fulfillment ใน M5, C09/C13 finance ใน M5–M6 และ C12 check-in ใน M7. Forgot/reset UI และ tooling advisories ที่บันทึกตั้งแต่ M1 ยังอยู่นอก scope นี้.

## M1 — Stabilize Foundation

อัปเดต 6 ธันวาคม 2026 (Asia/Bangkok). M1 ผ่าน exit gate และหยุดที่ checkpoint พร้อมข้อจำกัดด้าน tooling ที่บันทึกไว้. Branch `feat/agent-final-integration`. เริ่มจาก M0 checkpoint `2e198cf4da56e0a76b865459c410cbd2748358ff`. เจ้าของยอมรับ audited source `c0c04b7` และ functional base `8835884a5fbd0f9f8f0be8e21f0135825c4faab6`. ผล `git ls-remote --heads origin` ตรงกับ cached refs ทั้ง 10 heads. `main` ล่าสุดยังอยู่ที่ `8835884` ซึ่งรวมงานล่าสุดของนิหน่อยในขอบเขตที่อนุมัติ. ไม่มี functional diff ระหว่าง source กับ M0 checkpoint. Implementation SHA `aaf5af9712606a52e651bbb9da5cfdad425a212e`; ดูเอกสาร checkpoint ล่าสุดด้วย `git log -1 -- docs/agent-progress.md`.

### สิ่งที่ส่งมอบใน M1

| ขอบเขต | งานและไฟล์ |
| --- | --- |
| A/B — routes และ lint | `frontend/index.js` ใช้ `ProtectedRoute` เดิมครอบ Organizer ทั้ง 14 URL และ redirect legacy `/vendor-event` หลังผ่าน Vendor guard. แก้ 13 lint errors ที่ `frontend/index.js`, `frontend/src/components/{ogSidebarLayout,vendorEventPreview}.jsx`, `frontend/src/pages/organizerPage/{organizerHistory,myEvent/organizerEventTicket}.jsx`, `frontend/src/pages/vendorPage/vendorEvent.jsx`. Organizer ticket options เป็นตัวอย่างแบบอ่านอย่างเดียวพร้อมข้อความแจ้งข้อจำกัด ไม่มี Organizer write API ใหม่ |
| C — auth regression | `frontend/src/api/{AuthProvider.jsx,authApi.js}`, `frontend/src/components/SiteNavbar.jsx`, `frontend/src/pages/{home,login}.jsx` แก้ browser reuse race ด้วย Web Locks สำหรับ cookie operations, logout ข้ามแท็บด้วยข้อความสถานะ, normalize/ตรวจ same-origin returnTo และแสดง Contact Us เฉพาะ guest บน Home. JWT ยังอยู่ใน memory, cookie/session/rotation/reuse/expiry และ password-reset revocation ฝั่ง backend ใช้ชุดเดิม |
| D — containment | `backend/src/app.js`, `backend/src/payments/payments.routes.js`, `backend/tests/payments-confirmation.http.test.js` ให้ webhook ตอบ `503 PAYMENT_PROVIDER_UNAVAILABLE` ทุก environment และไม่เรียก service; 5 HTTP negative cases. `frontend/src/pages/vendorPage/{reserveAndPayment/venderEventDetail,vendorReserve}.jsx` แจ้งการพักชำระเงิน, ใช้ใบสมัครจริงเป็นที่มาของ status, คงตรวจสถานะ/ยกเลิกการถือบูธตาม flow เดิม และหยุดสร้าง/แสดง QR ใน UI |
| E — dependencies | `backend/package.json`, `backend/package-lock.json` override เฉพาะ `cross-spawn` และ Effect ใน `@prisma/config`. Clean install และ Prisma validate/generate ผ่านที่ version เดิม |
| เอกสาร | `docs/agent-progress.md`, `docs/agent-decisions.md`, `docs/agent-audit.md`, `docs/api-contract.md`. Endpoint เดิม 45 รายการ, routes เดิม 40 paths. ไม่มี schema/migration ใหม่และไม่มีการรัน seed ไปยัง Neon |

### ผล regression M1

Node 26.9.0, npm 11.19.1, PostgreSQL 18.6, Chrome 158.0.8127.108. Backend run จากสำเนา source/lockfile เดียวกับ implementation, Chrome ใช้ Vite dev (React StrictMode) → local proxy → Express/Prisma → PostgreSQL ชั่วคราวจริง. รัน production frontend build แยก. Test credentials เป็น fixture ในคลัสเตอร์ชั่วคราว และไม่มี SMTP delivery หรือเงินจริง.

| คำสั่งที่รัน | Exit / ผล |
| --- | --- |
| `git status -sb -uall`, `git branch -vv`, `git log -5 --oneline --decorate`, `git diff --name-status 2e198cf..HEAD` | 0; เริ่มสะอาดจาก branch ที่อนุมัติ |
| `git ls-remote --heads origin` | 128 จาก DNS ใน sandbox → 0 เมื่อรันแบบอ่านอย่างเดียว; 10 heads ตรงกับ M0 |
| `npm install --package-lock-only --ignore-scripts --no-audit --no-fund --fetch-retries=0 --cache /private/tmp/eventhub-m0.5bmL8y/npm-cache` (backend) | 0; lockfile เปลี่ยนเพียงสอง package entries |
| `npm --userconfig=/dev/null --globalconfig=/private/tmp/eventhub-m1.lkEQuL/empty-npmrc --registry=https://registry.npmjs.org ci --ignore-scripts --no-audit --no-fund --fetch-retries=0 --cache /private/tmp/eventhub-m0.5bmL8y/npm-cache` (สำเนา backend) | 0; 351 packages; offline attempt ก่อนหน้าขาด tarballs ใหม่และ exit 1 |
| `npm ls cross-spawn effect` (สำเนา backend) | 0; cross-spawn 7.1.1, effect 3.22.1, Prisma 7.10.1 |
| `npm --userconfig=/dev/null --globalconfig=/private/tmp/eventhub-m1.lkEQuL/empty-npmrc --registry=https://registry.npmjs.org audit --omit=dev --json --fetch-retries=0 --cache /private/tmp/eventhub-m0.5bmL8y/npm-cache` | 0; backend production 0 advisories |
| คำสั่ง audit เดิมโดยตัด `--omit=dev` | 1; backend full พบ 3 moderate เฉพาะ lint tree (รายละเอียดด้านล่าง) |
| `env -u DATABASE_URL -u TEST_DATABASE_URL -u SHADOW_DATABASE_URL NODE_ENV=test DOTENV_CONFIG_PATH=/dev/null npm test -- tests/payments-confirmation.http.test.js tests/auth-http.test.js tests/organizer-events.http.test.js` | 0; 3 suites, 46 ผ่าน / 0 failed / 0 skipped (HTTP กับ service doubles) |
| `env -u DATABASE_URL -u TEST_DATABASE_URL -u SHADOW_DATABASE_URL NODE_ENV=test PAYMENT_WEBHOOK_SECRET= DOTENV_CONFIG_PATH=/dev/null npm test` (สำเนา backend) | 0; 25 suites, **298 ผ่าน / 0 failed / 0 skipped**, รวม 293 เดิมและ 5 containment cases |
| `npm run lint` (backend) | 0; 0 errors |
| `npm run lint` (frontend) | 0; 0 errors (M0 มี 13) |
| `VITE_API_URL=http://127.0.0.1:3000 npm run build -- --mode audit` (frontend) | 0; 94 modules; JS 567.00 kB / gzip 145.52 kB, chunk-size warning |
| `npx --no-install prisma validate --config prisma.test.config.ts`, `npx --no-install prisma generate --config prisma.test.config.ts`, `npx --no-install prisma migrate status --config prisma.test.config.ts` | 0 ทั้งสาม; schema valid, Prisma 7.10.1 generated, isolated DB มี 3 migrations เดิมครบ |
| `npx --no-install vitest run --config vitest.integration.config.js` | 0; **10 ผ่าน / 0 failed / 0 skipped** ใน 1 suite บน PostgreSQL จริง ใช้ fake mailer |
| `/bin/bash /private/tmp/eventhub-m1.lkEQuL/run-local.sh baseline` | 0 หลังแก้ test harness DNS; ยืนยัน defect เดิม: Chrome สองแท็บส่ง refresh พร้อมกันและได้ 200/401 |
| `/bin/bash /private/tmp/eventhub-m1.lkEQuL/run-local.sh browser` | 0; **13 checks ผ่าน / 0 failed / 0 skipped** บน Chrome และแอปจริงกับ isolated PG |
| `git diff --check -- . ':(exclude)docs/api-contract.md'`, `git -c core.whitespace=cr-at-eol diff --check` | 0; contract เก็บรูปแบบ CRLF เดิมและเพิ่มหนึ่งบรรทัด |

สคริปต์รันใน `/private/tmp/eventhub-m1.lkEQuL` ชั่วคราว: `run-local.sh regression` รวม PG integration และ browser; รอบรวมจบ exit 1 ที่ browser harness หลัง PG suite จบ exit 0; รอบ browser แยกที่ยืนยันผลใช้ `run-local.sh browser`. สคริปต์ยืนยัน `current_database()`, data directory และ IP loopback ก่อนเปิดบริการ; รัน `node src/server.js` และ `VITE_API_URL=http://127.0.0.1:55465 node node_modules/vite/bin/vite.js --mode audit --host 127.0.0.1 --port 55466 --strictPort`. Browser automation ใช้ `node /private/tmp/eventhub-m1.lkEQuL/browser.mjs browser` กับ Chrome DevTools Protocol. รอบ intermediate browser มี test-harness failures จาก DNS, การ inject history state, StrictMode ยกเลิก request ก่อนรับ HTTP 401 fixture และการส่ง DOM object ผ่าน CDP; แก้ harness ก่อนเก็บผลยืนยัน. Chrome ยังพบว่า logout จากหน้าที่มี guard ได้ 204 แล้วแต่ redirect ไป Login เพราะ auth state เปลี่ยนก่อน BrowserRouter transition; แก้ให้ navigation ไป Home และ clear session ใช้ transition เดียวกันแล้วทดสอบซ้ำจนผ่าน.

- **T05–09/T11/T12** — Backend regressions ทำงานตามเดิม รวม ACTIVE checks, allowlisted Origin, cookie flags, reuse revoke, fixed expiry, concurrent refresh, logout isolation และ password-reset revocation. PG suite ยืนยัน strict backend reuse ยังเพิกถอน session จริงเมื่อ token ตัวเดิมถูกส่งซ้ำ. Browser T09 ใช้สองแท็บสลับ cookie ภายใต้ lock และจงใจหน่วง refresh กับ logout.
- **T10/R22** — Direct URL ครบ 14 Organizer routes และ role matrix, authorized deep link/reload/navigation, legacy Vendor redirect, Visitor/Vendor/Organizer navbar และ guest-only footer, unsafe returnTo, guard network failure. Organizer UI ยังใช้ fixture; server ownership tests เป็นหลักฐานคนละชั้น.
- **T39/R15** — HTTP cases ส่ง valid JSON ใน production/test mode จำลอง ทั้งตั้ง/ไม่ตั้ง secret และส่งค่าเดียวกับที่ตั้งไว้. ยืนยัน 503, no-store และไม่มีการเรียก confirmation/auth service. Browser เปิด Vendor pending fixture เพื่อตรวจข้อความและตรวจว่าไม่มีคำขอสร้าง payment หรือ QR display.
- **T50** — Lint/build/tests ตามตารางและ baseline scope. OTP ผ่าน SMTP จริง, forgot/reset UI, browser อื่น, cross-origin deployed cookies และ E2E ธุรกิจ T51–T56 ยังไม่ตรวจ. Frontend `npm test` เป็น placeholder.
- **Dependency findings** — `cross-spawn` ผ่าน ESLint และ `prisma → @prisma/dev → foreground-child` มี Windows command/argument injection advisories; `effect` ผ่าน `prisma → @prisma/config` มี ReDoS ใน schema matching. ทั้งสองเวอร์ชันแก้ไขอยู่ใน clean lockfile และ production audit ที่เคยรายงาน 4 รายการเหลือ 0. [cross-spawn patch](https://github.com/moxystudio/node-cross-spawn/releases/tag/v7.1.1), [Effect patch](https://github.com/Effect-TS/effect/releases/tag/effect@3.22.1)
- **Tooling ที่ยังค้าง** — Full backend audit พบ 3 moderate ใน `eslint@10.14.0 → @eslint/config-array@0.23.5 → minimatch@10.2.6` และ direct ESLint minimatch dependency. รุ่นแก้ใหม่อยู่ใน minimatch 11.x นอกช่วง 10.x ที่ tooling ปัจจุบันรับ; npm เสนอ ESLint 10.16.0. ให้ทดสอบ compatibility ของ lint toolchain ก่อนเปลี่ยน และจำกัดการรัน lint ให้ใช้ config/patterns ที่เชื่อถือได้. สำหรับ runtime deploy ใช้ production-only install แยกจาก tooling. [GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/isaacs/minimatch/security/advisories/GHSA-c859-jr93-m5j4)

### Resume M2 เมื่อได้รับอนุมัติ

ยืนยัน C01 และ C02 ก่อนปรับ Favorites/visibility และ C08/C10 ส่วนที่กระทบการจอง. เริ่มจาก `public-events`, `favorites`, `ticket-orders`, `ticket-issuance` และ frontend clients เดิม โดยเพิ่มหลักฐาน real DB สำหรับ free booking, same-account/event capacity, cancel และ QR privacy ตาม T13–25/T47. ดู [policy ที่ยังรอยืนยัน](agent-decisions.md) และ [M0/M1 findings](agent-audit.md). Payment webhook จะคงอยู่ในโหมดปิดยืนยันจนกว่า M5 จะผ่าน. Forgot/reset UI และ Organizer data wiring ยังอยู่ใน backlog. Browser ที่ไม่มี Web Locks จะจัดคิวภายในแท็บ; cross-tab behavior นอก Chrome ยังไม่ได้ทดสอบ.

## M0 — Historical checkpoint

- อัปเดต 5 ธันวาคม 2026 (Asia/Bangkok). M0 audit เสร็จสำหรับ ref ที่ตรวจแล้ว และหยุดรอเจ้าของยืนยัน base / เลือก milestone.
- Branch `feat/agent-final-integration` สะอาดก่อนเริ่มจาก `c0c04b7e881638efe2d6a7580c94a549ca46be0e` ซึ่งเป็น SHA ที่ใช้ทดสอบ. Functional base และ current GitHub `main` คือ `8835884a5fbd0f9f8f0be8e21f0135825c4faab6`. Branch นำ main 1 commit เอกสารก่อน M0.
- Developer B ล่าสุดบน main คือ `8835884` และอยู่ใน baseline. `5624085` รวมงาน Vendor/Organizer ก่อนหน้า. Gemini ไม่มี ref/SHA ระบุตัวที่ตรวจได้; เจ้าของยังต้องยืนยันว่างานอยู่ใน commit นี้หรือส่ง ref ล่าสุด. มี local-only commits ใน branch auth/backup ตาม [Git inventory](agent-audit.md#git-และขอบเขตหลักฐาน).
- ไฟล์ส่งมอบมี `docs/agent-audit.md` และ `docs/agent-progress.md`. ตรวจ 45 mounted APIs, 40 frontend paths, 30 Prisma models และ 3 migrations. M0 ไม่มีการเพิ่ม/แก้ endpoint, schema, migration, tests, dependencies หรือ runtime mocks.
- หลักฐานตั้งแต่ M0 ให้ใช้ต่อจาก SHA ข้างต้นและ checkpoint commit `docs(audit): record EventHub M0 checkpoint` เมื่อบันทึกบน branch. ใช้ `git log -1 -- docs/agent-progress.md` อ่าน SHA ของ checkpoint โดยไม่เก็บ self-referential hash ในไฟล์.

## ผล baseline

macOS, Node `v26.9.0`, npm `11.19.1`, Vitest `5.1.0`, Vite `8.3.7`, Prisma `7.10.1`, PostgreSQL `18.6`. Run code ที่ตรวจจาก branch เดิม หรือสำเนา `git archive HEAD` ที่ไม่มีไฟล์ env ของ workspace. Fixture database เป็นคลัสเตอร์ชั่วคราวบน loopback และตรวจทั้ง host, data directory และ `current_database()` ก่อน migrations/tests; ปิด API/PG หลัง smoke. ไม่ใช้ shared Neon, seed scripts, production, SMTP จริง หรือ real money.

| Exact command หรือชุดคำสั่ง | ที่รัน | Exit | ผลจริง |
| --- | --- | ---: | --- |
| `git status --short --branch`, `git status --porcelain=v2`, `git branch -vv --all`, `git log --all --graph --decorate --oneline -45` | repo | 0 | Branch สะอาดก่อนเริ่ม; local-only refs ตาม audit |
| `git ls-remote --heads origin` | GitHub read-only | 128 → 0 | DNS ถูกจำกัดครั้งแรก; rerun ได้ 10 heads ตรง cached refs รวม `main`; refs ในเครื่องไม่ได้เปลี่ยน |
| `git rev-list --left-right --count origin/main...HEAD`, `git log --left-right --oneline HEAD...origin/main`, `git diff --stat 5624085..8835884` | repo | 0 | main…HEAD = 0/1 ก่อน M0; 29 ไฟล์ใน Nikita latest diff |
| `npm ci --offline --ignore-scripts --no-audit --no-fund --cache /private/tmp/eventhub-m0.5bmL8y/npm-cache` | แยกสำเนา backend/frontend | 0 ทั้งคู่ | จากสำเนา npm cache, 351 / 120 packages. ครั้งแรกใช้ cache ว่างและ exit 1 ENOTCACHED ทั้งคู่. ใช้ Prisma generate แยก; ไม่ได้รัน lifecycle install scripts |
| `npm run lint` | backend | 0 | ผ่าน |
| `env -u DATABASE_URL -u TEST_DATABASE_URL -u SHADOW_DATABASE_URL NODE_ENV=test PAYMENT_WEBHOOK_SECRET= DOTENV_CONFIG_PATH=/dev/null npm test` | backend, Vitest unit/service + DB doubles/loopback HTTP | 1 → 0 | Sandbox ปิด socket: 15 ไฟล์ผ่าน / 9 fail, 173 ผ่าน / 110 fail / 10 skipped. หลังอนุญาต loopback คำสั่งเดิมผ่าน 24 ไฟล์, **293 ผ่าน / 0 fail / 0 skipped** |
| `npm run lint` | frontend | 1 | **13 errors, 0 warnings** ใน 6 ไฟล์ (รายละเอียดด้านล่าง) |
| `VITE_API_URL=http://127.0.0.1:3000 npm run build -- --mode audit` | frontend | 0 | 95 modules; JS 574.37 kB / gzip 146.97 kB; warning chunk > 500 kB |
| `npx --no-install prisma validate --config prisma.test.config.ts` | สำเนา backend | 0 | schema valid |
| `npx --no-install prisma generate --config prisma.test.config.ts` | สำเนา backend | 0 | client generated ในสำเนา |
| `npx --no-install prisma migrate deploy --config prisma.test.config.ts` | PostgreSQL ชั่วคราว | 0 | apply 3/3 migrations |
| `npx --no-install prisma migrate status --config prisma.test.config.ts` | PostgreSQL ชั่วคราว | 0 | up to date |
| `npx --no-install prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.test.config.ts` | PostgreSQL ชั่วคราว | 0 | schema diff ว่าง |
| `npx --no-install vitest run --config vitest.integration.config.js` | PostgreSQL ชั่วคราว, mailer fake | 0 | **1 ไฟล์ / 10 ผ่าน / 0 fail / 0 skipped** |
| `node src/server.js` + Node `fetch` assertions (รายละเอียด workflow ด้านล่าง) | PostgreSQL ชั่วคราว | 0 | 4 API smoke assertions ผ่าน: health 200, DB connected 200, events empty list 200, vendor categories empty list 200 |
| `npm audit --omit=dev --json --fetch-retries=0 --registry=https://registry.npmjs.org --cache /private/tmp/eventhub-m0.5bmL8y/npm-cache` | สำเนาแยก backend/frontend | 1 / 0 | หลังอนุญาต registry และแยก npm config; backend 1 critical + 3 high, frontend 0 reported. รายละเอียดด้านล่าง |
| `node --input-type=module` (อ่าน `createApp().router.stack` โดย inject service doubles; เทียบกับ Markdown inventory) | repo, ไม่เปิด socket | 0 | 45 mounted = 45 documented, missing/extra = 0; เทียบ static React path list แล้วตรงครบ 40 |
| `git diff --check` | repo | 0 | ตรวจ baseline ก่อนเอกสาร; ตรวจ staged docs ซ้ำก่อน checkpoint |

Frontend lint errors: `frontend/index.js` 1 (unused SiteNavbar), `src/components/ogSidebarLayout.jsx` 1 (unused Link), `src/components/vendorEventPreview.jsx` 1 (unused scrollEvents), `src/pages/organizerPage/myEvent/organizerEventTicket.jsx` 8 (undefined handlers/product), `src/pages/organizerPage/organizerHistory.jsx` 1 (unused Link), `src/pages/vendorPage/vendorEvent.jsx` 1 (unused React). ไม่ได้รัน root/frontend `npm test` เพราะเป็น placeholder; ไม่ได้รัน browser E2E T51–T53, real SMTP, deployed/staging smoke T54/T56, shared Neon migration status หรือ payment/review/refund/payout concurrency. Smoke เป็น empty DB reads และยังไม่ครอบข้อมูลผู้ใช้.

### การรัน DB แบบแยกและ guards

ใช้ `git archive HEAD backend | tar -xf - -C "$m0_dir"` และคำสั่งเดียวกันสำหรับ frontend. เริ่มด้วย `initdb -D "$m0_dir/pgdata" --username=eventhub_m0 --auth=trust --no-locale -E UTF8`. เรียก `pg_ctl -D "$m0_dir/pgdata" -l "$m0_dir/postgres.log" -o "-p 55463 -h 127.0.0.1 -k $m0_dir/socket" -w start` แล้วตรวจ `current_setting('data_directory')` กับ `host(inet_server_addr())` โดย `psql -XAt` ก่อนสร้าง `eventhub_test` ด้วย `createdb -h "$m0_dir/socket" -p 55463 -U eventhub_m0 eventhub_test`. ตรวจ `SELECT current_database()` แล้วเขียนเฉพาะ `TEST_DATABASE_URL` แบบ local fixture ลงใน `.env.test` ของสำเนา. รัน Prisma/Vitest ตามตาราง. `prisma.test.config.ts` และ `integration/auth.integration.js` บังคับ protocol, pathname และปฏิเสธ query override `dbname/database`; integration เช็กชื่อจริงก่อนสร้าง/ลบเฉพาะ fixtures ของตัวเอง. Guard ของ repo ตรวจชื่อฐานข้อมูล แต่ไม่ได้จำกัด host จึงตรวจ identity เพิ่มใน M0.

รัน `node src/server.js` ในสำเนา โดยตั้ง `NODE_ENV=test`, port 55464, `DATABASE_URL` ชี้เฉพาะ loopback fixture, dummy local SMTP ที่ไม่มีการส่ง, JWT และ webhook secret แบบสุ่มชั่วคราว และ `DOTENV_CONFIG_PATH=/dev/null`. ใช้ `node --input-type=module` ส่ง GET เฉพาะ `/api/health`, `/api/health/db`, `/api/events`, `/api/vendor-categories` และ assert status/JSON; ยุติ API และ `pg_ctl -D "$m0_dir/pgdata" -m fast -w stop`. ชุดคำสั่งที่รันอยู่ที่ `/private/tmp/eventhub-m0.5bmL8y/run-db.sh` สำหรับอ้างอิงชั่วคราว. ครั้งแรก `initdb` ติด shared memory permission. อีกครั้งหยุดก่อน migrate เพราะคำสั่งเปรียบเทียบ loopback identity ต้อง normalize ชนิด inet. หลังแก้ใช้ `host(inet_server_addr())` คลัสเตอร์ผ่านแล้วจึงรันตามผลในตาราง.

### Test evidence และ dependencies

- 24 ordinary suites ครอบ `app`, `auth-*`, `authorization-http`, `require-role`, `idempotency.*` + middleware, `organizer-events.*`, `vendor-profiles.http`, `favorites.*`, `public-ticket-types`, `ticket-order.utils`, `ticket-orders.http/read/cancel`, และ `tickets.service`. HTTP tests เปิด Express จริงแต่ inject services/doubles; ordinary readiness ใช้ผลนี้เพียงบางส่วนของ T01–T24, T26/T28/T47/T50.
- Real PG suite 10 เทสต์ครอบ refresh rotation/reuse, logout isolation, reset revocation, JWT expiry, Vendor registration/rollback, concurrent refresh, Organizer owner list/empty, stable pagination และ own detail. ชี้หลักฐานบางส่วนของ T02/T05–T08/T11/T28/T55. ไม่มีเทสต์ใหม่ใน `8835884` สำหรับ Vendor booking/payments.
- Backend audit สี่ packages เป็น `cross-spawn@7.0.6` (critical ตาม npm aggregate), `effect@3.20.0`, `@prisma/config@7.10.1`, `prisma@7.10.1` (high). `npm explain cross-spawn` พบ paths ผ่าน ESLint และ `foreground-child` → `@prisma/dev` → Prisma CLI; `npm explain effect` พบ Prisma CLI → `@prisma/config` → Effect. `@prisma/client` มี optional peer ที่ดึง Prisma CLI เข้ามาใน graph ของ audit แม้ใช้ `--omit=dev`. Cross-spawn advisories กระทบ Windows workloads ขณะ baseline ใช้ macOS; ไม่พบ direct request handler ที่เรียก cross-spawn. ประเมิน patched `7.1.1` กับ tooling/lockfile ใน M1. [Advisory 1](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [Advisory 2](https://github.com/advisories/GHSA-m6qr-m48x-3xhh), [Advisory 3](https://github.com/advisories/GHSA-w3gc-668g-rf8f)
- Effect advisory ระบุ affected through `3.22.0` และ patch `3.22.1`. App ใช้ Zod สำหรับ HTTP validators โดยตรง; ความเสี่ยงที่เห็นอยู่ใน config/CLI tree และยังไม่ได้พิสูจน์ทั้ง runtime dependency graph ที่จะ deploy. ให้ตรวจ Prisma compatible patch/override ก่อนแตะ lockfile. ผล npm เสนอ major downgrade สำหรับ Prisma chain; ยังไม่ได้ apply. Frontend audit 0 ใน scope `--omit=dev`; dev-only advisory scan ทั้งโครงการยังไม่ได้รัน. [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
- Root package มี `qrcode.react` เพิ่มใน `8835884`; actual frontend package/lock มี dependency นี้อยู่แล้ว. แยก scripts/build ตาม frontend/backend; ไม่มี root workspace script สำหรับทั้งระบบ.

## งานคงค้างและ resume

| ID | สถานะที่ checkpoint | งานต่อที่เสนอ |
| --- | --- | --- |
| C17 | รอเจ้าของยืนยัน ref/SHA ของ Gemini หรือยืนยัน `8835884` เพียงพอ | เทียบ ancestor และ diff เฉพาะ ref ใหม่ จากนั้น invalidate เฉพาะหลักฐานที่ได้รับผล |
| C04/C05/C06/C15, R03/R22/R23 | Backend auth มี baseline real PG; frontend lint/Organizer direct routes/forgot-reset ยังเป็น gap | **เสนอ M1** ตรวจ `frontend/index.js`, `ProtectedRoute.jsx`, Organizer ticket page, AuthProvider/client ก่อนแก้; ใช้ T01–12 และ T50 เป็น acceptance เฉพาะส่วน |
| C09, R15/R16 | Current confirmation ไม่ผ่าน sandbox trust gate และ lock/late compensation ยังขาด | พิจารณา containment ที่อนุมัติใน M1 ด้วย T39; implementation ตาม M4–M6 และ test IDs ใน audit |
| C01/C02/C03/C08/C10/C11/C13/C18/C19 | ยังไม่มี owner decision หรือ applied rule changes | เลือกเฉพาะข้อที่กระทบ milestone ถัดไป. ดู conflict register และ M2–M8 backlog ใน audit |
| R24 | ยังไม่มี browser journeys/deployed validation | เก็บ T51–56 และ isolated fixture/runbook ใน M8; ไม่ใช้ผล local smoke แทน E2E |

ขั้นต่อไปหลังเจ้าของเลือก milestone: ตรวจ `git status -sb -uall`, `git log -1 --oneline`, `git ls-remote --heads origin` และ `git diff --name-status c0c04b7..HEAD`. คงผลที่ใช้ได้กับไฟล์ที่ไม่เปลี่ยน. เปิดเฉพาะ milestone ที่อนุมัติและรัน tests ที่เกี่ยวข้อง. M0 ใช้ branch แยกเดิม, ไม่มี push/merge/deploy หรืองานเปลี่ยนพฤติกรรม.


## Post-M5 Manual Verification — 6 December 2026

- Owner observations on the development machine. Events returned HTTP 500 and the Reservation Worker reported `discoveryFailures: 4`. Three migrations were missing from the original Neon database.
- Owner verified the SQL and applied `20261206021500_reservation_integrity`, `20261206030000_internal_payment_sandbox` and `20261206034500_sandbox_compensation_guard` to temporary Review Branch `eventhub-m5-review`. Six migrations were then present. Prisma validation and Client 7.10.1 generation passed. The owner backed up the backend configuration outside the repo and switched the development connection to the Review Branch. The original database received no migrations in that correction.
- Owner confirmed `GET /api/events?page=1&pageSize=6` returned 200 and `totalItems: 12`. Review Branch worker behavior, broader API coverage and manual Visitor/Vendor payment demonstrations remain unverified.
- The accepted M5 checkpoint remains `f23d8acc79331f2ae85d53741e379ed11683d217`. Its isolated automated results are recorded above. The owner observations are separate evidence.
- Payment Sandbox unavailability on Neon is expected. Activation requires explicit test/development configuration, the internal provider and a valid signing secret, plus verified loopback PostgreSQL, database name and data directory.
- M8 must decide the final demonstration and deployment environment. Preserve trusted event verification and isolation for simulated Visitor/Vendor payment, review, compensation, refunds, settlement/payout and check-in. Review temporary branch expiration, retention and cleanup, migration compatibility, permanent database selection and rollout, owner manual checks, deployment configuration, cross-browser qualification, SMTP and pg compatibility. `eventhub-m5-review` is temporary.

## M6 — Approval, Refund & Payout

- Started on clean `feat/agent-final-integration` at the exact accepted M5 checkpoint. Read-only remote listing returned ten unchanged heads after approved retry outside the DNS-restricted sandbox. No later local commit or separate remote Developer B/Gemini change was identified.
- Recorded F01–F08 and reconciled C13 for the authorized scope. Implementation and M6 acceptance checks are in progress.
- Baseline `NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all` passed on an isolated cluster after retrying the sandbox DNS failure with approved access. Results were 302 ordinary tests across 26 files, 87 PostgreSQL tests across 5 files, 14 Chrome M2 groups, backend lint, six fresh migrations, Prisma validation/generation/status and no schema diff. Frontend lint and audit build also passed. The existing pg 8.23.1 warning recurred through `PgTransaction.performIO → PgTransaction.queryRaw`.
- M6-SAME-PAYMENT-CAPTURES. The strengthened `m5-integration` suite passed 18/18. A single 12.34 THB Payment retained two distinct 1,234 satang captures. The first granted the single confirmed Ticket and had no refund. Only the excess capture received a completed full refund. Payment expected amount and active Ticket remained unchanged. Settlement accounting verification follows in M6.

### M6 implementation checkpoints

- Entitlement foundations and capture-level settlement evolved on disposable PostgreSQL. Both additive migrations applied and Prisma validate, generate, status and schema diff passed. The populated M5 upgrade retained IDs for a legitimate capture, compensated capture and its refund, and an older payout and Payment-level item. Catalog and invalid-write assertions passed.
- Isolated M6 PostgreSQL runs established exact 124.68 THB gross, 12.34 THB completed excess refund and 112.34 THB net across three allocations for a single ticket Payment with two captures plus a separate approved Vendor capture. Verified payout kept the original 112.34 THB snapshot while a later authorized 12.34 THB ticket refund created one open adjustment. Review and refund tests demonstrated transaction rollback, matching assignment and admission suspension. The first targeted run rejected a test assumption that two overlapping same-key calls must both return success. Existing shared idempotency permits the concurrent request to return `REQUEST_IN_PROGRESS`; a post-commit retry replays the saved result.
- M3, M4 and M5 Chrome regressions passed with 9, 8 and 8 groups. An intermediate M6 browser round passed 10 groups after correcting a Thai approval-label assertion and adding missing event fields to the browser fixture. An intermediate full run passed 102 PostgreSQL tests and exposed a runner fixture collision in Chrome M2 because immutable M6 events stayed in the same disposable cluster. The final runner places the public browser checks before backend integration.

### M8 operational backlog

- Review expiration, retention and cleanup of temporary `eventhub-m5-review`. The owner's remaining Neon Review Branch checks are Reservation Worker behavior and broader API verification.
- Plan original Neon database migration rollout and permanent database selection after explicit approval. Decide final demonstration and deployment environment, trusted event and sandbox isolation strategy, deployment configuration, and the owner's remaining manual Visitor/Vendor sandbox checks.
- Complete release-wide cross-browser and real SMTP checks and investigate the pg adapter warning before a driver-major upgrade.

### M6 final verification — 6 December 2026

Implementation checkpoint `7f76f03`, including backend checkpoint `ed0fb43`. Branch `feat/agent-final-integration`. Scope is the approved simulated financial workflow on isolated PostgreSQL. Tools used Node 26.9.0, npm 11.19.1, PostgreSQL 18.6, Chrome 158.0.8127.108, Prisma and adapter-pg 7.10.1, and pg 8.23.1.

| Command | Exit and executed result |
| --- | --- |
| `npm --prefix frontend ci --prefer-offline --no-audit --no-fund --fetch-retries=0` | 0. Installed from the existing lockfile. npm reported the optional macOS fsevents install-script warning. |
| `NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all` | 0. Chrome M2 14 groups, ordinary backend 305/305 in 27 files, backend lint success, real PostgreSQL 105/105 in six files. Fresh deploy of all eight migrations, Prisma validate/generate/status and no schema diff. |
| `NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh m6-integration` | 0. 18/18 real M6 PostgreSQL cases. This is the M6 subset of 105 rather than an additional unique test count. |
| `bash backend/integration/run-local-m2.sh m3-browser`, `m4-browser`, `m5-browser` | All 0. 9, 8 and 8 Chrome groups with separate loopback clusters. |
| `bash backend/integration/run-local-m2.sh m6-browser`, `m6-disabled-browser` | Both 0. 13 enabled Chrome groups and one disabled group. Actual React, Express, Prisma, loopback PostgreSQL and sandbox. |
| `bash backend/integration/run-local-m2.sh m6-upgrade`, `m5-upgrade` | Both 0. Populated M5 and legacy upgrade assertions passed. All eight migrations are current, zero Prisma drift. |
| `npm --prefix frontend run lint` | 0. |
| `VITE_API_URL=http://127.0.0.1:3000 npm --prefix frontend run build -- --mode audit` | 0. 104 modules, 504.82 kB JavaScript (138.57 kB gzip). Vite reported its 500 kB chunk-size warning. |
| `git -c core.whitespace=cr-at-eol diff --check` | 0. API Contract CRLF preserved. |

Final executed suites reported zero failed and zero skipped. Historical M5 owner observations at the top of this section remain separate. Three intermediate harness issues were corrected and retested. Same-key overlap follows the existing `REQUEST_IN_PROGRESS` behavior with a replay after commit. Chrome assertions were corrected for the Vendor approval label, the required fixture event fields, and the dedicated Organizer logout button. Moving M2 Chrome before backend integration avoided the catalog-count collision with retained M6 fixture ledger entries.

The pg warning is still reproducible. `DeprecationWarning: Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0.` The trace begins at `pg/lib/client.js:780:7 → PgTransaction.performIO → PgTransaction.queryRaw → Prisma generated runtime`. The financial lock-wait cases used independent PostgreSQL connections. The tested rollback and recovery cases preserved state integrity. Adapter compatibility with the future driver remains open.

### Sanitized persisted evidence

| Evidence | Persisted assertions |
| --- | --- |
| Review | APPROVE moved paid Application to CONFIRMED, Booth to RESERVED with the same Application, one reviewer and one review notification. REJECT moved the exact Booth to REFUND_HOLD with a distinct full entitlement refund. Approval/rejection do not both commit. |
| Refund | A 100.00 THB booth refund kept the booth through PENDING, PROCESSING and FAILED. Trusted COMPLETED and `effect_applied_at` were required for release. A stale assignment remained held by the newer Application. Provider intent count was one per refund. |
| Admission | A 12.34 THB ticket refund persisted suspension immediately, left the ACTIVE ticket while failed and redacted QR. Trusted repayment set Order and Ticket to REFUNDED, preserved the issued identity and denied C10 rebooking. |
| Cancellation | Event gate committed before the cascade. Paid Visitor and Vendor rows produced exact refund obligations, unpaid rows closed, unused free ticket was invalidated, used history was retained in reconciliation, and a trusted post-cancellation capture produced compensation without a new ticket. |
| Same-Payment capture accounting | Expected amount 12.34 stayed fixed with two distinct 1,234-satang captures. One fulfilled the ticket. Only the excess capture received the first 1,234-satang refund. With a 10,000-satang approved booth, settlement held three distinct capture allocations, 12,468 gross, 1,234 refunds, zero fee and 11,234 net. |
| Payout and adjustment | READY amounts were revalidated before one provider intent was claimed. Test evidence covered definitive failure and original-reference retry, provider-success persistence across local rollback, one trusted PAID confirmation and immutable capture allocations. A later 1,234-satang authorized refund created one open adjustment while the paid net stayed 11,234 satang. Zero net recorded NO_TRANSFER with zero provider intents. |
| Concurrency and rollback | PostgreSQL lock monitoring observed review crossing the event start, cancellation versus capture and review, claim versus refund and booth completion versus rebooking. Injected notification and effect failures rolled back local effects, retained provider evidence and recovered without a second financial operation. |

New endpoints are the two Vendor Application review mutations and four Organizer financial reads documented in the API Contract. Changed implementation is in `backend/src/finance/`, `backend/src/payments/`, `backend/src/vendorApplication/`, `backend/src/ticket-orders/`, `backend/src/tickets/`, back-office scripts and the existing frontend Organizer, Vendor and Visitor routes. Models total 39 and mounted method/path entries total 60, including GET /. React routes total 40. The six M5-and-earlier migrations were preserved. No application execution contacted or mutated either Neon database or changed the owner's environment. No real financial provider was contacted. The commands with database access all used the isolated runner and loopback identity guards.

M7 next work is approval of C12/C14 and the supporting workflows in the [M7 resume boundary](financial-settlement-architecture.md#m7-resume-boundary). The final demonstration and deployment decisions remain in the M8 backlog above. M6 acceptance applies to the documented Chrome and isolated PostgreSQL scope.

## M7 — Check-in & Supporting Features

Started clean on `feat/agent-final-integration` at accepted M6 documentation checkpoint `1e3668f` and implementation `7f76f03`. Both are ancestors. The ten remote branch heads matched the prior checkpoint after a read-only retry outside the DNS-restricted sandbox. No additional local or remote Developer B/Gemini commit was identified.

### Pre-M7 operational context

Owner-reported state was original Neon 3 migrations, temporary `eventhub-m5-review` 6, accepted M6 source 8. The Post-M5 Events 500 and `discoveryFailures: 4` observations and subsequent Events HTTP 200 with 12 results remain recorded above. The Review Branch worker, free/paid booking and booking recovery, Vendor booth booking, manual Visitor/Vendor Sandbox, and M6 lifecycle in the final demonstration environment remain owner-manual checks. The owner's configuration and both Neon databases are outside this work.

### M7.0 booking investigation

[OPS-TICKET-BOOKING-001 and exact evidence](booking-incident-ops-ticket-booking-001.md). Accepted M6 baseline `all` passed 305 ordinary tests, 105 real PostgreSQL tests, 14 M2 Chrome groups and backend lint. Targeted M4/M5 Chrome passed 8 and 8 groups, including Vendor price/deadline, same-key retry, reservation worker and payment recovery. Both accepted-source reproduction commands passed their assertions. The full schema created free and 250 THB paid orders; six migrations reproduced free creation rollback and a paid detail 500 following a committed Order. Historical causality remains unconfirmed.

Recovery correction passed 305 ordinary tests, 111 real PostgreSQL tests and backend lint in `bash backend/integration/run-local-m2.sh integration`. `m7-booking-browser` passed its dedicated Chrome group covering HTTP 500, request-in-progress, reload, persisted Order ID, detail failure, navigation and retry without duplicate Order or a moved deadline. M2's 14 groups also passed in the intermediate combined run. The combined harness hit the existing IP rate limit before the new journey, so the runner now uses its own disposable browser run for this case.

### M7.1–M7.6 backend and architecture

The backend checkpoint `fb3c0db` adds Event → Order → Payments → Ticket admission and attendee reads, existing M6 receipt-backed analytics, and own Notification list/mark-read. The first focused run passed 9 PostgreSQL cases. The follow-up hardened the attendee projection against contradictory payment evidence, exercised a real Payment QR rejection and an inactive Organizer, and forced refund and cancellation to hold the Event lock while admission waited on a separate connection. The expanded test file passed 11 PostgreSQL cases. The app stack reports 66 mounted entries, React defines 42 paths, and there are 39 Prisma models and eight unchanged migrations.

[Decisions](agent-decisions.md#มติที่เจ้าของอนุมัติสำหรับ-m7) · [Admission and lock graph](admission-check-in-architecture.md) · [Notifications, analytics and supporting workflows](notification-analytics-architecture.md)

### M7.3–M7.9 frontend integration checkpoint

The Organizer ticket workspace now has camera/manual check-in and the live attendee roster. Organizer analytics and dashboard links use authorized event data. The shared role navbars show the Notification Center. Login links to the forgot/reset flows. The final M7 Chrome run passed 11 groups with Sandbox enabled and the separate disabled run passed one group. A delayed notification PATCH while changing the filter now refreshes the currently selected list. The Chrome test verifies the persisted read and the visible list. Physical camera, target browsers and external SMTP remain release gates.

### M7 final checkpoint — 6 December 2026, Asia/Bangkok

M7 is Complete and verified within the approved isolated implementation scope. The deployed demonstration and final release await the mandatory M8 gates. The implementation checkpoint is `3170223ae2d53a585aa79ed0e90b2966b5dfce1d` on `feat/agent-final-integration`. Use `git log -1 -- docs/agent-progress.md` for this documentation checkpoint. Intermediate commits are `e673ca1` for the incident and recovery correction, `fb3c0db` for the backend, `5336dcd` for admission evidence and lock tests, `5cfdd54` for frontend and browser integration, and `3170223` for recovery across a delayed request and account switch. `git diff --name-status 1e3668f..HEAD` lists every changed file. [Full routes, decisions and R01–R24](agent-audit.md#m7--final-feature-inventory)

| Command | Exit and actual result |
| --- | --- |
| `bash backend/integration/run-local-m2.sh m7-baseline-booking` and `m7-m5-compat` | Both 0. Eight-migration free and 250 THB happy paths and six-migration incompatible path recorded separately. |
| `bash backend/integration/run-local-m2.sh m7-booking-browser` | 0. One group covering uncertain 500, request in progress, reload, pinned Order and original deadline across lost detail and an account change while a read was outstanding. |
| `NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all` | 0. 305/305 ordinary tests in 27 files, 122/122 actual PostgreSQL tests in seven files, 14 M2 Chrome groups, backend lint, schema validate/generate, eight migrations applied, migration status current, no Prisma drift. |
| `NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh m7-integration` | 0. 11 M7 supporting cases included in the full PostgreSQL total. |
| `bash backend/integration/run-local-m2.sh m3-browser`, `m4-browser`, `m5-browser` | Each 0, respectively nine, eight and eight Chrome groups. |
| `bash backend/integration/run-local-m2.sh m6-browser`, `m6-disabled-browser` | Both 0. 13 enabled groups and one disabled group. |
| `bash backend/integration/run-local-m2.sh m7-browser`, `m7-disabled-browser` | Both 0. 11 enabled groups and one disabled group. Enabled uses actual jsQR on simulated camera frames and actual reset-link generation through loopback TLS. |
| `bash backend/integration/run-local-m2.sh m6-upgrade` | 0. Populated 3→4→6→8-migration upgrade, old IDs and payout/capture/refund integrity assertions, guarded writes and zero drift. M7 adds no schema changes. |
| `npm --prefix frontend ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0` | 0. Installed 121 packages from the lockfile. |
| `npm --prefix frontend run lint` | 0. |
| `VITE_API_URL=http://127.0.0.1:3000 VITE_ORGANIZER_CONTACT_EMAIL=contact@example.invalid npm --prefix frontend run build -- --mode audit` | 0. 110 modules, main JS 537.38 kB/146.55 kB gzip, lazy jsQR 129.97 kB/47.49 kB gzip. Vite retained its 500 kB warning. |
| `npm audit --omit=dev --ignore-scripts --json --fetch-retries=0 --registry=https://registry.npmjs.org` | 0 for each lockfile copy after approved registry access. Zero reported production advisories for backend and frontend at the time of this check. |
| `git -c core.whitespace=cr-at-eol diff --check`, and staged equivalent | 0. Existing API Contract line endings retained. |

Final executed automated suites reported zero failed and zero skipped. Intermediate SMTP extraction was corrected to decode actual MIME, and browser setup waits for the page before using its form. The M2 proxy puts all requests under one loopback IP. A separate API process and Chrome profile for the original session case preserved all assertions and the app's rate limit. A parallel retest hit an M6 fixture/UI timeout and one M4 shell read collided with edits to the runner. Both reruns completed. The expanded booking browser fixture initially used the wrong synthetic account key and passed after correction. The notification filter race was corrected and reproduced with a delayed PATCH experiment before final acceptance.

### Persisted and browser evidence

| Workflow | Verified evidence |
| --- | --- |
| Booking recovery | Exact retained receipts for PENDING_PAYMENT, EXPIRED, CANCELLED, CONFIRMED and REFUNDED. History fallback with missing receipt. One Order and original amount/deadline across repeated recovery. No second Ticket or payment attempt. Separate real rollback and original free lost-response coverage retained. The 250.00 THB disabled checkout shows unavailable only at payment. |
| Admission | Two simultaneous scans returned one 200 and one 409 with a single persisted first check-in time. Real PostgreSQL connections observed the Event lock. The exact end cutoff rejected a queued scan after acquisition. Injected write failure rolled back the check-in. Refund suspension and cancellation won in controlled lock-wait cases, while earlier check-ins preserved USED history. |
| Attendees | Free USED, paid untouched, suspended/refunded/invalidated and unauthorized cases. Server counts and stable paging used the entire owned Event. Pending unpaid Orders did not create roster entries. Response and UI excluded QR and private contact fields. |
| Notifications | First-read timestamp was equal across concurrent PATCHes. Another account got NOTIFICATION_NOT_FOUND. Unread count stayed account-wide through filters. Real expiry produced one notification, with rollback/dedup exercised. Existing trusted finance and review producers ran through the full regression. |
| Analytics and finance | Synthetic capture totals 45.79 THB receipts, 33.45 THB completed refunds and 12.34 THB net after excess capture compensation and a legitimate refund. One paid 12.34 THB payout and a later 12.34 THB refund obligation blocked settlement without restating paid history. A separate zero-net batch reported NO_TRANSFER and zero paid payouts. Booth effective-expiry, matching confirmed occupancy and zero denominators verified. |
| Recovery mail and Camera | Chrome opened an actual captured reset link, removed the fragment, rejected weak, used and expired inputs, rejected old credentials, accepted new credentials and required the old session to sign in again. Token hash/single use and unchanged ACTIVE status were checked. Chrome decoded a real EventHub ticket QR from synthetic canvas media, checked in once, stopped tracks on explicit stop and navigation, and used manual fallback on denial and missing camera. |

Tools used Node 26.9.0, npm 11.19.1, Chrome 158.0.8127.108, PostgreSQL 18.6, Prisma and adapter-pg 7.10.1, and pg 8.23.1. The pg deprecation remains reproducible at `pg/lib/client.js:780:7 → PgTransaction.performIO → PgTransaction.queryRaw → Prisma generated runtime`. Compatibility with the next driver major release remains unverified. The M6 main bundle baseline was 504.82 kB/138.57 kB gzip.

### Manual status, environment and M8 resume

Owner-reported Post-M5 checks include applied temporary Review Branch migrations, Prisma validation/generation and Events HTTP 200 with 12 results after the earlier error. The 16:44 paid booking failure is an owner observation. The Review Branch worker, free and paid Visitor booking, recovery, Vendor booth booking, manual Visitor/Vendor Sandbox and full M6 lifecycle on the final target remain owner acceptance backlog. The historical source, API exception and persisted Order remain unknown. Chrome runs were agent-performed automated isolated checks. Physical camera, deployed HTTPS/cookies, Safari, Firefox, real-device access and external OTP/SMTP remain target checks.

All financial and database tests used disposable loopback PostgreSQL with identity and data-directory guards. Both Neon databases, the owner’s environment and configuration backup remained untouched. There was no real SMTP delivery or provider contact, and GitHub use was read-only. The HMAC path and Sandbox fail-closed boundaries were retained.

After separate owner authorization, M8 resumes from this checkpoint with feature freeze. Use the booking recovery service and idempotency implementation, `backend/src/tickets/check-ins.service.js`, `attendees.service.js`, `backend/src/events/organizer-analytics.service.js`, `backend/src/notifications/`, the existing auth/reset routes and the M4–M6 reservation and finance services. Resolve source/database preflight, the booking incident and recovery, permanent database/Review Branch, the secure hosted Sandbox architecture, deployed user/operator journeys and explicit owner release approval. [Mandatory RB01–RB14 register](release-readiness.md)

## M8 — Final QA and release integration

### M8.0 and M8.1 baseline and read-only diagnosis

Started clean on `feat/agent-final-integration` at `6976d7188b63f7c3e417b18186a2d3b3601ad252` with implementation ancestor `3170223ae2d53a585aa79ed0e90b2966b5dfce1d`. Remote DNS was blocked in the sandbox. The approved read-only retry returned all ten unchanged heads. No new upstream Developer B/Gemini ref was identified. M7 is the feature-freeze baseline.

Actual Neon evidence came from configured runtime, original environment backup, and separate shadow connection. PostgreSQL 18.7, authenticated TLS 1.3 to the proxy and read-only SQL were verified on all three. Original has 3 finished repo migrations and runtime 6, with matching checksums and no failed/unexpected migrations. Shadow has no app history. Startup options were incompatible with the pooled shadow endpoint and the retry inside an explicit read-only transaction succeeded. Read-only Prisma schema diff reported actual drift on original (54 proposed DDL statements) and review runtime (27 proposed DDL statements). No DDL was executed. Compared sanitized aggregate data, including 5 versus 8 Orders and 4 versus 5 Applications. Source of truth and retention require owner decisions. Actual names, project/branch/expiry and restore window require Neon Console metadata. There were no persistent mutations or environment edits.

The local installed Prisma Client reported 7.10.1 but had older generated artifacts without M6 columns and models. Regenerated the ignored artifacts with the release schema. The owner-configured password reset path is stale and needs the current UI route. The owner environment file and its backup are unchanged. [Sanitized output and E01–E08](deployment-architecture.md)

The owner accepted the E01–E08 principles and explicitly left target identification and authorization of operations pending. No target selection or permission to implement or enable the new hosted boundary, migrate, create resources, send external emails, push or deploy was inferred.

### M8 readiness and backup implementation

M8 validates runtime origin, reset path and production TLS/identity. Startup compares generated Client and release schema, migration sequence and checksums, and required catalog columns, indexes, foreign keys/checks and triggers. `GET /api/health/ready` reports readiness and separately reports worker state. Incompatible startup leaves liveness and DB health available, returns a private 503 for business traffic, and blocks both workers. The original production Sandbox restrictions are preserved.

`m8-readiness` passed seven process scenarios for exact compatible schema and workers, unfinished history, missing object with intact history, mismatched deployment pin, DB unreachable, corrected restart with production Sandbox disabled, and production session checks through an HTTPS reverse proxy on loopback. The proxy verified secure cookie flags, rejected an unapproved origin, rotated the refresh cookie and revoked it on logout. `m8-readiness-old` passed against an actual six-migration DB. Both live Neon probes used read-only direct URLs and no workers, with health 200 and DB health 200, readiness 503 and Events 503 `SERVICE_NOT_READY`. No live booking mutation was attempted.

`m8-backup` exercised a populated 3→4→6→8 upgrade and restored a private archive into a separate database inside the same disposable cluster. Schema/data/sequences matched and M6 catalog and negative-write assertions passed. The first strict text comparison distinguished two equivalent array-cast forms deparsed by PostgreSQL 18 after restore. The verification normalizes those identical cast expressions in the two named checks and compares the full unmodified data and the rest of the schema. Persistent backup destinations and rehearsal remain pending E01–E03.

### M8 local checkpoint and remaining approvals

Local implementation `7a4c6f9914657262cd9fb527f5360025fc98dce3`. Use `git log -1 -- docs/release-report.md` for the documentation checkpoint. No RC SHA or deployed SHA/URL has been designated. Final M8 status is Incomplete at the owner approval gate. Both Neon environments and the separate shadow were inspected through read-only connections. Neither Neon nor the owner environment was modified.

| Command | Outcome |
| --- | --- |
| `NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all` | 0. Ordinary 309/309 (28 files), real PostgreSQL 122/122 (7 files), M2 Chrome 13+1, backend lint, fresh 8/8, generation/status and no drift. |
| Runner modes `m3-browser`, `m4-browser`, `m5-browser`, `m6-browser`, `m6-disabled-browser` | All 0. Groups 9, 8, 8, 13 and 1. |
| Runner modes `m7-browser`, `m7-disabled-browser`, `m7-booking-browser`, `m7-integration` | All 0 in final passes. Chrome groups 11, 1, 1. Focused PG 11 cases included in the full 122. An intermediate parallel M7 run timed out waiting for the paid UI update. Payment recovery had processed one event and the independent full retest passed. |
| Runner modes `m8-readiness`, `m8-readiness-old`, `m8-backup` | All 0. Seven plus one startup/production checks, populated 3→4→6→8, custom archive and verified restore. |
| `npm --prefix frontend ci --prefer-offline --ignore-scripts --no-audit --no-fund --fetch-retries=0`, `npm --prefix frontend run lint`, production `npm --prefix frontend run build` | 0. Installed 121 packages. 110 modules built, 537.46 kB/146.53 kB gzip main and 129.97 kB/47.49 kB gzip lazy decoder. Public synthetic build inputs `VITE_API_URL=https://demo.example.invalid` and `VITE_ORGANIZER_CONTACT_EMAIL=contact@example.invalid`. |
| `npm audit --omit=dev --ignore-scripts --json --fetch-retries=0 --registry=https://registry.npmjs.org` | Both 0. Production dependency scan reported zero advisories in isolated copies of the two lockfiles. |
| `git -c core.whitespace=cr-at-eol diff --check` | 0. |

Chrome total 66 groups. Final automated runs had zero failed/skipped. The generated Prisma Client and adapter were 7.10.1, pg 8.23.1. The pg warning path is `pg/lib/client.js:780:7 → PgTransaction.performIO → PgTransaction.queryRaw`. The build warning threshold is 500 kB. Browser/device and SMTP verification outside loopback remain open. Read-only review evidence also includes 4 legacy Applications with missing snapshot and 4 Events without category mapping in each active DB. No contrary financial or reservation writes were made to address them.

Next checkpoint needs E01/E02 target/source-of-truth confirmation, E03 Console expiry and retention evidence, E04–E06 exact hosted demo authority, and E07/E08 domain, credentials/recipients, deployment and test approval. Target runs must remain separate from owner acceptance. [Release report](release-report.md) · [Owner acceptance checklist](owner-manual-acceptance.md)

### M8 zero-cost resume

Resumed from implementation `7a4c6f9` and documentation `f2aa413` on the approved branch with a clean working tree. The owner selected one Render Free Web Service with same-origin React/Express, a new synthetic Neon Free project and Brevo Free. The owner confirmed the existing Free project name, ID and Review TTL. See [verified plan limits and exact proposed targets](deployment-architecture.md).

Read-only backup completed before Review expiry for both Original and Review. The archives are private on the FileVault-protected Mac outside Git. Verified SHA-256, archive inventory and portable restore of the application schemas on an isolated Unix socket. Full restore on stock PostgreSQL hit Neon-managed `pg_session_jwt` and `pg_attver`; the successful application rehearsal omitted managed schemas/ACLs and removed only `pg_attver` statements from derived input. Source archives are unchanged. Aggregate comparison revealed 3 Review-only Orders, 3 associated items, 1 Review-only Application and changes on several shared rows. [Backup and recovery runbook](database-backup-recovery-runbook.md)

Local implementation checkpoint `ee21a328e8c074bfe0c584cd7b10a212d0758672`. `render.yaml` defines one Singapore Free web service with automatic deployment off, explicit npm/Prisma build, and manual DB migrations outside Render. Express serves React build/deep links and leaves API/static errors intact. The deployed mode checks exact origin, binds to the given port on all interfaces for Render, and caches the readiness DB probe briefly outside the business API budget. Production TLS, origin and cookie rules are preserved. Hosted financial profile remains off and unimplemented pending E06 approval. [Render deployment runbook](deployment-runbook.md) · [Hosted trust boundary](hosted-sandbox-security.md)

| Check | Result |
| --- | --- |
| Render build commands and Prisma generation on Node 26.9.0 | Passed. Vite 111 modules; main chunk 536.42 kB / gzip 146.16 kB; 500 kB warning remains. |
| Backend and frontend lint | Passed. |
| Targeted app, SPA, runtime, auth and payment HTTP tests | 29/29 in five files, passing. |
| Isolated production Render smoke `m8-render` | Passed real build with HTTPS loopback proxy and PostgreSQL 8/8. Chrome deep links, relative Events and session refresh calls, Secure/HttpOnly/SameSite cookie checks, origin rejection, rotation and logout. |
| Legacy-schema startup smoke `m8-readiness-old` | Passed against actual six-migration isolated DB; liveness responds and business API/workers stay blocked. |
| Blueprint structural check | One Free service, Singapore, auto-deploy off, no service-created DB or migration script. Provider-account validation still pending. |

No full regression re-run was required for this deployment slice. Existing financial engine, business data policies, migrations and owner env were not modified. Git push, cloud creation, real migrations and email have not occurred. M8 remains Incomplete awaiting target execution and E06 approval. [Release report](release-report.md) · [RB01–RB14](release-readiness.md)

### M8 E06 Hosted Sandbox local checkpoint

Resumed the clean `feat/agent-final-integration` branch from hosting `ee21a32` and backup documentation `916f81d`. The owner approved development and isolated test execution of the Render/Neon demo profile. Implementation checkpoint `14c95c21128eea467ec7334d619759bffccefdb7`. M8 remains open for named-target rollout and RB01–RB14 acceptance.

- Implemented `backend/src/hosted-demo/`, operator and owner scripts and the separate `hosted_demo` control SQL. The runtime pins Render service ID, origin and direct Neon's verified TLS host, database role and protected manifest. The operator role can submit and view only its own sanitized results. The original project and known old endpoint tags are denied. The hosted finance worker commits signed provider facts with the command, then recovers finance through payment-event and domain services. Canonical locks, existing capture-level allocation and ordinary production and Local Sandbox behavior remain enforced.
- The old application migration chain remains at eight. The additive control SQL is installed only on the synthetic demo. Owner commands prepare four sample logins, two synthetic events, booth and ticket inventory and market admission/settlement stages. Runtime and DB switches start closed, with independent SMTP disable, transport-verification and approved-recipient modes.
- Updated Express routing and workers, `render.yaml`, the synthetic fixture runner and the rollout/security/release documents. No new HTTP endpoints. Hosted `POST /api/payments/webhook` returns 503. Existing authenticated payment creation and own-status reads remain the browser entry points. The operator uses only the inbox.

| Verification command | Actual result |
| --- | --- |
| `npm --prefix backend test` | 317/317 in 30 files. Includes explicit Render/direct Neon target validation, HMAC expiry/tampering, and SMTP authorization mode tests. |
| `bash backend/integration/run-local-m2.sh m8-hosted` | 6/6, PostgreSQL 18.6 with all eight migrations and zero Prisma drift. Real roles/grants and RLS, independent synthetic provisioning, OTP-free sample login, transaction rollback/retry, worker restart and kill switch, duplicate capture, refund, vendor rejection, payout allocation, event cancellation and Organizer QR check-in. |
| `bash backend/integration/run-local-m2.sh m5-integration` | 18/18 in an independent local cluster. |
| `bash backend/integration/run-local-m2.sh m6-integration` | 18/18 in an independent local cluster. |
| `bash backend/integration/run-local-m2.sh m8-render` | Production Vite build and loopback HTTPS browser smoke passed with generated Client and disposable PostgreSQL. Deep links, same-origin Events/session, cookie rotation and logout passed. |
| `npm --prefix backend run lint`, `npm --prefix frontend run lint`, `git diff --check` | Passed. Mac entry points also refused a blank configuration before connecting. |

The first cancellation test observed `PENDING` after the cancellation pass. The final test covers the subsequent refund-submission pass and verifies completion. The pg/Prisma adapter deprecation and Vite's >500 kB warning remain. Target-specific TLS, Render cold start and Neon quota, approved Brevo handshake/delivery, physical-device QR and final owner acceptance remain open. The two prior verified archives remain protected outside Git. Review expiry in Console was last reported as 2026-12-07 13:08:08. The owner can remove the expiry under the existing Free quota. [Expiration procedure](deployment-architecture.md#existing-neon-and-review-expiry)

The next checkpoint requires exact approved cloud resource IDs, direct demo endpoint, operator and sender/recipients, a pinned RC, and separate target execution permissions. This checkpoint used only local files and disposable databases. [Owner setup and operator runbook](hosted-sandbox-operator-runbook.md) · [RB01–RB14](release-readiness.md)

### M8 Latest Operational Update and E06 continuation — 7 December 2026 (Asia/Bangkok)

MAIN authorized continuing E06 acceptance and release preparation from implementation `14c95c21128eea467ec7334d619759bffccefdb7`, documentation `44e6d7b`, branch `feat/agent-final-integration`. The 0 THB Render Free, dedicated Neon Free and Brevo Free decisions remain in force. Approval for persistent operations is specific to the actual target. [Deployment decisions](deployment-architecture.md)

| Latest owner-reported check | Result |
| --- | --- |
| Runtime configuration and process | Owner corrected `PASSWORD_RESET_URL` and `FRONTEND_URL`. Backend started at `localhost:3000`. |
| Release preflight | `MIGRATION_HISTORY_INCOMPATIBLE`. Pending `20261206043000_entitlement_refunds` and `20261206050000_capture_settlement`. |
| Migration history summary | `changed: []`, `unfinished: 0`, `unexpected: 0`, `orderMatches: true`. |
| Business API behavior | Readiness Guard returned `SERVICE_NOT_READY`. This matches the previously verified six-of-eight migration incompatibility. |
| Owner changes during the check | Runtime origin and reset settings only. No migration, `DATABASE_URL` switch, source change or guard override was reported. |

**Release candidate preparation.** Pushed the pinned checkpoint `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9` to the private GitHub repository on `origin/feat/agent-final-integration`. Verified the exact remote SHA and the existing `main` ref `8835884a5fbd0f9f8f0be8e21f0135825c4faab6` with `git ls-remote --heads origin refs/heads/feat/agent-final-integration refs/heads/main`. The diff from E06 implementation to the RC is documentation only. Release inputs retain the same eight migrations. Available execution tools include Node 26.9.0, npm 11.19.1 and psql 18.6. Prior E06 automated and isolated verification above is the baseline for this identical implementation.

**Next target step.** The session has GitHub write access. Authenticated Neon, Render and Brevo access was unavailable during this checkpoint. Owner account connection for the Neon Free organization is the first dependency. Once the exact organization is selected and its Free capacity verified, identify the separate `eventhub-zero-demo` project, branch and direct endpoint for `eventhub_demo` and obtain any outstanding target-specific approval before mutation. The agent owns database identity verification, role setup, eight-migration rollout, control schema, synthetic data, runtime configuration and hosted verification after access and approval. No cloud provisioning, application data writes, migration, hosted activation, external email or deployment occurred in this update. [Incident evidence](booking-incident-ops-ticket-booking-001.md) · [RB01–RB14](release-readiness.md)

### M8 Neon inventory and provisioning proposal — 7 December 2026 (Asia/Bangkok)

The authenticated `neon-readonly` MCP server returned organization and project metadata through the local Codex host. The projects-only profile exposes 15 tools, with project mutations and SQL absent. `list_organizations` reported both organizations on Free. `count_projects` and `list_projects` showed zero active projects in `org-aged-snow-86135863`, and three in `org-floral-mountain-83409505`, including the existing EventHub project `mute-rain-75303628`. `eventhub-zero-demo` is absent in both.

Free currently allows 100 projects, 100 CU-hours/month, 5 GB transfer/month and 1 GB Postgres storage per project, subject to the 20 GB total storage cap. Project count was verified. The consumption API returned HTTP 403 because it requires Launch or higher, so actual account-level metered consumption remains unverified. [Neon Free limits](https://neon.com/docs/introduction/plans#free-plan) · [Usage API availability](https://neon.com/platforms#tracking-usage-at-scale)

**Proposed first cloud operation, awaiting approval.** Create one new project `eventhub-zero-demo` in Free organization `org-aged-snow-86135863`, region `aws-ap-southeast-1`, PostgreSQL 18. Explicitly name the root branch `production`, initial database `eventhub_demo` and initial database owner `eventhub_demo_owner`. Request one primary compute at 0.25 CU with the Free plan's five-minute idle auto-suspend. The pinned RC remains `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9`. [Project create fields](https://neon.com/docs/reference/api/projects/create-project) · [Hosting and target scope](deployment-architecture.md#candidate-targets-for-execution-approval)

Only MCP metadata reads were executed. Cloud creation requires the owner's approval and a write-capable connection. After approved creation, record and independently verify the new project ID, branch ID, direct endpoint, ownership and Free configuration. The named-target migration, restricted application roles, control schema, fixtures, Render deploy and activation remain pending their applicable approvals. Original, Review and Shadow are excluded from the rollout.

### M8 Neon Demo creation authorization and RC1

MAIN accepted local documentation checkpoint `3f5bc88`, confirmed RC1 `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9`, and authorized the first Neon operation exactly as proposed above. Immediately after authorization, authenticated metadata reads reconfirmed Free in `org-aged-snow-86135863`, zero active projects and no matching project name. The local `neon-demo-provision` MCP entry allows `create_project` and selected metadata tools. OAuth consent from the owner remains pending. The existing `neon-readonly` configuration is retained.

Neon search found `eventhub-m5-review` (`br-raspy-wildflower-ao0tjoza`) in `mute-rain-75303628`. The branch lookup available in the current connection did not report expiration. The last Console-reported expiry is 7 December 2026 at 13:08:08 ICT. Local verification matched both protected archives to their recorded SHA-256 digests. The archive directory is 0700 and files are 0600. [Backup evidence](database-backup-recovery-runbook.md)

Validated the approved create-project arguments against Neon's published tool schema. Reviewed the pinned RC inventory for all eight migrations, one Render Free service in Singapore with automatic deployment off, and the Brevo SMTP configuration with the disabled mail mode and the Hosted Sandbox kill switch on. That inventory and the prior E06 test results remain the baseline for target verification. Cloud writes in this checkpoint are zero. Project approval covers creation of the new project and its initial resources. After creation, identify the exact target and prepare a separate execution approval for its eight migrations, restricted roles, control schema and synthetic fixtures. [Rollout procedure](database-rollout-plan.md) · [Hosted Sandbox operations](hosted-sandbox-operator-runbook.md)

RC1 is the functional deployment. MAIN requires M8.9A Final Design Specification, M8.9B UI/UX Implementation, M8.9C Visual and Functional Regression, then M8.9D RC2 Redeployment. All RB01–RB19 remain in force. RB14 awaits owner design acceptance in addition to functional acceptance. Redesign is pending the owner's specification. [Release gates and sequence](release-readiness.md)

### M8 Neon Demo provisioned and verified

The Codex host initially reported `not_logged_in` and the MCP handshake returned `Auth required` for `neon-demo-provision`. OAuth through `codex mcp login neon-demo-provision` completed. The local host then reported OAuth and advertised the `create_project` tool. The authenticated project connection reverified organization `org-aged-snow-86135863` on Free and zero existing projects before the authorized create call succeeded.

Provider metadata independently verified one new project `soft-glade-06808763` in AWS Singapore, PostgreSQL 18, one default root branch `br-withered-sky-bi6pxma7` with no parent, and database `eventhub_demo` (ID `155379`) owned by `eventhub_demo_owner`. The read-only Demo catalog contains `public` with no application objects. The single direct endpoint `ep-divine-salad-biw2k2n0` uses min/max 0.25 CU and the Free plan's default five-minute idle suspend. The direct hostname passed TLS 1.3 certificate and hostname verification. [Exact Demo execution approval](database-rollout-plan.md#exact-demo-execution-approval) · [Neon Free plan](https://neon.com/docs/introduction/plans)

Neon branch metadata verified Review was `ready` with expiry `2026-12-07T06:08:08Z` (13:08:08 ICT), matching the Console schedule. The two verified backup archives remain retained locally. The create operation targeted only the new project. Original, Review and Shadow received no writes. No migrations, restricted roles, control schema, synthetic fixtures, Render resources, Brevo sends or Hosted Sandbox activation were executed in this checkpoint. RC1 remains pinned. Await exact Demo rollout approval and the Render IDs required for the E06 manifest.

### M8 Exact Demo rollout preflight and restricted roles

MAIN approved the database rollout on the exact Free Demo target and pinned RC1. The provider and SQL identity checks confirmed `eventhub_demo`, Neon database ID `155379`, PostgreSQL catalog OID `16397`, and matching database owner, current role and session role `eventhub_demo_owner`. The verified direct TLS connection reported PostgreSQL 18 and an empty `public` schema. Both migration history and the Hosted Sandbox control schema were absent. The recorded hostname, database and port match the approved fingerprint. [Approved identity](database-rollout-plan.md#exact-demo-execution-approval)

| Evidence | Actual result |
| --- | --- |
| RC1 ref and migration checksums | Remote branch tip is `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9`. Eight local migration files matched the RC1 blobs byte-for-byte and their SHA-256 digests were computed. |
| Prisma release preparation | `prisma validate` and `prisma generate` with `prisma.release.config.ts` succeeded in an isolated RC1 archive. Generated Client is 7.10.1. |
| Actual migration state | `prisma migrate status` exited 1 as expected on an empty target and listed all eight migrations as unapplied. The RC1 generated Client executed the read-only `checkReleaseSchema` probe and returned `MIGRATION_HISTORY_MISSING`. Post-migration drift and catalog verification await rollout. |
| Restricted role creation | A guarded SQL transaction created `eventhub_demo_runtime` and `eventhub_operator_demo` on the dedicated Demo. Both logins passed on verified TLS, with direct login, no inheritance or role memberships, and no superuser, role creation, database creation, replication or RLS bypass privilege. Control-schema grants remain pending. |
| Role setup correction | Neon rejected the SCRAM verifier generated by `psql \password` with provider HTTP 400, leaving zero roles after rollback. The protected SQL-input retry succeeded with both roles and no plaintext terminal output. The runbook now records the verified provider-compatible method. |
| Private preparation | Owner, runtime and operator DB credentials, distinct fixture passwords and signing secrets are in owner-only local files. The E06 manifest awaits the actual Render Service ID and HTTPS origin. |
| Review preservation | The read-only Neon branch record reported `ready`, expiry `2026-12-07T06:08:08Z` (13:08:08 ICT). Both original backups match the previously recorded SHA-256. |

The pinned `hosted-demo-owner.js` validates the full manifest before connecting for `migrate`, `install-inbox` and `provision`. All eight migrations, the control schema and synthetic fixtures are pending the actual Render identity. The prepared Render creation package specifies one Free Singapore Node service, auto-deploy off, pinned RC1, and the initial deployment scope to approve. The official Render MCP endpoint was registered on the local Codex host. Workspace OAuth and exact creation approval remain pending. There were no writes to Original, Review or Shadow, no Render resources created, and no Sandbox or external mail activation. [RC1 Render creation package](deployment-runbook.md#rc1-service-creation-approval)

### M8 Render OAuth verified and RC1 target proposed

The first OAuth attempt timed out before the local host stored credentials. A fresh login completed and the local Codex host confirmed `oAuth` with a live Render MCP tool catalog. `list_workspaces` returned `My Workspace`, ID `tea-dcas277lk1mc73bcdr6g`, as the only accessible workspace. `list_services` on that workspace returned zero services. The workspace record reports type `team` and omits the subscription, billing method and quota usage. Render's documented monthly Hobby/Free allowances are 750 Free instance hours, 500 build minutes and 5 GB transfer. The workspace's actual headroom awaits Billing verification. [Render Free limits](https://render.com/docs/free) · [Build pipeline](https://render.com/docs/build-pipeline) · [Bandwidth](https://render.com/docs/outbound-bandwidth)

GitHub verified the private repository and exact origin branch at RC1 `44e6d7b986ca5b9f6ae7e54d50bb084274df76d9`. The GitHub CLI account has repository write access. The local GitHub credential cannot enumerate Render GitHub App installations, and the Render MCP catalog has no Git Provider repository-list tool. Render's ability to clone the private repository therefore awaits repository-picker or App-grant verification. [Git provider access](https://render.com/docs/git-provider#fixing-github-app-permissions)

The exact proposed service in that workspace is one `eventhub-zero-demo` Free Node Web Service in Singapore using the pinned branch and current `render.yaml` commands, same-origin HTTPS, automatic deploys off and readiness path `/api/health/ready`. The live MCP tool inputs lack the health-check path for service creation and the commit ID for deployment. The API and Dashboard support the required controls. The creation and initial build await exact approval. This checkpoint executed reads only, with the approved Demo rollout still waiting for the genuine Render identity. [RC1 creation package](deployment-runbook.md#rc1-service-creation-approval)
