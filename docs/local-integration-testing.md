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
