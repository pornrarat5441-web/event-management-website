# EventHub Agent Progress — M0 checkpoint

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
