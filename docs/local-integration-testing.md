# Local PostgreSQL และ Chrome tests ของ EventHub

Workflow ในไฟล์นี้ใช้กับการตรวจ M2 และสามารถรันจาก root ของ repo. ใช้ Node.js ที่เข้ากันได้กับ Prisma, npm, PostgreSQL CLI (`initdb`, `pg_ctl`, `psql`, `createdb`), Bash, rsync, curl และ OpenSSL. รอบ M2 ใช้ Node 26.9.0, npm 11.19.1, PostgreSQL 18.6 และ Chrome 158.0.8127.108 บน macOS.

## รันชุดทดสอบ

```bash
# ติดตั้ง frontend ที่ตรงกับ lockfile สำหรับการเปิด Vite
npm --prefix frontend ci

# เตรียม local DB ใหม่ รัน backend tests และ Chrome journeys
bash backend/integration/run-local-m2.sh all

# เลือกรันเฉพาะ backend หรือ browser
bash backend/integration/run-local-m2.sh integration
bash backend/integration/run-local-m2.sh browser

npm --prefix frontend run lint
VITE_API_URL=http://127.0.0.1:3000 npm --prefix frontend run build -- --mode audit
```

สคริปต์หา Chrome บน macOS หรือ Linux ตามตำแหน่งทั่วไป. หากใช้ executable อื่น ให้กำหนด `EVENTHUB_CHROME_BIN` เป็น path ของ Chrome/Chromium ที่มีอยู่. ค่าพอร์ตเริ่มต้นคือ PostgreSQL 55467, API 55468, Vite 55469 และ browser proxy 55470. เมื่อพอร์ตชน ให้ตั้ง `EVENTHUB_M2_PG_PORT`, `EVENTHUB_M2_API_PORT`, `EVENTHUB_M2_VITE_PORT` หรือ `EVENTHUB_M2_BROWSER_PORT` เป็นพอร์ต loopback ที่ว่าง. CI หรือ sandbox ต้องอนุญาตการเปิด local sockets, PostgreSQL shared memory และ Chrome headless. ถ้า npm cache ยังไม่มี packages ที่ lock ไว้ ให้รันจากสภาพแวดล้อมที่เข้าถึง registry ได้.

## การแยกฐานข้อมูลและ cleanup

- Runner สร้าง directory ชั่วคราวด้วย `mktemp`, copy backend แบบตัดไฟล์ `.env*` และ dependencies เดิม แล้ว clean install จาก lockfile. ไม่ต้องตั้ง `DATABASE_URL` ของโปรเจกต์.
- สร้าง PostgreSQL cluster ใหม่บน loopback และ Unix socket ที่อยู่ใน directory เดียวกัน. ก่อนสร้างฐาน test ตรวจ data directory ผ่าน private socket. ก่อน migrate/fixtures ตรวจชื่อ `eventhub_test`, loopback address และ data directory จริง. M2 suites และ Browser seed ตรวจซ้ำผ่าน `connectLocalTestDatabase()`. การใส่เพียงชื่อ `eventhub_test` ไม่เพียงพอ.
- Runner เขียน `.env.test` ที่มี `TEST_DATABASE_URL` ของคลัสเตอร์ชั่วคราวเฉพาะในสำเนา backend. `EVENTHUB_TEST_DATA_DIRECTORY` ต้องตรงกับ data directory ที่ runner สร้าง. ค่า backend auth สำหรับ browser สร้างชั่วคราวขณะ start; SMTP ชี้ loopback เพื่อชุดทดสอบ login และฐานข้อมูลมีเฉพาะข้อมูลสังเคราะห์.
- `public-visitor.integration.js` และ browser scenario ใช้ fixture helper ที่เก็บ exact IDs และ cleanup เฉพาะ rows ของ test พร้อมลำดับ FK. Browser fixture credentials อยู่ใน process memory. Runner ปิด Chrome/API/Vite/PG เมื่อจบและพิมพ์ path ของ directory ชั่วคราวสำหรับตรวจ logs; ฐานนั้นไม่ใช่ shared database และไม่มีการหยิบ directory เดิมกลับมาใช้ครั้งถัดไป.
- Runner ใช้ `prisma validate/generate/migrate deploy/migrate status --config prisma.test.config.ts` ตามลำดับ แล้ว `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code --config prisma.test.config.ts`. ทั้งหมดชี้ที่คลัสเตอร์ใหม่.

## หลักฐานจากแต่ละชุด

| ชุด | สิ่งที่ตรวจ |
| --- | --- |
| `npm test` และ `npm run lint` | Ordinary unit และ HTTP-with-doubles, payment containment cases และ backend lint. Runner เคลียร์ env ฐานจริงและใช้ `NODE_ENV=test` |
| `npx --no-install vitest run --config vitest.integration.config.js` | Auth integration เดิมและ M2 จริงผ่าน Express/Prisma/PostgreSQL. ตรวจ lock wait จาก `pg_stat_activity` ก่อนปล่อย transactions, inject failures ที่ Prisma query operations และ assert persisted state/replays/rollback |
| `node backend/integration/m2-browser.mjs` ผ่าน runner | ใช้ Chrome DevTools Protocol กับ Vite/Express/PG จริง. Local proxy จำลอง network failures, lost response หลัง DB commit, และ controlled HTTP 401 เพื่อยืนยัน retry. Popup ยกเลิกคำสั่งซื้อให้ Chrome ยืนยันจริง. assert browser storage/log/URL และฐานข้อมูลหลัง journeys |
| Frontend lint/build | ตรวจแยกจาก Vite dev browser run. โค้ด `VITE_API_URL` ใน build command เป็น loopback fixture URL |

Chrome suite ครอบ desktop และ mobile viewport 390px ใน scope ที่ระบุใน progress report. การเชื่อมไฟล์ env ของ Neon, delivery อีเมล, trusted payment, E2E ทุก browser และ integration หลัง deploy เป็นงานตรวจแยกตาม milestone.

`all` และ `browser` แยก Chrome M2 เป็น 13 กลุ่ม public/role และ 1 กลุ่ม session. กลุ่ม session เปิด API fixture process กับ Chrome profile ใหม่บน PostgreSQL ชั่วคราวเดิม. Proxy ของ browser ใช้ loopback IP เดียว จึงแยกช่วงรันเพื่อรักษา API rate limit จริงและ assertions ของ M2 ทั้งหมด. กลุ่ม payment/finance และ M7 Chrome ใช้โหมดแยกตามด้านล่าง.

## ชุด Organizer และ Vendor ของ M3

```bash
# Backend ordinary tests, lint, PostgreSQL integration (M1–M3) และ Chrome M2 regression
bash backend/integration/run-local-m2.sh all

# Chrome M3 ด้วยคลัสเตอร์และ API loopback ใหม่ เพื่อใช้ rate limiter เดิมในทั้งสองชุด
bash backend/integration/run-local-m2.sh m3-browser

# ตรวจที่มาของคำเตือน pg
NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh integration
```

`organizer-vendor.integration.js` ใช้ fixture และ identity guard ร่วมกับ M2. ชุดนี้ตรวจ profile/category rollback, Product owner-scope, public shop visibility, expiry projection, publication rollback, event row lock และ idempotency replay ที่เกิดขึ้นจริง. Browser mode M3 ใช้ DevTools client และ proxy เดิม พร้อม `seed-m3-browser.mjs` และ `m3-organizer-vendor-browser.mjs`. Proxy ทำให้ response การ publish สูญหายหลัง server commit เพื่อยืนยัน retry. Negative-path fixture อีกส่วนจำลอง HTTP error เพื่อยืนยัน retry ของ Organizer UI. Desktop และ mobile ใช้ Chrome; การตั้งค่า browser อื่นและ SMTP จริงอยู่ใน release verification.

## การเตรียม Organizer และอีเวนต์ผ่าน back-office

- สำหรับการทดสอบ ใช้ isolated runner ข้างต้น. สคริปต์เดิมใน `backend/prisma/seeds/` คือ `organizer.js`, `events.js`, `tickets.js` และ category SQL. Organizer seed ตรวจ role/profile เมื่อพบ email เดิมและใช้รหัสผ่านจาก env. Dataset เดิมเป็น demo fixture. ก่อนใช้ seed แยกต้องตรวจ database host, name และตัวตนคลัสเตอร์ด้วยขั้นตอนเดียวกับ runner และใช้เฉพาะฐานที่ตั้งใจเตรียม.
- ในงานจริง ทีม EventHub สร้างผู้ใช้ ORGANIZER สถานะ ACTIVE และโปรไฟล์ผ่าน back-office แล้วระบุ `organizer_profiles.id` ลง `events.organizer_profile_id`. ตรวจ email ซ้ำและ slug ซ้ำก่อนบันทึก. ส่งรหัสผ่านเริ่มต้นผ่านช่องทางที่กำหนดและใช้ flow login/recovery เดิม.
- เตรียมวันเริ่ม/สิ้นสุดและขอบเวลาเปิดจอง/ขายตามแผน แล้วผูก event categories, images, floor plan, allowed Vendor categories, zones, booth types, booths และ ticket types กับ event ที่ถูกต้อง. Event ที่ไม่ต้องการบูธหรือบัตรเผยแพร่ได้ถ้าข้อมูลบังคับครบ. ตรวจ zone และ booth type อยู่ในงานเดียวกันก่อนนำข้อมูลเข้า.
- Organizer ใช้หน้า Event Detail เพื่อ publish งานที่ได้รับมอบหมาย ส่วนการเปิด VENDOR_OPEN และการเตรียม event/inventory ใช้ back-office ตาม C04/C18.

## M4 reservation, expiry และ populated upgrade

รันจาก repository root ด้วย PostgreSQL และ Chrome ที่ติดตั้งไว้แล้ว.

```bash
# Backend, real PostgreSQL M1–M4 และ Chrome M2
NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all

# ทดสอบ reservation, concurrency และ worker เฉพาะ M4
bash backend/integration/run-local-m2.sh m4-integration

# Chrome M3 และ Chrome M4 บนคลัสเตอร์แยก
bash backend/integration/run-local-m2.sh m3-browser
bash backend/integration/run-local-m2.sh m4-browser

# ใส่ synthetic legacy records หลัง migration M3 แล้ว upgrade ด้วย migration M4
bash backend/integration/run-local-m2.sh upgrade
```

Runner ยืนยัน data directory, DB name และ loopback ของคลัสเตอร์ใหม่ก่อนทุก migration/fixture step. โหมด upgrade ย้าย migration M4 เฉพาะใน scratch copy เพื่อใช้ Prisma deploy ลงสาม migrations เดิม จากนั้นรัน synthetic SQL, นำ migration กลับมา deploy และตรวจ PostgreSQL catalog, immutability และ legacy state. โหมดนี้ไม่แตะ migration files ของ repository.

Chrome M4 เปิด lifecycle worker จริงที่ interval 300 ms สำหรับ fixture. Chrome M2/M3 ใช้ effective-state regression โดยปิด worker ใน process ทดสอบ เพื่อคงหลักฐานว่า GET ไม่ persist expiry. Integration tests รัน worker สอง instance, หยุด/เริ่มใหม่จาก persisted deadlines, ตรวจ real lock waits, inject write failure แล้วตรวจ exact row state หลัง rollback. Browser แยก role ด้วย browser contexts และตรวจ canonical network reads. [Worker configuration, anomaly inspection และ M5 resume](reservation-architecture.md)

## M5 payment sandbox

```bash
NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all
bash backend/integration/run-local-m2.sh m5-integration
bash backend/integration/run-local-m2.sh m5-browser
bash backend/integration/run-local-m2.sh m5-upgrade
```

`all` รัน ordinary HTTP/service tests, PostgreSQL และ Chrome M2. โหมด browser M2–M4 ใช้ disabled payment config. `m5-browser` เปิด internal sandbox และสอง workers บน loopback พร้อม QR ที่มีอายุสั้นสำหรับทดสอบ replacement. Browser ใช้ Visitor/Vendor/Organizer จริง และ operator tool ส่ง signed event ไปยัง API เดียวกับที่ใช้ใน demo. `m5-upgrade` ลง migrations ถึง M4, เติมข้อมูลจำลอง, ลง M5 แล้วตรวจ legacy provenance, Refund และข้อบังคับใหม่. [วิธีสาธิต Sandbox](payment-sandbox-runbook.md)

## M6 การตรวจธุรกรรมการเงิน

```bash
NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh all
bash backend/integration/run-local-m2.sh m6-integration
bash backend/integration/run-local-m2.sh m6-browser
bash backend/integration/run-local-m2.sh m6-disabled-browser
bash backend/integration/run-local-m2.sh m6-upgrade
```

ใช้ DB loopback disposable และ fixture ที่สร้างใหม่เท่านั้น. โหมด populated M5 upgrade เก็บ migration M6 ไว้ใน scratch copy ระหว่างลงหก migrations เดิม ตรวจ guard เดิม แล้วเติม synthetic M5 capture, refund และ legacy payout ก่อนลง M6. ทดสอบทั้ง private browser journey และ persisted financial state. การตรวจ pg ใช้ independent PostgreSQL connections กับ `pg_stat_activity` สำหรับจุดที่ต้องพิสูจน์ lock wait. [Back-office runbook](backoffice-financial-runbook.md)

## M7 isolated checks

```bash
bash backend/integration/run-local-m2.sh m7-baseline-booking
bash backend/integration/run-local-m2.sh m7-m5-compat
bash backend/integration/run-local-m2.sh m7-booking-browser
NODE_OPTIONS=--trace-deprecation bash backend/integration/run-local-m2.sh m7-integration
bash backend/integration/run-local-m2.sh m7-browser
bash backend/integration/run-local-m2.sh m7-disabled-browser
```

Booking compatibility modes archive accepted M6 backend source into the disposable copy. The intentional six-migration mode preserves the M6-generated Prisma Client and verifies the relevant mismatch. M7 browser uses a temporary trusted certificate for a loopback TLS SMTP sink. The sink accepts test domains only, stores the message privately in the scratch run and clears the captured message/key during shutdown. The scanner test draws the actual rendered admission QR into a synthetic canvas stream and uses the local decoder. Physical camera and deployment verification remain in M8. Prisma schema and historical migrations are preserved.

## M8 readiness and recovery rehearsal

```bash
bash backend/integration/run-local-m2.sh m8-readiness
bash backend/integration/run-local-m2.sh m8-readiness-old
bash backend/integration/run-local-m2.sh m8-backup
```

The first mode exercises actual API startup against a known disposable DB and injects local-only failures in the migration history, catalog, deployment identity and connection. The process restarts after corrections and verifies production Sandbox stays disabled. The old mode applies the first six migrations in a temporary copy, restores the complete release migration inventory on disk and verifies startup refuses live traffic. The backup mode uses PostgreSQL CLI tools to restore populated synthetic data into a second database in the same verified disposable cluster. It compares dumps and checks original IDs and financial guards before shutdown. [Operations and readiness](deployment-runbook.md) · [Backup and restore](database-backup-recovery-runbook.md)

### Render same-origin smoke

Run `bash backend/integration/run-local-m2.sh m8-render` with frontend dependencies installed and Chrome or Chromium available. The runner builds with `VITE_API_URL=/` into its disposable copy. It applies eight migrations to the verified temporary DB, starts Express in combined production mode, and uses a synthetic HTTPS proxy for origin/cookie and Chromium deep-link checks. The browser trusts only the ephemeral fixture certificate public-key fingerprint. No owner environment, cloud database, hosted Sandbox, external mail or deploy is involved. `m8-readiness-old` covers the six-migration rejection path.
