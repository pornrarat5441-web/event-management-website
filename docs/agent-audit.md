# EventHub M0 — Full Repository Audit

ตรวจวันที่ 5 ธันวาคม 2026 (Asia/Bangkok) บน `feat/agent-final-integration` ที่ `c0c04b7e881638efe2d6a7580c94a549ca46be0e` โดย functional baseline เท่ากับ `8835884a5fbd0f9f8f0be8e21f0135825c4faab6` บน GitHub `main` ผู้ดูแลยังต้องยืนยัน ref ที่จะใช้ต่อและระบุ SHA ของ Gemini หากมีงานเพิ่มเติม ผลการรันและคำสั่งอยู่ใน [agent-progress.md](agent-progress.md#ผล-baseline)

## Git และขอบเขตหลักฐาน

| Ref / commit | ผลตรวจ |
| --- | --- |
| GitHub `main`, cached `origin/main`, local `main` | ตรงกันที่ `8835884` จาก `git ls-remote --heads origin`; SHA ทั้ง 10 heads ตรงกับ cached refs จึงใช้ history ในเครื่องได้โดยไม่ต้องอัปเดต refs |
| `feat/agent-final-integration` | สะอาดก่อนเริ่ม, ไม่มี upstream, ahead `main` 1 commit (เอกสาร 7 ไฟล์), behind 0; ใช้ branch เดิมสำหรับ M0 |
| Developer A | `341661a` public events/favorites, `16a50fc`–`f2ca62e` idempotency, `88c2c67` ticket APIs และ `a6e9b04` UI booking, order history, cancellation อยู่ใน base |
| Developer B | `5624085` รวม `4374119`, `f8cdbc6`, `88e549e` และสาย Organizer (`ec94906`); `8835884` เป็น commit ล่าสุดบน main ของ Nikita หลัง handoff และอยู่ใน base; `cc4737f` ของ `vendorManagement` เป็น ancestor ผ่าน `309f5e4` |
| ส่วนต่างจาก technical handoff `5624085..8835884` | 29 ไฟล์, +4,906/−470: mounts `app.js/server.js`, `public-booths.js`, `payments/*`, `vendor-products/*`, `vendor-profiles/*`, `vendorApplication/*`, router และ Vendor UI/clients; เพิ่ม root package/lock; ไม่พบ schema, migration หรือ test ใหม่ใน commit นี้ |
| Gemini | มีงานใหม่ตามชุดข้างต้นที่ตรวจ source ได้ แต่ Git แสดงผู้ลง commit เป็น Nikita และไม่มี head หรือ commit metadata ที่แยกงาน Gemini ได้อย่างน่าเชื่อถือ งาน Gemini ที่อยู่นอก ref ที่ตรวจยังไม่ทราบ (C17); ขอ ref/SHA หรือเจ้าของยืนยันว่างานทั้งหมดอยู่ใน `8835884` |
| งานแยกในเครื่อง | `feat/frontend-auth` และ `backup-after-merge` ที่ `a866ab9` มี `1194eba`, `bd3cf3b`, `a866ab9` ซึ่งไม่อยู่ใน base; มีไฟล์ UI/auth รุ่นเก่าและการแก้ `app.js` ที่ทับเส้นทางปัจจุบัน จึงต้องยืนยันว่ามีส่วนใดต้องเก็บก่อนนำมาใช้; stash เดิม `f08fb85` คงไว้ ส่วน `recovery-my-work` เป็น ancestor |
| Remote refs ที่อยู่นอก base | `origin/amy/api-contract` และ `origin/nn-study`; contract ที่ตรวจคือรุ่นใน HEAD (แก้ล่าสุด `341661a`) ไม่รวม branch เก่าเข้ามาอัตโนมัติ |

อ่าน `AGENTS.md`, master, `api-contract.md`, `auth-handoff.md`, `frontend-handoff.md`, `technical-handoff.md` (ชื่อจริงของ code handoff), design system, ERD DBML, Prisma schema/migrations, package/lockfiles, README, routes/clients และ suites ที่เกี่ยวข้อง เอกสารสามฉบับ handoff ให้หลักฐานย้อนหลัง ส่วน inventory ด้านล่างอ้าง source ณ SHA ที่ตรวจ ไม่พบ `agent-audit.md` หรือ `agent-progress.md` เดิม

## สถานะตาม §3.3 ของ master

- **Complete and verified** — ครบตามขอบเขตที่ระบุในแถว และมีหลักฐานปัจจุบันครบ
- **Implemented but not verified** — มี implementation แต่ยังตรวจไม่ครบ
- **Partially implemented** — ขาด slice, guard หรือการเชื่อมต่อที่จำเป็น
- **Mock implementation** — ข้อมูลหรือผลใน runtime มาจาก mock
- **Missing implementation** — ค้นทั้ง source และ mounts แล้วยังไม่พบ
- **Conflicting implementation** — source, เอกสาร, การทดสอบ หรือ API ต่างกัน
- **Out of scope** — เจ้าของระบุให้ตัดออกจาก MVP

P0 = ความปลอดภัยและความถูกต้องของ baseline, P1 = เส้นทาง MVP หลัก, P2 = งานสนับสนุน, P3 = ความพร้อม deploy; Txx เป็น scenario ID ใน master ไม่ใช่จำนวน test cases

## Requirement coverage

| ID / Role | ผลที่ต้องได้และหลักฐานใน source | Status | หลักฐานปัจจุบัน / ช่องว่าง | ความเสี่ยง / milestone / ผู้ยืนยัน |
| --- | --- | --- | --- | --- |
| R01 Guest/ทุก role | Home/About/Events/Detail, `public-events.service`, `public-event-detail` และ API clients | Conflicting implementation | Smoke list ว่างผ่าน; T13–14 ยังขาด fixture, `VENDOR_OPEN` C02, dedicated event category API ไม่มี | P1 M2 เจ้าของตัดสิน visibility |
| R02 Visitor/Vendor, pre-login | `auth.routes`, `auth.service`, register/verify/resend UI; Vendor join หมวดจริง | Implemented but not verified | T01–04 มี unit/HTTP บางส่วนและ real Vendor register/rollback; ยังขาด browser OTP, concurrent verify/resend และ SMTP จริง | P1 M1 ใช้ auth เดิม |
| R03 ทุกบัญชี | Login/me/refresh/logout/reset ใน `auth.service`; `AuthProvider` | Partially implemented | T05–08 backend บางส่วนมี unit/HTTP/PG; UI forgot/reset ไม่มี และ T09 multi-tab/browser ยังไม่รัน | P0 M1 C05/C15 |
| R04 Visitor | Favorites router/provider/button ใช้ API จริง | Conflicting implementation | T15 mock HTTP/service ผ่านตาม VISITOR-only; role ชนหลักฐานเดิม C01; T16 browser ยังขาด | P1 M2 เจ้าของยืนยัน |
| R05 ทุกบัญชี | Visitor โปรไฟล์อ่านจาก session, Vendor มี GET/PATCH, Organizer mock | Partially implemented | T17 ไม่มี account edit ของ Visitor/Organizer ที่ตรวจได้; ช่อง editable ต้องอิง contract | P2 M2–M3 |
| R06 Public | `GET /api/events/:eventId/ticket-types`, `select-ticket.jsx` | Conflicting implementation | T18 unit ผ่านบางส่วน; visibility สืบทอด C02 และต้องเทียบ predicate กับ order | P1 M2 C02/C08 |
| R07 Visitor | สร้าง order, free issuance, list/detail, unpaid cancel | Partially implemented | T19–24 มี HTTP mocks/utils/cancel service; ยังขาด PG booking/capacity/cancel และ paid UI/expiry | P0 M2/M4/M5 |
| R08 Visitor | `tickets.service`, My Tickets/Detail/QR | Implemented but not verified | T23/T47 service ทดสอบ own/filter/QR; ยังขาด DB/UI reload และ E2E | P1 M2/M7 |
| R09 Vendor | Search `bookableForMe`, eligibility + booth availability | Conflicting implementation | T27 ยังไม่มี current dedicated suite; mapping ไม่ตรวจ active category และขอบเวลาค้นหา/จองต่างกัน C03 | P1 M3 |
| R10 Vendor | `vendor-profiles`, `vendor-products`, shop/edit CRUD UI | Partially implemented | T26 มี HTTP GET profile; ยังขาด PATCH, CRUD, ownership/real DB และ public Vendor endpoints ตามสัญญา | P1 M3 |
| R11 Vendor/Organizer | `public-booths`, `vendor-applications`, Vendor detail/reservation/history จริง | Partially implemented | T32–35 ไม่พบ suite เฉพาะ; Organizer inventory/review mock; expiry ยัง lazy และ locks ขัดกัน | P0 M3/M4–M6 C11 |
| R12 Organizer | List/detail ที่ `organizer-events` มี owner scope; UI dashboard/my events mock ไม่มี role guard | Partially implemented | T11/T28 unit/HTTP/PG ผ่านบางส่วน; T10/T49 browser ยังขาด | P0 M1 guard / M3 เชื่อม API |
| R13 Organizer/back office | Event/Ticket/Booth reads บางส่วน; seed Organizer/event/ticket | Conflicting implementation | T29–31 ยังไม่มี write API/flows; master ขอ setup ผ่าน web บางส่วน แต่ contract กำหนด back office (C04, C18) | P1 M3 เจ้าของตัดสิน |
| R14 Organizer | รายการและ review ใน Organizer UI ใช้ mock; ไม่มี approve/reject API/service | Missing implementation | T41–42 ยังไม่มี transition และเหตุผล reject/refund ที่ persist | P1 M6 |
| R15 Visitor/Vendor/Organizer | `payments/*` ทั้งสอง domain; Vendor สร้าง/อ่าน QR | Conflicting implementation | T36–40 ยังไม่มี suite; sandbox flag/trust, expiry/late payment และ Visitor UI ขาด (C09) | P0 M1 containment ที่อนุมัติ / M5 |
| R16 System | order/payment status projection; booth ทำ lazy cleanup ตอนจองซ้ำ | Partially implemented | T25/T35 ยังไม่มี expiry worker, reconciliation/restart และ boundary/lock tests | P0 M4 |
| R17 ผู้จ่าย/Organizer | Refund model/DTO และหน้ารายการ mock | Partially implemented | T42–44 ขาด refund mutation, completion, matching booth release, late compensation | P0 M6 C09/C13 |
| R18 Organizer | Payout/payout items schema และหน้า mock | Mock implementation | T45 ไม่มี settlement service หรือ authorized APIs | P0 M6 C13 |
| R19 Organizer | `tickets.checked_in_at`/USED ใน schema | Missing implementation | T46 ไม่มี check-in/attendees API/UI หรือ atomic verification | P1 M7 C12 |
| R20 ทุกบัญชี | `notifications` และสร้างหนึ่งจุดใน Vendor webhook | Partially implemented | T48 ขาด own list/mark-read, UI และ dedupe/rollback evidence | P2 M6–M7 |
| R21 ทุกบัญชี | Visitor order/ticket history และ Vendor history จริง; Organizer history/analytics จาก mock | Partially implemented | T23/T34 บางส่วน; T49 ยังไม่มี authorized aggregates/E2E | P2 M7 |
| R22 ทุกบัญชี | RoleNavbar/layouts/ProtectedRoute และ theme | Partially implemented | T10/T49/T56 ขาด Organizer guards, legacy Vendor mock route, responsive/keyboard/browser | P0 M1; QA M8 |
| R23 System | Request IDs/errors, Zod, bearer/session guards, idempotency + migrations | Partially implemented | T12/T22/T50 มีหลักฐานบางส่วน; contract drift, locks, frontend lint และ package advisories | P0 M1/M4/M8 |
| R24 System | README สั้น, frontend env example, seed scripts และ local test config | Partially implemented | T51–56 ขาด browser role journeys, deployment/runbook/TLS/SMTP/sandbox setup, prod/staging identity ตามขอบเขต | P1 M8 |
| N01 System | Application invariants และ SQL locks บางเส้นทาง | Partially implemented | T20/T33/T39/T45/T46 ขาด DB proofs | P0 M2/M4–M7 |
| N02 System | Helmet/CORS, auth session/roles, schema validation | Partially implemented | T05–12 บางส่วน; payment trust และ advisory เป็น release gates | P0 M1/M5/M8 |
| N03 System | Error handler, transactional replay; expiry บางจุดอ่านอย่างเดียว | Partially implemented | T22/T25/T35/T39 restart/rollback ขาด | P0 M4–M5 |
| N04 System | ใช้ stack เดิมและ service ร่วม | Partially implemented | T50 frontend lint และ contract/aliases ยังต้อง reconcile | P1 M1/M8 |
| N05 System | List หลัก paginate; legacy application list ดึงทั้งหมด; Vendor poll | Partially implemented | T13/T34/T49 DB index/profile, polling lifecycle และปริมาณข้อมูลยังไม่วัด | P2 M3/M7 |
| N06 System | Native form labels/theme บางส่วน | Implemented but not verified | T56 ยังไม่ทดสอบ keyboard, contrast, mobile และ QR readability | P3 M8 |
| N07 System | `error-handler.js`, requestId/health; DB health log error object | Partially implemented | T12/health ผ่านบางส่วน; ตรวจ safe log ใน failure และ finance monitoring เพิ่ม | P2 M1/M8 |
| N08 System | Lockfiles, clean install, isolated migrate; deployment docs ขาด | Partially implemented | T54–55 ผ่านความเข้ากัน schema บนเครื่อง; ยังขาด env/runbook, deploy smoke | P1 M8 |
| N09 System | M0 ใช้ branch เดิมและฐานหลักฐานร่วม | Complete and verified | รอบนี้ทำเฉพาะ M0; `git diff`/checkpoint และแผน resume | P3 คง workflow นี้ |
| N10 System | DB safety guards, FK/finance status models | Partially implemented | T55 guard ชื่อ DB ไม่แยก host เอง; retention/job ขาด; ตรวจ data directory ใน audit ก่อน migrations | P0 M4/M8 |
| Scope | Live payment/payout, Admin UI, public Organizer signup, production deploy ในรอบนี้ | Out of scope | Master §1/§14 และขอบเขต M0 | เจ้าของระบุไว้ |

## Full mounted API inventory

45 explicit method/path entries from `backend/src/app.js` plus routers wired with all real services by `server.js`. Express also handles implicit HEAD for GET and CORS preflight; catch-all gives `404 ROUTE_NOT_FOUND`. Global middleware adds request ID, Helmet, CORS with configured credentials, 64 KiB JSON, cookies, API rate limiting and standard error handler. Protected APIs use bearer JWT, session and ACTIVE account validation (`require-auth` → auth service) plus explicit role middleware. In the table, `K` requires UUID `Idempotency-Key` and uses shared transactional replay. IDs are positive decimal BigInt strings where the listed router validates them. Shared errors include 401/403 for invalid auth/role, 400/422 for request errors, 429 for throttling. Columns list endpoint-specific behavior. Every row is mounted (yes).

| Method / full path | Router (under `backend/src`) | Role/ownership | Input → response / errors | Persistence/lock, replay | UI / tests | Status |
| --- | --- | --- | --- | --- | --- | --- |
| GET `/` | app | Public | Text 200 | None | None | Implemented but not verified |
| GET `/api/health` | app | Public | 200 status | None | entry status / app HTTP + smoke | Complete and verified |
| GET `/api/health/db` | app | Public | 200 connected / 503 unavailable | SELECT 1 | app HTTP + local PG smoke | Complete and verified |
| GET `/api/vendor-categories` | app, categories | Public | 200 data/meta | Active categories; includes child rows if active | Vendor signup/edit / empty PG smoke | Implemented but not verified |
| POST `/api/auth/register/visitor` | auth | Guest | strict account body → 201; duplicate/email errors | user + OTP transaction; SMTP after commit | register / T01 partial | Implemented but not verified |
| POST `/api/auth/register/vendor` | auth | Guest | account/shop/category body → 201; invalid category/duplicate | user/profile/joins/OTP atomic; SMTP after commit | register-vendor / unit + PG | Implemented but not verified |
| POST `/api/auth/verify-email` | auth | Pre-login | email + OTP → 200; invalid/expired/attempts | OTP/account transaction | verify-email / T03 partial | Implemented but not verified |
| POST `/api/auth/resend-verification-otp` | auth | Pre-login, Origin | email → 200; rate/cooldown | OTP invalidation + issue, SMTP | verify-email / T04 partial | Implemented but not verified |
| POST `/api/auth/login` | auth | Guest, Origin | email/password → 200 access/user + HttpOnly cookie; invalid/inactive | session + refresh hash | login/authApi / unit + HTTP | Implemented but not verified |
| GET `/api/auth/me` | auth | All ACTIVE, self | bearer → 200 user DTO | user/session + role profile | AuthProvider via authApi / T05 partial | Implemented but not verified |
| POST `/api/auth/refresh` | auth | Cookie, Origin | empty body → 200 access/user and rotated cookie; invalid/reuse | auth session/refresh transaction and revocation | authApi / HTTP + real PG concurrency | Implemented but not verified |
| POST `/api/auth/logout` | auth | Cookie, Origin | empty body → 204 clear cookie | revoke current session; repeat-safe | shared nav/authApi / HTTP + PG | Implemented but not verified |
| POST `/api/auth/forgot-password` | auth | Guest, Origin | email → 200 generic; rate-limit | reset token hash + mail | UI absent / reset-password unit | Partially implemented |
| POST `/api/auth/reset-password` | auth | Guest, Origin | token/password → 200; invalid/expired | consume token, change hash, revoke sessions | UI absent / unit + PG | Partially implemented |
| GET `/api/events` | events/public-events | Public; valid bearer if sent; bookable filter requires Vendor | filters/page → 200 data/meta; 422 | public predicate, category joins/booth availability | Home/Events/Vendor Search / empty PG smoke | Conflicting implementation |
| GET `/api/events/by-slug/:slug` | events/public-event-detail | Public; valid bearer if sent | slug → 200 data / 404 | visibility, images, confirmed stores | eventDetailApi / T13 missing real fixture | Conflicting implementation |
| GET `/api/events/:eventId` | events/public-event-detail | Public; valid bearer if sent | ID → 200 data / 404 | same as slug | contract floor plan / T13 | Conflicting implementation |
| GET `/api/events/:eventId/ticket-types` | events/public-events | Public; valid bearer if sent | ID/query → 200 data/meta / 404 | inventory/window projection | ticketsApi / public-ticket-types unit | Conflicting implementation |
| GET `/api/events/:eventId/booths` | events/public-events | Public; valid bearer if sent | ID/status/zone/type/page → 200 data/meta; 404/422 | read tx, expired hold projection; only confirmed vendor DTO | vendorBoothApi / no dedicated suite | Conflicting implementation |
| GET `/api/me/favorites` | favorites | Visitor, self | page/pageSize → 200 data/meta | read favorites joined to visible events | favoritesApi / service+HTTP | Conflicting implementation |
| PUT `/api/me/favorites/:eventId` | favorites | Visitor, self | empty body/ID → 200 / 404 hidden | composite key, repeat-safe upsert | favoritesApi / service+HTTP | Conflicting implementation |
| DELETE `/api/me/favorites/:eventId` | favorites | Visitor, self | ID → 204 even absent | delete scoped pair, repeat-safe | favoritesApi / service+HTTP | Conflicting implementation |
| POST `/api/ticket-orders` | ticket-orders | Visitor, self | K, event/type → 201/Location; existing/sold out/closed 409 | event → type locks; quantity 1; free issue in tx | select-ticket / mock HTTP; T19–21 PG missing | Implemented but not verified |
| GET `/api/me/ticket-orders` | ticket-orders | Visitor, self | page/pageSize/status/event → 200 data/meta | own order; projected expiry, no QR | orders / read suite | Implemented but not verified |
| GET `/api/ticket-orders/:orderId` | ticket-orders | Visitor, self | ID → 200 data / 404 | owner filter, payment choice, no QR | OrderDetail / read suite | Implemented but not verified |
| POST `/api/ticket-orders/:orderId/cancel` | ticket-orders | Visitor, self | K, ID, empty body → 200; 404 / expired/paid 409 | order → payments, update order/payments in tx | OrderDetail / cancel HTTP + service | Implemented but not verified |
| GET `/api/me/tickets` | tickets | Visitor, self | filters/page → 200 data/meta | own tickets, omit QR | MyTickets / tickets.service suite | Implemented but not verified |
| GET `/api/tickets/:ticketId` | tickets | Visitor, self | ID → 200 data / 404 | own detail; QR only eligible, no-store | TicketDetail / tickets.service suite | Implemented but not verified |
| GET `/api/organizer/events` | events/organizer-events | Organizer, owns event via profile | page/limit → 200 data/meta; invalid 400 | owner lookup/read; hasNextPage | UI disconnected / HTTP+unit+PG | Implemented but not verified |
| GET `/api/organizer/events/:eventId` | events/organizer-events | Organizer, own event | ID → 200 / 400 or 404 | owner-scoped event | UI disconnected / HTTP+unit+PG | Implemented but not verified |
| GET `/api/me/vendor-profile` | vendor-profiles | Vendor, self | 200 data / 404 | profile + categories | VendorNavbar/shop / GET HTTP mock | Implemented but not verified |
| PATCH `/api/me/vendor-profile` | vendor-profiles | Vendor, self | strict allowed profile/category fields → 200 / 404 or validation | transaction for fields and joins | vendorApi/shop edit / T26 | Implemented but not verified |
| GET `/api/me/vendor-products` | vendor-products | Vendor, own profile | page/pageSize/isActive → 200 data/meta | owner filter | VendorProducts / T26 | Implemented but not verified |
| POST `/api/me/vendor-products` | vendor-products | Vendor, own profile | strict product body → 201 data/Location | create linked to own profile | VendorProducts / T26 | Implemented but not verified |
| GET `/api/me/vendor-products/:productId` | vendor-products | Vendor, owned product | ID → 200 data / 404 | owner-scoped read | no caller observed / T26 | Implemented but not verified |
| PATCH `/api/me/vendor-products/:productId` | vendor-products | Vendor, owned product | ID + strict patch → 200 / 404 | scoped update | VendorProducts / T26 | Implemented but not verified |
| DELETE `/api/me/vendor-products/:productId` | vendor-products | Vendor, owned product | ID → 204 / 404 | delete scoped product | VendorProducts / T26 | Implemented but not verified |
| GET `/api/vendor/applications` | vendorApplication (legacy) | Vendor, self | 200 raw array with payments/refunds | unpaginated owner list, stored status | reserve/history/payment cards / T34 | Conflicting implementation |
| GET `/api/me/vendor-applications` | vendorApplication | Vendor, self | page/pageSize/status/event → 200 data/meta | owner read, effective expiry | vendorBoothApi / T34 | Implemented but not verified |
| POST `/api/vendor-applications` | vendorApplication | Vendor, own profile and eligible category | K, event/booth/message → 201/Location, 403 eligibility or 409 window/hold | booth first, lazy expiry, create app+hold | vendor detail / T32–33 absent | Implemented but not verified |
| GET `/api/vendor-applications/:applicationId` | vendorApplication | Vendor owner / Organizer owning event | ID → 200 data / 404 | scoped before DTO, payment/refund IDs | vendor detail client / T34 absent | Implemented but not verified |
| POST `/api/vendor-applications/:applicationId/cancel` | vendorApplication | Vendor owner | K, ID, empty body → 200 or 404/409 | app → payments → booth; only matching unpaid hold | vendor client / T34 absent | Implemented but not verified |
| POST `/api/payments` | payments | Vendor own app / Visitor own order | K, exactly one parent ID → 200 reuse / 201 create or 404/409 | parent lock; authoritative lookup; QR stub | Vendor detail; Visitor caller absent / T36–37 absent | Partially implemented |
| GET `/api/payments/:paymentId` | payments | payer / Organizer owning parent event | ID → 200 data / 404; Organizer QR hidden | payment/refund read and projected expiry | Vendor detail polling / T36–37 absent | Implemented but not verified |
| POST `/api/payments/webhook` | payments | backend trust boundary intended | parsed JSON → 200 data; secret required only in production/configured | payment → domain writes; trust/dedupe/terminal gates incomplete | no browser caller / T38–40 absent | Conflicting implementation |

Contract entries with no mounted handler: `GET /api/event-categories`; `GET /api/vendors/:vendorProfileId` and `…/products`; Organizer scoped GETs below `/api/organizer/events/:eventId` for `booths`, `vendor-applications`, `ticket-types`, `payments`, `refunds`, `payouts`, `payouts/:payoutId`; `POST /api/vendor-applications/:applicationId/approve` and `…/reject`; `GET /api/refunds/:refundId`; `POST /api/organizer/events/:eventId/check-ins`; `GET /api/me/notifications` and `PATCH /api/me/notifications/:notificationId`. No matching Organizer dashboard/history/attendee analytics or event publish/config writes. Markdown analytics lines are metric sketches without mounted URLs. Floor plan reuses event detail. Contract repeats `GET /api/me/tickets` and Favorites DELETE; there is only one mount for each. Do not add a second application/payment/ticket API for UI integration.

## Frontend routes and runtime data

`frontend/index.js` mounts a single `BrowserRouter` with `AuthProvider` and `FavoritesProvider`; `RoleNavbar` selects nav, `VisitorLayout` and `VendorPageLayout` compose existing screens. Route table is source evidence; direct URLs, reload, loading/empty/error interactions, keyboard and mobile browser behavior are still unverified for all rows. Data pages built on real clients expose loading/error and empty branches unless an exception is described. Organizer rows use own mock-derived empty/not-found branches, with no API loading/error and no `ProtectedRoute`. V = Visitor guard with VisitorLayout, D = Vendor guard with vendor shell/layout, O = Organizer component with own OrganizerNavbar/sidebar and no guard. The source has 40 explicit paths including redirects, error routes and catch-all.

| Route | Page / guard | Runtime data and relevant states | Evidence / Test IDs | Status |
| --- | --- | --- | --- | --- |
| `/` | Home / public | eventsApi/upcomingEvents, role-aware nav; curated search elements | T13/T49 | Implemented but not verified |
| `/home` | Navigate / public | redirects to `/` | C06/T10 | Implemented but not verified |
| `/about` | About / public | static content | T49/T56 | Implemented but not verified |
| `/events` | Events / public | eventsApi, real list/meta; examine category controls | T13–14 C02 | Conflicting implementation |
| `/events/:slug` | EventDetail / public | eventDetailApi; real event/banner/confirmed vendors/floor plan | T13 C02 | Conflicting implementation |
| `/register` | VisitorRegister / public | direct POST register/visitor; form + OTP navigation | T01/T03 | Implemented but not verified |
| `/register/vendor` | VendorRegister / public | authApi, vendorApi real categories; form + OTP navigation | T02/T03 | Implemented but not verified |
| `/login` | Login / public | authApi + startSession, returnTo checked; missing recovery entry | T05/T08–10 | Partially implemented |
| `/verify-email` | VerifyEmail / public | POST verify, resend via authApi; pre-login navigation state | T03–04; reload follow-up | Implemented but not verified |
| `/profile` | Profile / V | real session name/email, read-only | T17 | Partially implemented |
| `/favorites` | Favorites / V | favoritesApi/provider, list + heart sync | T15–16 C01 | Conflicting implementation |
| `/events/:slug/tickets` | SelectTicket / V | eventDetailApi/ticketsApi/ticketOrdersApi; stores only request key in sessionStorage | T18–22 | Implemented but not verified |
| `/orders` | Orders / V | orderHistoryApi; filters/list/empty | T23 | Implemented but not verified |
| `/orders/:orderId` | OrderDetail / V | orderHistoryApi detail/cancel; countdown and message, no payment create/status | T21/T24/T40 | Partially implemented |
| `/my-tickets` | MyTickets / V | myTicketsApi list | T23/T47 | Implemented but not verified |
| `/my-tickets/:ticketId` | TicketDetail / V | myTicketsApi + qrcode.react, owner-safe eligible detail | T47 | Implemented but not verified |
| `/vendor-event` | vendorEvent / VendorPageLayout only | mockEvents hardcoded ID, mock applications/products | T10/T49 | Mock implementation |
| `/vendor-search-event` | VendorSearch / D | eventsApi real filters; search/eligibility boundary C03 | T27 | Conflicting implementation |
| `/vendor/events/:slug` | VenderEventDetail / D | eventDetailApi + vendorBoothApi real event/booths/application/QR status; timeout/poll, no trusted sandbox proof | T32–40 | Partially implemented |
| `/vendors/:id` | VendorProducts / D | vendorApi own products/profile, create/edit/delete; API derives owner, not URL ID | T26 | Implemented but not verified |
| `/vendors/:id/edit` | VendorShopEdit / D | vendorApi own profile/categories PATCH, form states | T26 | Implemented but not verified |
| `/vendors/:id/reservation` | VendorReserve / D | vendorApi legacy real application list; verify resume/cancel across paths | T34/C19 | Partially implemented |
| `/vendors/:id/history` | VendorHistory / D | vendorApi legacy list, local status filters | T34/C19 | Implemented but not verified |
| `/vendors/:id/payment` | VendorPayment / D | vendorApi legacy application payments/refunds, real rows; no standalone refund lifecycle | T36/T43/C19 | Partially implemented |
| `/organizer/dashboard/:id` | OrganizerDashboard / O | mockEvents + mockOrganizerProfiles | T10/T28/T49 | Mock implementation |
| `/organizer/events/:id` | OrganizerMyEvents / O | mockEvents + mockOrganizerProfiles; reuse owned list API | T10/T28 | Mock implementation |
| `/organizer/history/:id` | OrganizerHistory / O | mockEvents + mockOrganizerProfiles | T10/T49 | Mock implementation |
| `/organizer/profile/:id` | OrganizerProfile / O | mockOrganizerProfiles | T10/T17 | Mock implementation |
| `/organizer/event/details/:id` | OrganizerEventDetails / O | mockEvents + mockVendorApplications; reuse owned detail API | T10/T28–29 | Mock implementation |
| `/organizer/event/details/booths/:id` | OrganizerEventBoothManagement / O | mockBooths + mockEvents + mockVendorApplications | T10/T30 | Mock implementation |
| `/organizer/event/details/vendors/:id` | OrganizerEventVendorManagement / O | mockBooths + mockEvents + mockVendorApplications | T10/T41–42 | Mock implementation |
| `/organizer/event/details/tickets/:id` | OrganizerEventTicket / O | mockEvents + mockTicketTypes; action handlers and product identifier undefined per lint | T10/T31 | Mock implementation |
| `/organizer/event/details/payments/:id` | OrganizerEventPayment / O | mockEvents/payments/refunds/payouts/orders/applications | T10/T45/T49 | Mock implementation |
| `/organizer/event/details/payments/payments/:id` | OrganizerPayments / O | mockEvents/payments/refunds/payouts/orders/applications | T10/T36/T45 | Mock implementation |
| `/organizer/event/details/payments/payouts/:id` | OrganizerPayouts / O | mockEvents + mockPayouts | T10/T45 | Mock implementation |
| `/organizer/event/details/payments/refunds/:id` | OrganizerRefunds / O | mockEvents/payments/refunds/orders/applications | T10/T42–44 | Mock implementation |
| `/organizer/event/details/map/:id` | OrganizerEventMap / O | mockEvents + mockBooths + mockBoothZones; floor plan policy C14 | T10/T30 | Mock implementation |
| `/organizer/event/details/analytics/:id` | OrganizerEventAnalytics / O | mockEvents/booths/ticket types/orders/applications/payments/refunds | T10/T49 | Mock implementation |
| `/403` | ErrorPage / public | static unauthorized page | T10 | Implemented but not verified |
| `*` | ErrorPage / public | static not found page; work through SPA hosting fallback | T54 | Implemented but not verified |

พบ 16 frontend imports ของ `backend/src/mocks/vendorMock.js`: 14 Organizer routes, `vendorEvent.jsx` และ `vendorEventPreview.jsx`; ตัว preview ไม่พบ importer จาก entry/route จึงเป็น mock component ที่อยู่ใน source แต่ยังไม่อยู่ใน runtime graph ที่ตรวจ. ไม่มี server router ที่ import mock. Sidebar/layout routes ส่ง ID จาก URL เพื่อแสดงข้อมูลหรือเป็นลิงก์ ขณะที่ Vendor services ใช้ actor จาก bearer. `frontend/public/src/services/api.js` เป็น client ตัวเก่าที่ไม่พบ caller จาก SPA; `SiteFooter` ใช้ mailto. `authApi.js` รวม refresh in-flight ต่อ JS context; `AuthProvider.jsx` มี session version และ retry เมื่อ `TOKEN_EXPIRED`; strict reuse ใน backend ทำให้ multi-tab เป็นกรณีทดสอบสำคัญ. `VITE_API_URL` ใช้ในหลาย client รวมทั้ง entry health; ตรวจ credentials/origin เมื่อ deploy. `theme.css` + `style.css` และ UI/shared badges มีอยู่แล้ว ให้ใช้ design direction เดิมและตรวจ badge mapping ตาม enum จริง.

## ERD, schema และ migrations

แหล่งข้อมูล: [ERD](database/eventhub-schema.dbml), [Prisma schema](../backend/prisma/schema.prisma), [migration SQL](../backend/prisma/migrations). Schema มี 30 models และ 14 enums. บน PostgreSQL 18 ชั่วคราว รันสาม SQL ตามลำดับ `20261110172720_init` (domain tables/FKs), `20261113022425_add_auth_sessions` (sessions + hashed refresh tokens), `20261205005500_add_idempotency_keys` (request-scoped unique/expiry). `migrate status` up to date และ Prisma diff exit 0. คอลัมน์ DB ด้านล่างอ้างอิง SQL ที่ apply แล้วและ schema diff ในคลัสเตอร์นี้; shared/production Neon และข้อมูลเดิมไม่ได้ตรวจ. ERD เก่ากว่า auth/idempotency migrations. IDs เป็น BigInt; money เป็น Decimal(12,2) หรือ Decimal(14,2) สำหรับ payout รวม; ส่วนมากใช้ `Timestamp(6)` ไม่มี timezone; audit ยังไม่พิสูจน์ UTC coordination ทุก write/read.

| Model / field | ERD/contract ที่คาดหวัง | Prisma/SQL ที่ apply บนคลัสเตอร์ทดสอบ | ช่องว่าง / migration risk / action |
| --- | --- | --- | --- |
| `users`, `email_otps`, `password_reset_tokens` | role/ACTIVE, normalized email, one-time secrets | unique email/reset hash, OTP purposes/index/FK; user ไม่มี `must_change_password` | Normalization/expiry/attempts enforced in service; ตรวจ legacy case duplicates ก่อนเพิ่ม constraint, C04 |
| `auth_sessions`, `refresh_tokens` | session valid, rotation/reuse revoke | FK user→session→refresh, unique token hash, `used_at`, expiry indexes | ERD ไม่มีสองตารางนี้; strict reuse และ rollback ผ่าน real suite; multi-tab browser ยังขาด |
| `vendor_profiles`, `organizer_profiles` | หนึ่ง profile ต่อ user ตาม role; public/private fields | unique `user_id` ในแต่ละตาราง; bank fields อยู่ Organizer model | FK ไม่บังคับ role coherence; scope/mask DTO, back office repair ก่อนบังคับเพิ่ม |
| `event_categories`, `event_category_mappings` | category ของงานแยกจาก Vendor | name unique, mapping composite PK, FK | category discovery endpoint ขาด; อย่าใช้ vendor IDs แทน; T14 |
| `vendor_categories`, `vendor_profile_categories`, `event_allowed_vendor_categories` | active category intersection | active/parent fields และ composite PK ของ joins | main eligibility ไม่ filter active ทั้งสองเส้นทาง; public list/profile update ยอมรับ active child แต่ signup ล็อกและจำกัด top-level; confirm allowlist ว่างและ category level C03; T02/T27 |
| `events`, `event_images` | owner, status/visibility และ booking/sales windows | unique slug, organizer/date/status indexes; `published_at`, `floor_plan_image_url`, images FK | ไม่มี DB check ที่บังคับเวลา/transition; validate owner/domain ก่อน config writes; C02/C18 |
| `booth_zones`, `booth_types`, `booths` | booth physical hold เดียว, scoped zone/type, matching release | unique event/code และ nullable unique `held_by_application_id` (หนึ่งบูธต่อ hold application), มี hold deadline; แต่ละ FK แยก | ไม่มี cross-event composite FK, status/hold coherence checks หรือ map x/y; ตรวจ fixture/ข้อมูลเก่าก่อนเพิ่ม constraint; lock graph T30/T33/T35 |
| `vendor_products` | own profile, active/inactive | Vendor FK, nullable price, `is_active` | CRUD มีแล้ว; ระบุ deletion/external reference policy และตรวจ list query/index ตาม usage |
| `vendor_applications` | pay-first, review/reason และตรงกับ physical booth/event | FKs แยก, history timestamps, status indexes, `(event_id,vendor_profile_id)` เป็น non-unique index | ไม่มี unique ต่อ vendor/event หรือ DB check ของ event↔booth และ active reservation; ราคาที่ payment อ่านมาจาก booth type ปัจจุบัน; C11 และแผนราคาใน M4 |
| `ticket_types`, `ticket_orders`, `ticket_order_items` | per-event/type capacity และหนึ่งตั๋วต่อบัญชีต่องาน | unique order number, unique order/type, individual FKs; `payment_due_at` nullable | ไม่มี unique active order ต่อ user/event, DB check quantity=1 หรือ nested same-event; validate ด้วย locks; audit legacy/null rows ก่อน migration C08/C10 |
| `tickets` | unique issuance + QR, atomic used state | unique code/QR, owner/event/order item FKs, checked-in time; order_item_id ไม่ unique | order lock เป็นหลักประกัน issuance ตอนนี้; ไม่มี owner/event cross-FK consistency; QR token stored raw ตาม schema; check-in & privacy T46–47 |
| `payments` | exactly one parent per attempt, stable capture/idempotency | unique payment number, FK order/app/payer; nullable parent ทั้งคู่, nullable provider_reference และ expiry; method `PROMPTPAY_QR` | DBML ระบุ XOR CHECK แต่ init SQL ไม่มี; ไม่มี trusted event identity/unique capture refs หรือ active attempt constraint; scope legacy data/amount before additive SQL C09 |
| `refunds` | own captured payment, net refundable amount, release only on completion | payment FK, unique refund number, callback reference optional, lifecycle timestamps | ไม่มี refund cap/completion guard หรือ duplicate provider-event protection; C13 ต้องอนุมัติกติกาและ lock |
| `payouts`, `payout_items` | event settlement subtotal/refunds/fee/net and unique allocation | unique payout no, owner/event FKs แยก; unique payout_items.payment_id | unique allocation ช่วยกันจ่ายรายการเดิม; ยังไม่มี scope/net/pending refund validation และ computation; C13/T45 |
| `favorites` | idempotent user+event, visible event only | composite PK, user/event FKs | DB อนุญาตทุก user; role/visibility policy ใน service C01/C02 |
| `notifications` | actor owns receipt, read once, dedupe | user FK, optional domain FKs, is_read/read_at, indexes | ไม่มี business-event dedupe key; route/UI ขาด T48 |
| `idempotency_keys` | transactional replay by user/method/path/key | UUID, request hash, JSON/status/location, unique scope, expiry index | ERD ไม่มีตาราง; ต้องทดสอบ replay ข้าม expiry และ maintenance/retention บน isolated DB; อย่าเก็บ credential ใน replay payload |

## ธุรกรรมและสถานะสำคัญ

| Transition / actor | จาก → ไป, predicate | Lock/write/replay ที่พบ | หลักฐานและช่องว่าง |
| --- | --- | --- | --- |
| Signup / OTP | pending → ACTIVE เมื่อ OTP valid | signup tx user + OTP (+Vendor profile/joins), mail หลัง commit; verify uses OTP attempts | T01–04 บางส่วน; PG rollback Vendor ผ่าน ยังไม่ครอบ simultaneous verify/resend หรือ delivery |
| Refresh/reuse/logout/reset | active session → rotated/revoked | `auth.service.js` ล็อก session สำหรับ refresh, revoke เมื่อ reuse; reset เปลี่ยนรหัสและเพิกถอนทุก session | T05–08 PG มี concurrent refresh, reset, logout isolation; T09 browser ยังไม่ตรวจ |
| Shared idempotency | request ใหม่/replay/conflict | `runIdempotent` scoped advisory transaction lock ก่อน callback; record response ใน transaction เดียว; payload mismatch และ concurrent conflict | middleware/service suites T22; no DB advisory lock test; replay payment QR/status ที่หมดอายุได้จนกว่า key expiry ต้องกำหนดกติกา |
| Visitor create/issue | none → CONFIRMED + ACTIVE (free) หรือ PENDING_PAYMENT | advisory scope → event → ticket type; count active holds/issued, qty 1; issuer locks order & checks item/tickets | T19–21 mock HTTP/unit utilities; ขาด concurrent capacity across types, same account และ DB rollback |
| Visitor cancel | live unpaid PENDING_PAYMENT → CANCELLED | advisory scope → order → related payments; guarded writes and same-key replay | T24 mock HTTP/service ผ่าน; PG race กับ webhook และ rollback ยังขาด |
| Ticket expiry | PENDING_PAYMENT → EXPIRED | order read projects expiry; inventory ignores elapsed holds; ยังไม่มี persistent sweep และ null deadline แสดงไม่สอดคล้องกับการ cancel/payment | T25 ยังขาด boundary, restart, corrupt/legacy policy และ real DB |
| Vendor holds/reassigns | AVAILABLE หรือ hold หมดเวลา → PAYMENT_HOLD + PENDING_PAYMENT | advisory scope → booth → old application/payments if reclaim; เก็บ matching hold และ cap 15 นาทีด้วยเวลา event/window | T32–33 ยังขาด races/recheck หลังรอ lock, active categories และราคา snapshot |
| Vendor cancel/expiry | unpaid valid hold → CANCELLED/AVAILABLE; overdue → effective PAYMENT_EXPIRED | cancel advisory → application → payments → booth; release predicate ตรง ID; expiry persist เมื่อ reclaim เท่านั้น | T34–35; lock inversion กับ reclaim และ webhook; checked-on-read status ต่างกันระหว่าง legacy/contract |
| Create attempt | own live parent → payment PENDING | advisory → order/application; reuse live PENDING; server amount (order total หรือ booth type ปัจจุบัน) แล้วสร้าง QR string | T36–37 ไม่มี suite; Decimal exact, provider/webhook policy และ overlapping retries ขาด |
| Trusted payment success/failure | PENDING → PAID/FAILED; Visitor order → CONFIRMED + issue; Vendor → PAID_PENDING_REVIEW + RESERVED_PENDING_REVIEW | `handleWebhook` เริ่มล็อก payment ก่อน parent writes; PAID replay early returns, FAILED เฉพาะ pending; success เขียน PAID ก่อน domain gate แล้วอาจ commit โดยไม่ fulfill | T38–40 ขาด; parent snapshots/hold ownership และ deadline ต้องตรวจหลัง locks; ปัจจุบันมีโอกาส deadlock/stale writes, terminal/late outcome ลอย และไม่มี idempotent compensation |
| Organizer open/publish | DRAFT → VENDOR_OPEN/PUBLISHED | ไม่มี write service; visibility อ่าน enum/published_at | T29 missing; C02/C03/C04/C18 ต้องยืนยัน |
| Review | paid pending → CONFIRMED/RESERVED หรือ REJECTED/REFUND_HOLD | ไม่พบ tx/route; ต้องล็อก event/booth/app/payment ตาม graph ที่ตกลงและบันทึก reason/notification | T41–42 รวม rollback และ opposite/repeat review |
| Refund | captured → refund PENDING → COMPLETED; matching REFUND_HOLD → AVAILABLE | มีเพียง model/DTO, ไม่มี state changes | T43–44; ต้องทดสอบ duplicate, incomplete/late capture, refund sum, matched booth, race payout |
| Payout | owned eligible event → sandbox settlement | มี model/unique allocation แต่ไม่มี action | T45 ตรวจ exact net, pending refund, competing settlements, retention C13 |
| Check-in/notifications | ACTIVE → USED once; own unread → read | DB field มี, ไม่มี route/tx; payment notification มีหนึ่ง write path | T46/T48 concurrent scan, wrong event/actor, dedupe และ rollback |

นาฬิกาในหลาย mutation ถูกอ่านก่อนรอ row lock; M4/M5 ควรทดสอบ cut-off หลังได้ lock และกำหนด lock graph เดียวก่อนเพิ่มงาน expiry/settlement. ข้อสรุปเรื่อง deadlock และ data invariants มาจาก source review ไม่ได้ยิงทดสอบเพื่อทำให้เกิดบนฐานข้อมูลใช้งาน.

## Conflict register และข้อเสนอรอเจ้าของยืนยัน

ทุกแถวมีสถานะ **รอเจ้าของ** ณ M0; ยังไม่มีวันอนุมัติหรือ contract/tests ที่ถูกเปลี่ยน. ข้อเสนอด้านล่างยังไม่ถูก apply. ความเสี่ยงเป็นลำดับงานและไม่ใช่คำอนุมัติ policy.

| ID | Rule vs current evidence | Risk | ตัวเลือก / ข้อเสนอ | เอกสารและ tests ที่จะเปลี่ยนเมื่ออนุมัติ |
| --- | --- | --- | --- | --- |
| C01 | Earlier all ACTIVE; contract ที่ `341661a`, favorites router/tests, provider/heart เป็น VISITOR-only | P1 ขยายสิทธิ์โดยไม่ตั้งใจ | คง VISITOR-only เป็น default ที่เสนอหรือขยายโดยอนุมัติ role matrix; guest login CTA ตาม UX | Favorites contract, T15–16 |
| C02 | Earlier VENDOR_OPEN vendor-only; contract list/body และ public-events visibility ปัจจุบันเปิดให้ public, รวม detail/ticket types/booths; favorites มี predicate แยก | P0 อีเวนต์เปิดเผยก่อนเวลา | ยืนยัน matrix สำหรับ guest/Visitor/Vendor/owner และ list/detail/slug/favorites/tickets/booths; เสนอ DRAFT private เสมอ, published CANCELLED เท่านั้น และบังคับ policy ที่ได้รับอนุมัติร่วมกัน | Events/Favorites contract, T13/T15/T18/T27 |
| C03 | booking after publish ไม่ได้ข้อยุติเดิม; ปัจจุบัน VENDOR_OPEN/PUBLISHED, null windows เปิดตาม start, search ใช้ end inclusive ขณะ create ใช้ exclusive; ไม่ filter active category และ category list/profile PATCH ยอมรับ child ขณะที่ signup จำกัด top-level | P1 search กับ booking ให้ผลต่าง | เสนอแยก visibility จาก booking, ยืนยัน PUBLISHED/allowlist ว่าง/active categories และใช้ rule ขอบเวลาเดียวกัน | Vendor booking contract, T27/T32/T35 |
| C04 | master ต้อง back-office provisioning; contract Organizer ACTIVE / no forced password change, schema ไม่มี field, มี seed; ไม่มี Organizer create/write mount | P0 privilege creep | คง back office สำหรับ Organizer + assigned DRAFT; เจ้าของตัดสิน edit/publish และ onboarding/password policy | Auth/Events contract, T10–11/T29 |
| C05 | Forgot/reset backend ทำงานระดับ service tests แต่ frontend ไม่มี route และ SMTP reset URL ต้องชี้ SPA | P1 recovery ใช้ไม่ได้ใน demo | เชื่อม API เดิมด้วย UI ใน M1 ถ้าอนุมัติ หรือบันทึก deferred scope โดยเจ้าของ | Auth/UI, T08/T09 |
| C06 | Current URLs ต่างจาก handoff; `/register` Visitor, vendor `/register/vendor`, `/home` redirect; legacy `/vendor-event` ไม่มี guard | P0 unsafe/incorrect navigation | คง URL ที่ใช้งาน; เจ้าของเลือก retire/redirect/guard legacy route และ recovery URL | Router docs, T10/T49/T54 |
| C07 | Visitor meta page/pageSize/totalItems/totalPages, Organizer page/limit/hasNextPage; UI Organizer ยัง mock | P2 client parse | map แยกตาม endpoint; อย่าปรับ pagination ทั้งระบบ | API/pagination, T23/T28 |
| C08 | Current SOLD_OUT blocked; paid deadline set on new orders but nullable in DB; reads project expiry rather than persist | P0 stuck holds and late fulfillment | คง SOLD_OUT blocked; ยืนยัน reopen policy, legacy null reconciliation และ persisted expiry | Tickets/order contract, T18/T20/T24–25 |
| C09 | `payments/*` มี real rows, placeholder QR, non-prod webhook ขาด fail-closed เมื่อ secret ว่าง, signed event identity/mandatory exact amount & currency ขาด, terminal late writes ไม่มี compensation | P0 finance/entitlement blocker | เสนอจำกัด/ปิด confirmation ที่ M1 เมื่ออนุมัติ จากนั้น internal sandbox แบบ explicit non-prod flag + trusted event dedupe, amount/currency exact, terminal rules และ late/duplicate capture compensation อย่างน้อยสำหรับ M5; ยืนยัน adapter/attempt policy กับเจ้าของ | Payments/webhook contract, T36–40/T44 |
| C10 | One ticket/account/event อยู่ใน service check; refunded/rebook rule ยังเปิดและ unpaid cancel มี state guard | P1 duplicate entitlement | คง rule เดิม; ระบุ used/refunded/rebook ก่อนเพิ่ม refund | Tickets/refund, T19–25/T44 |
| C11 | schema อนุญาตหลาย apps ต่อ vendor/event และ history; physical booth มี current hold pointer | P0 double booking / monopolization | คงหนึ่ง current hold ต่อบูธ; เจ้าของยืนยันหลายบูธ, retry หลัง reject/cancel, ใช้ snapshot ราคา/กลไกป้องกันราคาเปลี่ยน | Booth/application contract, T32–35 |
| C12 | QR detail ใช้ token จาก DB; contract มี check-ins แต่ไม่มี backend, เวลาที่ valid และรูปแบบ scanner ต้องเทียบ | P1 duplicate/unauthorized entry | เสนอ owner-only atomic single use, manual token UI ถ้าอนุมัติ; ยืนยันเวลา/status และ attendee fields | Check-in/QR, T46–47 |
| C13 | Reject→refund→release ใน contract, ไม่มี implementation; payout table มี fee/net/bank fields แต่ policy ไม่ครบ | P0 เงินและสิทธิ์บูธ | ยืนยันคืนเต็ม/partial, fee, ticket refund/event cancel, payout eligibility และ pending refunds; เสนอ sandbox เท่านั้น, block payout เมื่อ refund ยังไม่จบ และ fee 0 เฉพาะอนุมัติ | Payments/refunds/payouts, T41–45 |
| C14 | Markdown contract มีจริง; Analytics เป็น sketches, Contact เป็น mailto, floor-plan image + booth list มีข้อมูล, map coordinates ไม่มี | P2 scope/PII | ใช้ Markdown canonical จนเจ้าของกำหนด; ยืนยัน metrics/minimal list+image, contact/uploads scope | Contract/design, T30/T49/T54 |
| C15 | Handoff authStatus/config versions ต่างกัน; source AuthProvider หนึ่งตัวใช้ memory + deduped refresh และ strict backend reuse | P0 session regression | ใช้ exports/config ปัจจุบัน; ทดสอบ multi-tab/logout race ก่อนเปลี่ยน | Auth/env docs, T05–10/T50 |
| C16 | hosting/SMTP/staging settings ยังไม่ระบุ; server localhost และ cookies Secure/localhost origin config | P1 deployed demo | ยืนยัน hosting, SPA rewrite, TLS/same-site และ demo SMTP; local evidence แยกจาก staging | Deployment runbook, T51–56 |
| C17 | GitHub heads ตรงกับ refs และรวม Nikita ล่าสุด; Gemini SHA/approval และสถานะงานแยกนอก ref ยังไม่ทราบ | P0 base acceptance | ยืนยัน `8835884` หรือระบุ SHA/ref ล่าสุด; review ancestor/diff ก่อนทำ milestone | Checkpoint/Git evidence, T50 ต่อ diff ที่ได้รับผล |
| C18 | Master M3 §11 ระบุ booth zone/type/booth CRUD; API contract §Booths จำกัดการสร้างไว้ back office และห้ามเปิด generic status PATCH | P0 unauthorized inventory change | เสนอ back office provisioning + Organizer owned reads/workflow; เจ้าของตัดสิน field/mutation ที่เหมาะสม; ไม่ expose generic statuses | Events/Booths/Ticket types, T29–31 |
| C19 | `GET /api/vendor/applications` legacy raw unpaginated/stored status ยังมี UI callers; canonical list มี envelope/pagination/effective expiry | P1 inconsistent status and partial data | ย้าย caller ทีละหน้าโดยรักษา fields ที่จำเป็นและตรวจ contract/consumer ก่อน sunsetting legacy API | Applications/UI mapping, T34/T35 |

## ข้อค้นพบและทางเดินต่อ

- **P0** payment confirmation ยังไม่ผ่าน release gate. ให้เจ้าของตัดสินการจำกัด endpoint ใน M1 และทำ business transitions เต็มรูปแบบใน M4–M6. ป้องกัน out-of-order/untrusted events ด้วยกติกาที่อนุมัติและตรวจบน DB จริง.
- **P0** Organizer direct routes เปิด mock UI โดยไม่มี role guard. Backend list/detail มี role/ownership ที่ทดสอบแล้ว จึงควรเพิ่ม frontend guard ใน M1 และใช้ routers เดิมใน M3. Organizer ticket action มี references ที่ไม่ประกาศตาม lint.
- **P0** transaction lock order ไม่สอดคล้องกันข้าม reserve, cancel, reclaim และ payment. ให้ปรับพร้อม persisted expiry ก่อน demo การชำระเงิน. M2 ควรพิสูจน์ booking/cancel real DB ก่อน.
- **P1** category/source/UI, legacy Vendor endpoints และ Organizer mocks ยังสร้าง discrepancy. ใช้ source inventory เพื่อเชื่อมแนวตั้งและทดสอบทีละ flow.
- **P1** ไม่มี browser-role E2E, deployed smoke หรือ production data verification. ผล local smoke ครอบสุขภาพและ empty reads; frontend lint ยัง fail. สรุป dependency และ exact commands อยู่ใน [agent-progress.md](agent-progress.md).

| Milestone | ข้อเสนอปรับตาม M0 / exit evidence |
| --- | --- |
| M1 | ยืนยัน C17/base; แก้ frontend lint และ guard T10, rerun auth/roles T01–12/T50 และทบทวน advisory; จำกัด unsafe payment path เฉพาะที่เจ้าของอนุมัติเป็น T39 negative gating; C05/C06/C15 เฉพาะที่เกี่ยวข้อง |
| M2 | Reuse public/favorites/ticket/order/issuer; C01/C02/C08/C10 ก่อนเปลี่ยน behavior; เพิ่ม real free booking, capacity, same-account, cancellation, QR privacy T13–25/T47 |
| M3 | ใช้ Organizer owned APIs + Vendor profile/products/search เดิม; แก้ data wiring/eligibility และเลือก provisioning policy C03/C04/C18; T26–31/T42 scoped ownership |
| M4 | ใช้ `vendor-applications` เดิม, รวม lock order และ persisted expiry/release, ย้าย legacy consumers ตาม C19; T24–25/T32–35 real concurrent transaction |
| M5 | ใช้ `payments`, `runIdempotent`, `issueTicket` เดิม; close C09/late compensation ขั้นต่ำและ wire Visitor UI หลัง M4; T36–40/T21–25 |
| M6 | Organizer review/refund/release/payout sandbox ตาม C13, owner reads และ notice; T41–45 |
| M7 | Check-in/attendees/notifications/real analytics, remaining mock replacement, T46–49 |
| M8 | Regression, role E2E, accessibility, sanitized env/runbook and approved staging smoke T50–56 |

หยุดที่ M0 checkpoint. งานที่เปลี่ยน behavior เริ่มเมื่อเจ้าของยืนยัน base และ milestone ที่จะเปิด.

## M1 — ผลที่ตรวจเฉพาะส่วนจาก baseline เดิม

ตารางก่อนหน้านี้เก็บหลักฐาน M0 ณ `c0c04b7`; สถานะปัจจุบันของส่วนที่แก้ใน M1 อยู่ด้านล่าง. เจ้าของอนุมัติฐาน `8835884` และ checkpoint `2e198cf`. ผลคำสั่งและสถานะทดสอบปัจจุบันอยู่ใน [agent-progress.md](agent-progress.md); การอนุมัติและ policy ที่รออยู่ใน [agent-decisions.md](agent-decisions.md).

| ขอบเขต | หลัง M1 | Status / evidence |
| --- | --- | --- |
| R22 / Organizer frontend | ครบ 14 routes ภายใต้ `ProtectedRoute` parent role ORGANIZER; guard รอ checking และแสดง session error. Organizer Ticket แสดงข้อมูลตัวอย่างพร้อมระบุว่า actions ยังไม่เปิดใช้ | **Partially implemented** สำหรับ R22 ทั้งหมด; T10 guard ผ่านตามหลักฐาน M1, Organizer data wiring/ownership ของข้อมูลจริงเป็น M3 |
| Legacy `/vendor-event` | VENDOR-only alias ไปที่หน้าค้นหา API จริง; route count ยัง 40 | **Complete and verified** สำหรับ alias และ role gate T10 |
| R03 / Auth & Navbar | ใช้ Web Locks จัดลำดับ login/refresh/logout ใน browser; logout broadcast ข้ามแท็บไม่มี credential; safe returnTo, guest-only Contact Us. Auth backend และ recovery routes คงอยู่ | **Partially implemented** เพราะ forgot/reset UI รอขอบเขต; ดู T05–10 ใน progress |
| R15 / Webhook | `POST /api/payments/webhook` ยังมี 503 route, ไม่มีการเรียก `handleWebhook`; ข้อจำกัดใช้ทุก environment. Vendor detail แสดงสถานะจากใบสมัคร, ตรวจสถานะ/ยกเลิกตามเดิมและงด QR/auto-create payment ที่หน้า | **Complete and verified** เฉพาะ containment T39; R15 sandbox ยัง **Partially implemented**, M4–M5 |
| R23 / Backend dependencies | Scoped overrides ของ transitive dependencies ที่ M0 ตรวจพบคือ `cross-spawn` 7.1.1 และ `effect` 3.22.1; Prisma คง 7.10.1 | **Partially implemented** สำหรับ R23; backend production `npm audit --omit=dev` เหลือ 0 reported, full backend มี tooling findings ตาม progress |
| C01/C02/C03/C04/C08/C10–C14/C18/C19 | กติกาของ Public/Visitor/Vendor/Organizer สำหรับ M2+ ตาม decision log | รอเจ้าของตาม milestone; T13–T56 ส่วนที่อยู่นอก M1 ยังต้องเก็บหลักฐาน |

## M2 — Public และ Visitor หลังอนุมัติ C01/C02/C08/C10

Checkpoint เริ่ม `f5f8807` หลัง M1. หลักฐานในส่วนนี้อัปเดตเฉพาะ route/requirement ที่ได้รับผลใน M2. ผลคำสั่งอยู่ที่ [agent-progress.md](agent-progress.md) และนโยบายอยู่ที่ [agent-decisions.md](agent-decisions.md).

| Requirement | ก่อน M2 | หลัง M2 | Source / API / หลักฐาน | คงค้าง |
| --- | --- | --- | --- | --- |
| R01 Public discovery | Conflicting implementation | Complete and verified ใน scope M2 | `events/public-events*`, `public-event-detail.js`, `app.js`, Events/EventResults/Home. C02 ก่อน query count/pagination; server filters และ `GET /api/event-categories` จาก event_categories; T13/T14 และ Chrome | Organizer edit/publish M3 |
| R04 Favorites | Conflicting implementation | Complete and verified | Favorites router/service/provider/button เดิมและ public subset ใหม่; GET/PUT/DELETE และ Visitor guard, T15/T16. PostgreSQL ยืนยันหนึ่งคู่ต่อผู้ใช้/อีเวนต์และ 204 ซ้ำ; Chrome save/remove, failure recovery และ account switch | — |
| R05 Visitor profile | Partially implemented | Complete and verified เฉพาะ profile read ที่อนุมัติ | `/profile` แสดง authenticated user จาก `GET /api/auth/me`; T17 integration/Chrome ยืนยัน identity และ response redaction | ยังไม่มี contract สำหรับ Visitor profile mutation |
| R06 Ticket types | Conflicting implementation | Complete and verified | `GET /api/events/:eventId/ticket-types`, `public-ticket-types.js`, ticket selector; T18/T20/T25. Visibility ตาม C02; SOLD_OUT ที่บันทึกไว้คงเดิม | — |
| R07 Orders/cancel | Partially implemented | Complete and verified ใน scope M2 | `ticket-orders/*.service.js`, existing routes + Order History/Detail/Select Ticket; T19–T24. Actual rollback, lock races, lost-response retry, stale key, own filtering/cancellation ตรวจแล้ว | Payment fulfillment/refunds M5–M6 |
| R08 My Tickets/QR | Implemented but not verified | Complete and verified ใน scope M2 | Ticket APIs, list/detail และ local QR renderer เดิม; T23/T47 เห็นเฉพาะ owned eligible ticket, no-store, API redaction/log/storage/URL, invalid/used/refunded/cancelled/expired fixtures | Organizer check-in M7 |
| R09 Vendor discovery | Conflicting implementation | Partially implemented | Protected Vendor clients ใช้ authenticated fetch; list/detail/booths ใช้ C02. Existing `bookableForMe` filter เปิด VENDOR_OPEN/PUBLISHED เมื่อผ่าน predicate เดิม. Hidden DRAFT/never-published CANCELLED ใน application creation ตอบ 404 เช่นเดียวกับ event ที่ไม่มี | T27 ครอบเฉพาะ visibility regression; C03/C11 ยังไม่อนุมัติ |
| R15 Payments | Conflicting implementation | Partially implemented | M1 webhook ยังคง 503 ทุก environment; M2 gate การสร้าง Visitor ticket payment ที่ `POST /api/payments`; order status แยกจาก paymentStatus และไม่มี QR ของ payment ใน order DTO | T39 containment ผ่าน; T40/payment sandbox M4–M5 |
| R16 Expiry | Partially implemented | Partially implemented | C08 live pending ก่อน deadline เท่านั้นที่นับ capacity. History/detail คืน EXPIRED สำหรับ overdue/null deadline; countdown refetch เมื่อถึงกำหนดและเมื่อแท็บกลับมา. T25 ยืนยัน row ไม่ถูกเปลี่ยนจากการอ่าน | Persisted worker/restart/reconciliation M4 |
| R22/R23 Role UI/shared infrastructure | Partially implemented | Partially implemented | M1 AuthProvider/Web Locks/guards เดิม, Chrome retest; HTTP no-store role reads, reused idempotency/cookie/UUID. Tests T10/T22/T39/T50/T55 | Auth recovery UI, cross-browser และ release QA M8 |

เพิ่ม mounted endpoint เดียว `GET /api/event-categories` รวมเป็น 46 รายการ. Visibility ใช้กับ 5 เส้นทาง discovery เดิมโดยรักษารูปแบบ 404 สำหรับ resource ที่ผู้เรียกไม่มีสิทธิ์เห็น. Order reads เพิ่ม `paymentStatus` โดยเลือก attempt เดียวกับ `paymentId`; field นี้ไม่มีข้อมูล QR หรือ credential. คงเส้นทาง React เดิมทั้งหมด.

### Transaction evidence

- Booking ได้ advisory key → event row → ticket type row → ตรวจช่วงขาย/สถานะ/ประวัติผู้ใช้และความจุ → สร้าง order/item → issuer ล็อก order ใน transaction เดียว. PostgreSQL suite รอให้สอง transaction ติด event lock จริงก่อนปล่อย และตรวจ order/item/ticket คง 1 ใบสำหรับ same account, last type และ last event-wide seat.
- Cancellation ได้ advisory key → order row → pending/payment rows ตามลำดับ ID → recheck ขอบเวลา/paid status → เปลี่ยน payment/order และเก็บ replay. ทดสอบ same key ชนกัน, different keys, rollback หลังแก้ attempt, capacity release และ late/paid/wrong-owner rejection. ลำดับข้าม reservation/payment เมื่อ pipeline เปิดยังเป็นงาน M4/M5.
- ไม่มี schema หรือ migration ใหม่. Unpaid legacy pending ที่ไม่มี deadline ใช้การฉายสถานะในการอ่านและ fail closed สำหรับการชำระ/ออกตั๋ว/ยกเลิก การทดสอบใช้ fixture เท่านั้น จึงไม่มีการนับหรือแก้ legacy rows บน Neon.

## M3 — Organizer Setup และ Vendor Features

ฐานตรวจคือ M2 documentation checkpoint `f4189367245750a5cbf3ff47b2398d5d357c7c37` รวม implementation `85184f80657546600f1e4739dfbc1eafac796980`. GitHub heads ทั้ง 10 รายการตรงกับ cached refs ก่อนเริ่ม จึงไม่มี diff ใหม่จาก Developer B หรือ ref ของ Gemini ให้ตรวจเพิ่ม. [มติ C03/C04/C11/C18](agent-decisions.md#มติที่เจ้าของอนุมัติสำหรับ-m3) ระบุพฤติกรรมที่ใช้กับ M3.

| Requirement | ก่อน M3 | หลัง M3 | Source, API และหลักฐาน | ขอบเขตที่เหลือ |
| --- | --- | --- | --- | --- |
| R09 Vendor discovery | Partially implemented | Complete and verified สำหรับ C03 | `events/vendor-booking-eligibility.js` ใช้ร่วมใน list/ID/slug/booths และ POST application. ใช้ exact active category, nullable time boundary และ positive booth ก่อน count. Vendor Search ส่ง query, pagination, วันที่, category และจังหวัดให้ Backend. T27 | การรับประกันผลเมื่อธุรกรรมการจองและ payment แข่งกันอยู่ใน M4–M5 |
| R10 Vendor profile/products | Partially implemented | Complete and verified สำหรับ C03 และ M3 | `vendor-profiles`, `vendor-products`, `vendorApi.js`, `vendorShopEdit.jsx`, `vendorProduct.jsx` และ Event Detail shop projection. ใช้ HTTPS URL, scoped product writes, pagination และ private/public projection. T02/T14/T17/T26/T52 | ระดับหมวดย่อยสำหรับการเลือกใหม่ยังใช้เกณฑ์ signup เดิม |
| R11 Booths/applications | Partially implemented | Partially implemented | Vendor / Organizer reads, scoped application detail, status filter, positive booth availability, reapplication ของ unpaid/released fixtures. `public-booths.js` และ `vendor-applications.service.js`. T30/T32–35/T41–42/T52 | M4 persisted expiry, matching release, concurrency และ legacy migration. M6 review/refunds |
| R12 Organizer events | Mock implementation ใน UI และมี list/detail API เดิม | Complete and verified สำหรับ M3 | `organizer-events.{routes,service}.js`, `OrganizerOwnedEvents.jsx`, `OrganizerWorkspace.jsx` และ pages เดิมใช้ profile/owned data. Dashboard ใช้ upcoming query, History กรอง COMPLETED/CANCELLED, inventory/tickets/apps ใช้ scope ผ่าน profile relation. T10/T11/T28–31/T49/T53 | Analytics ใน M7 |
| R13 Organizer provisioning/publication | Conflicting implementation | Complete and verified สำหรับ C04/C18 | Existing seed แสดง back-office pattern, Organizer profile read, dedicated publish action และ UI. Shared idempotency + event row lock; ทดสอบ retry, wrong owner, rollback, concurrent, published visibility และ C03. T29 | Event CRUD, Inventory CRUD และ generic status changes เป็น Out of scope ตามมติเจ้าของ |
| R22/R23 Role UI/shared infrastructure | Partially implemented | Partially implemented | Role guards, AuthProvider, Favorites และ session behavior เดิม, mounted Organizer navigation, no-store reads, payment containment และ isolated runner. T10/T39/T47/T50/T51/T55/T56 | Release-wide E2E, SMTP จริงและ cross-browser verification ใน M8 |

### API inventory ที่เปลี่ยนใน M3

| Method และ path | Auth / scope | Contract |
| --- | --- | --- |
| GET `/api/vendors/:vendorProfileId` | Public สำหรับร้าน ACTIVE ที่มี CONFIRMED application ตรงกับบูธใน public event | 200 shop DTO, 404 VENDOR_NOT_FOUND, 422 invalid ID |
| GET `/api/vendors/:vendorProfileId/products` | Public ใช้กฎเดียวกับ shop profile | Active products เท่านั้น, `meta` เดิมตาม page/pageSize, 404/422 |
| GET `/api/me/organizer-profile` | ACTIVE ORGANIZER จาก user ID | 200 approved non-financial profile, 404 ORGANIZER_PROFILE_NOT_FOUND |
| GET `/api/organizer/events/:eventId/booths` | ACTIVE ORGANIZER เจ้าของงาน | `meta`, zones, boothTypes, storedStatus, currentApplicationId และ deadline. 404 งาน, 422 filter IDs ต่างงาน |
| GET `/api/organizer/events/:eventId/ticket-types` | ACTIVE ORGANIZER เจ้าของงาน | Capacity logic เดียวกับ public, เพิ่ม DRAFT และ storedStatus. 404/422 |
| GET `/api/organizer/events/:eventId/vendor-applications` | ACTIVE ORGANIZER เจ้าของงาน | `meta`, status filter, organizerNote, paymentStatus/refundStatus. 404 event, 422 query |
| POST `/api/organizer/events/:eventId/publish` | ACTIVE ORGANIZER เจ้าของงาน ตรวจซ้ำภายใน transaction/replay | UUID key + strict `{}`; 200 authoritative DTO, 409 in-progress/invalid state, 422 readiness/invalid key และ 404 owner mismatch |

รวม 53 mounted method/path entries จาก 46 ใน M2 ตามวิธีนับเดิมที่รวม `GET /`. เฉพาะ `/api` มี 52 entries. Existing Organizer list ยังคง `pagination: { page, limit, hasNextPage }` และรองรับ `status`, `q`, `upcoming`. Existing public Vendor detail/booths เพิ่ม advisory eligibility และ booths รองรับ `bookableForMe` ของ Vendor โดยไม่เพิ่ม route. Private reads ใช้ no-store. การเริ่มชำระและ webhook คืน 503 และ private payment read คืน `qrPayload: null`. Routes React ทั้ง 40 เส้นทางใช้ URL เดิม. Organizer ทั้ง 14 route ใช้ owner-scoped data หรือสถานะยังไม่เปิดใช้งานในหน้า finance/analytics. `vendorEvent.jsx` และ `vendorEventPreview.jsx` ยังเป็น dev source ที่ไม่มี mounted route/import จาก SPA. `/vendors/:id` ยังเป็นหน้า management ที่มี Vendor guard.

### ความสมบูรณ์ของข้อมูลและขอบเขต M4

- Category replacement ล็อกแถว Vendor Profile ก่อน ตามด้วย category rows แบบ FOR SHARE เรียง ID แล้วเปลี่ยน mappings และ profile ใน transaction เดียว. Tests ตรวจ rollback หลัง write และ category changes ไม่มีผลย้อนหลังกับ application เดิม. Existing active child mapping เก็บไว้ได้ การเพิ่มหมวดย่อยใหม่ใช้เกณฑ์ signup เดิม.
- Publication ล็อก advisory key ตาม user/method/path/key ก่อน event row จากนั้นตรวจ readiness, update และเก็บ response ใน transaction เดียว. Replays ตรวจ actor/ownership ภายใน transaction. Booking ตั๋วใน M2 ใช้ event lock เดียวกัน จึง serialize กับการ publish. Booth application ยังใช้ booth lock เดิมและตรวจ server time อีกครั้งหลังได้ lock. Cross-domain lock order และ release worker ยังเป็นงาน M4.
- Organizer reads แสดง projected status พร้อม stored status. การค้นหา รายการบูธ การจอง และ readiness ของงานตรวจความสัมพันธ์ของประเภทบูธ โซน และใบสมัครที่ถือบูธ เพื่อกันข้อมูลที่ผูกผิดอีเวนต์. Hold ที่จองซ้ำต้องอ้างถึงงานและบูธเดิมและไม่มีหลักฐานชำระ. Refund ที่เสร็จแล้วต้องมีการปล่อย physical booth ก่อนจองใหม่. หลักฐานครอบคลุม static/read behavior และธุรกรรมที่ระบุ. Schema 30 models และ migrations 3 รายการเดิม.
- Vendor application amount ยังอ่านจาก `booth_types.price`. Payment attempt service เดิมอ้างราคานั้นตอนสร้าง attempt ส่วน M3 ปิด initiation. งาน M4/M5 ต้องกำหนด immutable amount snapshot และ lock graph. Legacy `GET /api/vendor/applications` ยังมี caller ใน `vendorReserve.jsx`, `vendorHistory.jsx`, `vendorPayment.jsx` ผ่าน `getVendorApplicationsDetail`. ต้องย้าย raw nested booth/event/payments/refunds และสถานะ projected ไปยัง canonical APIs โดยรักษา UI state กับ C19.

## M4 — Reservation & Expiration

ฐานตรวจคือ M3 checkpoint `542f80e9015d877cd03f9865a67b0de3bfddcd5d` บน `feat/agent-final-integration`. งานระหว่างทำที่กู้มา, implementation commits และคำสั่งพร้อมผลอยู่ใน [agent-progress.md](agent-progress.md#m4--reservation--expiration). หลักเกณฑ์มาจาก D01–D06 และ C19 ใน [agent-decisions.md](agent-decisions.md).

| Requirement | ก่อน M4 | หลัง M4 | หลักฐานและขอบเขต |
| --- | --- | --- | --- |
| R09 / R11 Vendor discovery, hold และ cancellation | Partially implemented | Complete and verified สำหรับ reservation lifecycle ที่อนุมัติใน M4 | การค้นหาและจองใช้เงื่อนไข category/window/price ร่วมกัน. PostgreSQL ตรวจหนึ่ง hold ต่อบูธ, การจองหลายบูธ, stale release, rollback และ idempotency. Chrome ตรวจ canonical history, cancellation, reload และ retry. T27/T30/T32–T35/T52 |
| T18–T25 / T31 Visitor booking | Partially implemented ในส่วน persistent expiry | Complete and verified สำหรับ booking/cancellation/expiration ที่อนุมัติใน M4 | Event lock เดิมคุมความจุทุก Ticket Type. Worker เปลี่ยน PENDING_PAYMENT เป็น EXPIRED พร้อม attempts ที่เข้าเกณฑ์. Real PG ตรวจ free issuance, ความจุ, ownership และ concurrent requests. Chrome ตรวจสถานะหมดเวลา. Paid fulfillment ใน M5 |
| R12 / R13 Organizer scope และ publication | Complete and verified ใน M3 | Complete and verified สำหรับ regression ที่เกี่ยวกับ M4 | Owner-scoped inventory และ publication ยังคงใช้งาน. Real PG ตรวจ publication แข่งกับ reservation บน Event row เดียวกัน. Chrome ตรวจ current hold/ใบสมัครใน inventory. T11/T13/T29/T49/T53 |
| R15 / T36–T40 Payment | Partially implemented | Partially implemented | T39 containment ผ่าน. Expiration ของ attempt ที่ไม่มีหลักฐาน capture ทำได้โดยไม่ปิด parent ที่ยัง live, private GET งด QR. T36–T38/T40 ตรวจเฉพาะ prerequisite ของ M4. Trusted initiation, confirmation และ payment concurrency รอ M5 |
| R16 Expiration และ recovery | Partially implemented | Complete and verified สำหรับ D01–D06 | Worker startup/interval, bounded sweep, retry, restart, graceful stop และรันพร้อมกัน. Real PG ตรวจ persisted state และ rollback/retry. Chrome ตรวจ Vendor/Visitor expiry ผ่าน API และฐานจริง. T25/T35 |
| R14 / R17 / R18 Review, refund และ payout | Partially implemented ในภาพรวม | Out of scope สำหรับการเปิด workflow ใน M4 | T41–T45 ตรวจการคงสถานะเดิมและการกัน REFUND_HOLD/หลักฐานการชำระ. C09/C13 และการเปลี่ยนสถานะการเงินจริงรอ M5/M6 |
| R22 / R23 UI, auth และ test infrastructure | Partially implemented ในภาพรวม | Partially implemented | T47/T50/T51/T52/T53/T55/T56 ผ่านเฉพาะหลักฐาน M4 ที่ระบุใน progress. Release-wide QA อยู่ M8 |

### API, UI และ schema

- API มี 53 mounted method/path entries รวม `GET /` (52 ใต้ `/api`) และ React มี 40 paths เท่า M3. `POST /api/vendor-applications`, `GET /api/me/vendor-applications`, `GET /api/vendor-applications/:id` และ `POST /api/vendor-applications/:id/cancel` ใช้ routes เดิม. DTO Canonical เพิ่ม context ของ event/booth, immutable `amount` และ `reservationExpiresAt`, effective/stored status, `canCancel` และสรุป payment/refund. List คง `data`/`meta` และ event/status filters. Payment read ใช้ `GET /api/payments/:id` แบบ owner-scoped และ `qrPayload: null`. การสร้าง payment และ webhook ยังคืน 503. [API contract](api-contract.md)
- `vendorReserve.jsx`, `vendorHistory.jsx`, `vendorPayment.jsx` และ `reserveAndPayment/venderEventDetail.jsx` ใช้ canonical endpoints ผ่าน clients เดิม. เก็บ key พร้อม payload สำหรับ lost-response retry ใน session storage และอ่าน detail ใหม่หลัง replay. Chrome gateway ตรวจการเรียก API ของ browser. Legacy `GET /api/vendor/applications` ยังคืน raw array ที่จำกัดเจ้าของ พร้อม `Cache-Control: no-store`, `Deprecation` และ successor `Link`. Scanned runtime callers ของ legacy endpoint เป็น 0 รายการ.
- Prisma มี 31 models และ 4 migrations. Migration `20261206021500_reservation_integrity` เพิ่ม immutable `amount_snapshot` และ `reservation_expires_at`, trigger, สี่ candidate indexes และ `reservation_exceptions`. Fresh deploy และ populated M3 upgrade รักษา IDs/FKs และ historical records. Legacy ที่ไม่มี snapshot คืน null. [DBML](database/eventhub-schema.dbml)
- Lock sequence ใช้ advisory key → Event → Vendor Profile/category → inventory → Application/Order → Payment. ล็อกและอ่านเวลาซ้ำก่อน write. Release ใช้ matching Event/Booth/Application/deadline + unpaid evidence และตรวจ row count. Worker ที่เจอหลักฐานขัดกันบันทึก exception แล้วคง business records เดิม. [Lock graph และ runbook](reservation-architecture.md)

### Test IDs เพิ่มเติมของ M4

| ID | Test evidence | ผลหลังตรวจ |
| --- | --- | --- |
| M4-SNAPSHOT | เปลี่ยนราคาประเภทบูธหลังจอง, เปรียบเทียบ list/detail/legacy/Organizer และ rebook, ตรวจ Decimal กับ trigger | Complete and verified |
| M4-LEGACY | Deadline ว่าง, issued entitlement, provider reference, ผิด event/booth/ผู้จ่าย และ unknown amount. Filtered list และ detail คืนสถานะเดียวกันโดยซ่อน attempt ที่ผูกผิดผู้จ่าย | Complete and verified สำหรับ fixture scope |
| M4-REASSIGN | ยกเลิก/หมดอายุของใบสมัครเก่าหลังมี holder ใหม่, contender พร้อม worker; ตรวจ row และ deadline | Complete and verified |
| M4-RESTART | หยุด worker, เลื่อนเวลาถึง deadline และเริ่มใหม่จาก persisted state | Complete and verified |
| M4-MULTIWORKER | สอง worker พร้อมกัน, no overlap ใน instance, bounded batch, failure deferral และ retry ทั้ง transaction | Complete and verified |
| M4-DRIVER | เก็บ stack ของคำเตือน `pg` และตรวจ integrity ด้วย real PostgreSQL | Complete and verified สำหรับการสืบสาเหตุและ regression. Compatibility กับ pg 9 ยังไม่ได้ทดสอบ |
| M4-UPGRADE | Fresh install และอัปเกรด M3 ที่ใส่ legacy data, ตรวจ indexes/trigger/FKs และ Prisma diff | Complete and verified บน loopback PostgreSQL |

## M5 — Shared Payment Sandbox

ฐานตรวจคือ M4 `bbf822674397c0052bfd102a7aae42ee22843674` บน `feat/agent-final-integration`. อ่าน GitHub refs ทั้ง 10 แล้วตรงกับ cached refs. [มติ P01–P08](agent-decisions.md#มติที่เจ้าของอนุมัติสำหรับ-m5) และ [รายละเอียดผลทดสอบ](agent-progress.md#m5--shared-payment-sandbox)

| Requirement / Test IDs | จาก M4 ถึง M5 | หลักฐานและขอบเขต |
| --- | --- | --- |
| R15 / T36 Shared initiation และ reads | Partially implemented → Complete and verified ใน sandbox scope | Exact Decimal/satang, parent locks, single active attempt, shared replay และ QR privacy ผ่าน real PG/Chrome. Default, malformed setting, production และ wrong-cluster guards ผ่าน HTTP/config tests |
| R15 / T37–T40 Trusted capture และ fulfillment | Partially implemented → Complete and verified ใน sandbox scope | T37/T39 ตรวจ signed raw HTTP และ event/capture dedupe; T38 ตรวจ Visitor ticket; T40 ตรวจ lock wait ถึง deadline, cancellation, multiple captures, สอง worker และ rollback. Chrome ตรวจ Visitor/Organizer/Vendor outcomes และ operator CLI |
| R16 / T24–T25, T35 Expiry compatibility | Complete and verified ใน M4 → Complete and verified ใน M5 scope | Worker M4 defer ระหว่าง durable capture รอ processing และกลับมา expire หลัง compensation. เก็บ terminal state และ newer booth assignment. M2/M4 regressions และ M5 late Visitor/Vendor |
| R17 / T43–T44 Limited compensation | Partially implemented → Partially implemented | P08 ผ่านสำหรับ late, cancelled, expired และ excess captures. Worker ส่ง Refund identity เดิม, รับ trusted completion และคงสิทธิ์ของ capture แรก. General refund และ release after review ยัง M6 |
| R14 / T41–T42 Organizer review | Out of scope ของ M5 | Organizer inventory แสดง RESERVED_PENDING_REVIEW และใบสมัครเดิม. Approve/reject อยู่ใน M6 |
| R18 / T45 Settlement | Out of scope ของ M5 | ไม่มีการเปลี่ยน payout/fee policy. C13 ส่วนนี้ยังรอเจ้าของ |
| T47–T56 QR/role/release | Partially implemented ในภาพรวม | Real browser ครอบคลุม payer scope, separate admission/test QR, status polling, mobile focus และ service regression. Worker เขียน PAYMENT/REFUND notifications ตาม committed outcomes; notification center และ release-wide QA อยู่ M7–M8 |

### Mounted contracts และ runtime consumers

| Method/path | Scope / behavior | Status |
| --- | --- | --- |
| `POST /api/payments` | Owner ACTIVE VISITOR/VENDOR, XOR parent, UUID key, 200/201/202, 503 ใน disabled config. `payments.service.js` ใช้ shared idempotency และ locks ของ M4 | Complete and verified สำหรับ internal sandbox |
| `POST /api/payments/webhook` | HMAC raw bytes, provider/timestamp/size/strict envelope, durable acceptance 202. ไม่มี browser mutation สำหรับสถานะชำระ | Complete and verified สำหรับ internal sandbox |
| `GET /api/payments/:paymentId` | Payer ของ parent หรือ owning Organizer. No-store. QR เฉพาะ live payer. แยก fulfillment จาก receipt และ refund | Complete and verified |
| `GET /api/refunds/:refundId` | Payer ของ parent หรือ owning Organizer. No-store. รายละเอียด refund ตามสิทธิ์ | Complete and verified สำหรับ read |

54 mounted method/path entries รวม `GET /`. React คง 40 เส้นทาง. `orders.jsx` และ Vendor canonicals ใช้ `SandboxPayment.jsx` และ `paymentApi.js`. Browser ตรวจว่าไม่มี calls ไปยัง legacy vendor list หรือ webhook จากหน้า checkout. My Tickets ยังคง scoped QR และไม่ใช้ storage สำหรับ private QR. Prisma มี 35 models และ 6 migrations. DBML บันทึก provider intents, events, receipts และ Refund effect จากหลักฐานที่ยืนยันแล้ว. [API contract](api-contract.md) · [Payment architecture](payment-architecture.md) · [DBML](database/eventhub-schema.dbml)

| Supplemental IDs | หลักฐาน |
| --- | --- |
| M5-PROVIDER / M5-CONFIG / M5-SIGNATURE | HTTP tests ตรวจ raw exact bytes, body size, wrong secret, malformed/unsupported event, role และ fail-closed. Demo smoke และ Chrome operator CLI ตรวจ isolated runtime |
| M5-EXACT-AMOUNT / M5-ATTEMPT | Real PG ตรวจ 12.34 → 1234 satang, one-satang mismatch, USD, legacy isolation, 2 concurrent requests และ expired/failed attempt replacement |
| M5-EVENT-DEDUPE / M5-CAPTURE-DEDUPE | Authenticated replay เดิม, signed content conflict, same capture ต่าง event และ 2 captures ต่าง attempt จำลองให้ entitlement เดียว |
| M5-TICKET-FULFILLMENT / M5-VENDOR-FULFILLMENT | PG และ Chrome ยืนยัน ticket, matching booth, notification และ purchase isolation |
| M5-LATE-CAPTURE / M5-COMPENSATION | Exact deadline, capture before/read after deadline, cancelled parent, late Vendor หลัง reassignment และ refund exact amount |
| M5-RECOVERY / M5-MULTIWORKER / M5-CONCURRENCY / M5-ROLLBACK | Injected ticket/Vendor notification/refund submission failures, startup recovery, durable receipt และ rollback ผ่าน independent PostgreSQL connections |
| M5-UPGRADE / M5-DRIVER | Fresh/populated migration verified, catalog checks และ reproducible Prisma adapter trace. pg 9 compatibility ยังไม่ตรวจ |

Payment status reads และ QR privacy ตามที่ M5 authorization เพิ่มเป็นหลักฐานประกอบ T36, T39, T47 และ M5-ATTEMPT. ใช้ความหมาย T37 เรื่อง trusted event ตาม Master Specification. [คำสั่งและผล](agent-progress.md#m5--shared-payment-sandbox)

## M6 — Approval, refund and payout

M6 started at the accepted M5 checkpoint `f23d8acc79331f2ae85d53741e379ed11683d217`. The approved F01–F08 specification supersedes the historical C13 proposals for the approved scope. The participation, capacity, role, publication and M5 security rules remain applicable.

| Requirement and evidence | Classification and result | Boundary |
| --- | --- | --- |
| F01–F02 / T11, T41, T42, M6-APPROVE, M6-REJECT, M6-REVIEW-RACE | Complete and verified for M6. Real PostgreSQL and Chrome cover ACTIVE ownership, exact capture and hold, one effective review, rollback, authoritative time after lock wait and request replay. | Rejection requires enabled sandbox. Rejected paid Vendor stays assigned until trusted matching release. |
| F03–F04 / T43–T44, M6-REFUND, M6-MATCHING-RELEASE, M6-ROLLBACK | Complete and verified for M6. Real PostgreSQL and Chrome cover original capture and exact amount, refund failure, rollback after provider completion, recovery, stale-assignment protection and rebooking. | Unsupported, contradictory or permanently stale effects remain reconciliation. |
| F05 / T47 and T51, M6-ADMISSION-BLOCK, M6-TICKET-REFUND | Complete and verified for M6. PostgreSQL and Chrome demonstrate QR redaction and retained ticket history. PostgreSQL covers failure, C10, free and used cases. | T46 implementation and its C12 check-in window are M7. |
| F06 / T13, M6-EVENT-CANCEL, M6-CANCEL-RECOVERY | Complete and verified for M6. PostgreSQL and Chrome exercise committed cancelled gate, published visibility, resumed cascade and refunds. PostgreSQL covers capture versus cancellation, free/used history and matching paid/unpaid Vendor treatment. | Claimed/final settlements and contradictory cases require reconciliation. |
| F07–F08 / T45, M6-SAME-PAYMENT-CAPTURES, M6-CAPTURE-ACCOUNTING, M6-SETTLEMENT-RACE, M6-PAYOUT, M6-PAYOUT-RECOVERY, M6-PAYOUT-IMMUTABLE, M6-ADJUSTMENT | Complete and verified for M6. PostgreSQL and Chrome verify exact batch amounts, compensation, unique capture allocations, failure and restart recovery, zero net and immutable payout. The HTTP suite covers the HMAC payout envelope. | Capture fixture interpretation, test-only provider and open adjustment policy are explicit. |
| T49, T52, T53, M6-FINANCIAL-OWNERSHIP | Complete and verified for M6. Organizer review, Vendor/account histories and Organizer financial pages use real private APIs. Chrome tests approval/rejection, account switch, payout detail and pagination. | General analytics and attendee UI remain outside M6. |
| T48 | Partially implemented. Financial notification writes and deduplication exercised in PostgreSQL. | Notification center/list/read counts and release behavior remain M7. |
| T50, T55–56, M6-UPGRADE, M6-DRIVER, M6-ENVIRONMENT | Complete and verified for M6. Applicable regression, fresh and populated upgrade, PostgreSQL lock waits, sandbox guard and Chrome evidence are recorded in progress. | Chrome is the browser verified here. The pg adapter warning reproduces. |

Six new mounted method/path entries bring the count to 60 including GET /. Read and write scopes use the existing auth middleware. Router additions are approve/reject, Organizer payments/refunds/payouts lists and payout detail. Organizer financial APIs redact payer-only QR. Back-office CLI is the only new cancellation/ticket-refund/payout execution entry point outside the trusted webhook/recovery lane. Frontend React routes remain 40; payout detail is a reloadable query on the existing payouts route. Prisma has 39 models and eight migrations.

[Checkpoint and actual test results](agent-progress.md#m6--approval-refund--payout) · [Migration, lock graph and handoff](financial-settlement-architecture.md)

## M7 — Final feature inventory

M7 started at accepted M6 documentation `1e3668f` and implementation `7f76f03`. The ten remote heads matched the existing refs in the preflight read. See [actual commands and checkpoints](agent-progress.md#m7--check-in--supporting-features) and [operational evidence](booking-incident-ops-ticket-booking-001.md).

| Decision | Classification in isolated scope | Contract and implementation |
| --- | --- | --- |
| S01 Admission window | Complete and verified | `admission-eligibility.js` distinguishes Visitor QR display and exact PUBLISHED/ONGOING door time. PostgreSQL lock-wait tests move the clock beyond the exclusive cutoff. |
| S02 Atomic check-in | Complete and verified | `check-ins.service.js` and Organizer router enforce owner/event/QR and current entitlement. Stable check-in time and refund/cancellation interactions exercised against actual PostgreSQL. |
| S03 Scanner | Complete and verified on isolated Chrome | `CheckInPanel.jsx` uses native detection or bundled lazy jsQR, explicit controls and manual fallback. The real local decoder received synthetic camera media. Deployed physical-camera coverage is RB10. |
| S04 Attendees | Complete and verified | `attendees.service.js` and `AttendeeList.jsx` provide scoped search, filters, counts, stable pages and minimal data. Unverified paid entitlement cannot inflate valid admission counts. |
| S05 Notifications | Complete and verified | `notifications.routes.js`, `notifications.service.js`, reservation transitions, existing M6 producers, `NotificationsProvider.jsx` and `NotificationCenter.jsx`. Owner scope, account-wide unread count, deduplication, first read and transaction rollback verified. |
| S06 Analytics | Complete and verified | `organizer-analytics.service.js` reuses M4 inventory and M6 settlement with daily Bangkok buckets. Existing Organizer analytics workspace and dashboard links consume real reads and preserve failure/empty states. |
| S07 Supporting features | Complete and verified in approved routes | Real Floor Plan and fallback, Guest Contact mailto, filters, navigation, history and canonical pagination. Legacy mock prototypes are outside the mounted React routes. |
| S08 Password recovery | Complete and verified on isolated TLS/Chrome | Existing recovery APIs return 200. The two new frontend routes clear the fragment and hold the token in memory. Reset revokes sessions and requires fresh login. External deliverability and deployed cookies remain RB12. |

Mounted inventory is 66 explicit method/path entries including `GET /`. M7 adds the six entries below and reuses both password endpoints. React defines 42 paths. The 40 paths inventoried in the M6 baseline are retained, and the only additions are `/forgot-password` and `/reset-password`. `backend/src/app.js` and its mounted routers define the API inventory, and `frontend/index.js` contains the complete React paths. The Prisma inventory remains 39 models and eight unchanged migrations. [API Contract](api-contract.md)

| New method/path | Scope |
| --- | --- |
| GET `/api/ticket-orders/recovery` | ACTIVE Visitor, owned original key and current history |
| POST `/api/organizer/events/:eventId/check-ins` | ACTIVE Organizer, exact owned Event and admission QR |
| GET `/api/organizer/events/:eventId/attendees` | ACTIVE Organizer, minimal owned event roster |
| GET `/api/organizer/events/:eventId/analytics` | ACTIVE Organizer, owned event inventory, attendance and verified finances |
| GET `/api/me/notifications` | All ACTIVE roles, own list and account unread count |
| PATCH `/api/me/notifications/:notificationId` | All ACTIVE roles, own first-read timestamp |

### R01–R24 at the M7 boundary

| Requirement | Classification and verified scope |
| --- | --- |
| R01 Public discovery | Complete and verified in isolated PostgreSQL and M2 Chrome. |
| R02 Registration and OTP | Complete and verified in Auth backend integration and existing registration UI scope. External OTP and resend delivery remain RB12. |
| R03 Authentication and reset | Complete and verified in auth/M2 and isolated TLS M7 Chrome. Deployed session/cookie checks remain RB08/RB12. |
| R04 Favorites | Complete and verified for approved roles in M2 API and Chrome. |
| R05 Profile | Complete and verified for own profile in M2 and M3. |
| R06 Ticket types | Complete and verified for public sales reads in M2 and M7. |
| R07 Orders and recovery | Complete and verified in M2–M7 isolated runs. The original owner incident remains RB02 and target recovery remains RB03. |
| R08 Tickets and privacy | Complete and verified in isolated M2/M6/M7 including authorized QR and denied admission. |
| R09 Vendor discovery and eligibility | Complete and verified in M3/M4 across private eligibility and public visibility. |
| R10 Vendor profile, categories and products | Complete and verified in M3 with owner scope and actual writes. |
| R11 Booths, applications and history | Complete and verified in M3–M6 including exact hold and release. |
| R12 Organizer owned workspace | Complete and verified in M3–M7 with ownership and role guards. |
| R13 Provisioning and publication | Complete and verified for back-office provisioning and approved publication. Organizer Event/Inventory CRUD stays out of scope. |
| R14 Application review | Complete and verified in M6 regression, including captured payment, owner, rejection reason and exact booth. |
| R15 Payments | Complete and verified for isolated trusted Sandbox, disabled configuration and existing fail-closed restrictions. Hosted demo requires RB07. |
| R16 Reservation and payment expiry | Complete and verified in isolated M4–M6 and notice wiring in M7. Review Branch worker remains RB06. |
| R17 Refunds | Complete and verified for approved isolated trusted refunds, including M7 admission interaction. |
| R18 Settlement and payouts | Complete and verified for isolated capture accounting, payout and adjustments. |
| R19 QR check-in and attendees | Complete and verified in real PostgreSQL and Chrome with simulated media. Actual deployed camera remains RB10. |
| R20 Notifications | Complete and verified in M7 for ACTIVE roles and audited producers. |
| R21 Analytics and history | Complete and verified for actual owned data and private Visitor/Vendor histories. |
| R22 Shared UX and role guards | Complete and verified in applicable Chrome and fixture scope. Browser/platform and full accessibility coverage remain RB13. |
| R23 Contract, idempotency and persistence | Complete and verified in applicable unit/HTTP, isolated PG and browser runs. |
| R24 Deployment and demonstration | Partially implemented. Local fixtures and handoff verified. RB01–RB14 remain release-blocking pending actual target verification and separate approval. |

### Original and supplemental test mapping

| Original test IDs | M7 and retained verification |
| --- | --- |
| T05–T09 | M7-PASSWORD-RECOVERY, M7-RESET-TOKEN-PRIVACY. Auth integration, fresh login, invalid/used/expired reset, original session revocation and Chrome multi-tab regression. |
| T10–T13 | M7-ACCOUNT-ISOLATION, M7-CANCEL-RACE. Wrong role, inactive account, owner/Event isolation, invalid credential, private responses and public cancellation regression. |
| T18–T25 | M7-BOOKING-INCIDENT, M7-BOOKING-RECOVERY, M7-LOST-RESPONSE, M7-IDEMPOTENCY. Authoritative recovery with no duplicate Order, Ticket, attempt or new deadline. |
| T32–T45 | M7-WORKER-REGRESSION, M7-REFUND-RACE, M7-FINANCIAL-AGGREGATES. M4–M6 concurrency, HMAC, expiry, cancellation, payout, immutable capture accounting and adjustment evidence. |
| T46–T47 | M7-ADMISSION-WINDOW, M7-CHECK-IN, M7-DOUBLE-SCAN, M7-QR-PRIVACY, M7-CAMERA, M7-MANUAL-ENTRY, M7-ATTENDEES. Lock waits, persisted usage, local decoding, failure/duplicate paths and minimal roster. |
| T48 | M7-NOTIFICATION-LIST, M7-NOTIFICATION-READ, M7-NOTIFICATION-DEDUPE. All role scopes, rollback, durable notices and first-read persistence. |
| T49 | M7-ANALYTICS, M7-MOCK-CLEANUP. Exact real aggregate definitions and Thai role UI on owned data. |
| T50–T53 | Final isolated regression and Chrome journeys. Actual deployed and owner-manual acceptance remains RB09. |
| T54–T55 | M7-ENVIRONMENT, M7-MIGRATION-COMPATIBILITY, M7-UPGRADE. Fresh/populated isolated database and zero drift. Actual deployment remains RB01/RB04/RB08. |
| T56 | M7-ACCESSIBILITY, M7-DRIVER. Isolated Chrome mobile/keyboard and dependency and adapter evidence. Release-wide checks stay RB13. |

### Full M7 route inventory

Express method/path entries were enumerated from the mounted app stack with service doubles. A path below is relative to its mount prefix.

| Mount prefix | Methods and paths |
| --- | --- |
| App root | `GET /`, `GET /api/health`, `GET /api/health/db`, `GET /api/vendor-categories`, `GET /api/event-categories`, `POST /api/payments/webhook` |
| `/api` | `GET /vendors/:vendorProfileId`, `GET /vendors/:vendorProfileId/products`, `GET /me/vendor-profile`, `PATCH /me/vendor-profile`, `GET /me/tickets`, `GET /tickets/:ticketId` |
| `/api/me/vendor-products` | `GET /`, `POST /`, `GET /:productId`, `PATCH /:productId`, `DELETE /:productId` |
| `/api/vendor/applications` | `GET /` |
| `/api/vendor-applications` | `POST /`, `GET /:applicationId`, `POST /:applicationId/approve`, `POST /:applicationId/reject`, `POST /:applicationId/cancel` |
| `/api/me/vendor-applications` | `GET /` |
| `/api/payments` | `POST /`, `GET /:paymentId` |
| `/api/refunds` | `GET /:refundId` |
| `/api/events` | `GET /`, `GET /:eventId/ticket-types`, `GET /:eventId/booths`, `GET /by-slug/:slug`, `GET /:eventId` |
| `/api/me/favorites` | `GET /`, `PUT /:eventId`, `DELETE /:eventId` |
| `/api/ticket-orders` | `POST /`, `GET /recovery`, `GET /:orderId`, `POST /:orderId/cancel` |
| `/api/me/ticket-orders` | `GET /` |
| `/api/me/notifications` | `GET /`, `PATCH /:notificationId` |
| `/api/auth` | `POST /register/visitor`, `POST /register/vendor`, `POST /verify-email`, `POST /login`, `GET /me`, `POST /refresh`, `POST /logout`, `POST /resend-verification-otp`, `POST /forgot-password`, `POST /reset-password` |
| `/api/organizer` | `GET /events`, `GET /events/:eventId`, `GET /events/:eventId/booths`, `GET /events/:eventId/ticket-types`, `GET /events/:eventId/vendor-applications`, `GET /events/:eventId/payments`, `GET /events/:eventId/refunds`, `GET /events/:eventId/payouts`, `GET /events/:eventId/payouts/:payoutId`, `GET /events/:eventId/attendees`, `POST /events/:eventId/check-ins`, `GET /events/:eventId/analytics`, `POST /events/:eventId/publish` |
| `/api/me/organizer-profile` | `GET /` |

| React area | Paths |
| --- | --- |
| Public/auth/fallback | `/`, `/home`, `/about`, `/events`, `/events/:slug`, `/register`, `/register/vendor`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/403`, `*` |
| Visitor/shared | `/profile`, `/events/:slug/tickets`, `/favorites`, `/orders`, `/orders/:orderId`, `/my-tickets`, `/my-tickets/:ticketId` |
| Vendor | `/vendor-event` redirect, `/vendor-search-event`, `/vendor/events/:slug`, `/vendors/:id`, `/vendors/:id/edit`, `/vendors/:id/reservation`, `/vendors/:id/history`, `/vendors/:id/payment` |
| Organizer | `/organizer/dashboard/:id`, `/organizer/events/:id`, `/organizer/history/:id`, `/organizer/profile/:id` |
| Organizer event workspace | `/organizer/event/details/:id`, `/organizer/event/details/booths/:id`, `/organizer/event/details/vendors/:id`, `/organizer/event/details/tickets/:id`, `/organizer/event/details/payments/:id`, `/organizer/event/details/payments/payments/:id`, `/organizer/event/details/payments/payouts/:id`, `/organizer/event/details/payments/refunds/:id`, `/organizer/event/details/map/:id`, `/organizer/event/details/analytics/:id` |

## M8 release audit

Local implementation `7a4c6f9` continues the M7 feature freeze. M8 adds one health readiness route for 67 mounted API entries including GET /. React remains at 42 paths, Prisma 39 models and 8 migrations. No historical migration or M7 transaction policy was altered. The schema guard prevents older live targets from accepting incompatible writes, while the local synthetic regression still exercises the full business flows. [Release evidence](release-report.md)

| Requirements | M8 coverage and classification |
| --- | --- |
| R01, R04–R06, R09–R13, R22 | Complete and verified for isolated feature scope. Chrome regression and real PostgreSQL cover public views, role navigation, inventory, profiles and ownership. Target datasources, browser/device and accessibility checks remain RB09/RB11/RB13. |
| R02–R03 | Complete and verified in approved isolated scope. Auth tests and M7 SMTP fixture passed. Production configuration passed isolated HTTPS cookie, Origin, rotation and logout checks. External OTP/reset and deployed cookies remain RB08/RB12. |
| R07–R08 | Complete and verified in isolated scope, including history, scoped recovery, one Order/entitlement and admission privacy. Actual source/schema incompatibility confirmed read-only. Target booking and formal incident closure remain RB01–RB03. |
| R14–R18 | Complete and verified for local simulated M6 scope. Existing HMAC, exact per-capture amounts, idempotency and compensation passed regression. Hosted operator/security and target lifecycle await RB06/RB07/RB09. |
| R19–R21 | Complete and verified in isolated scope. M7 Chrome and PostgreSQL cover atomic admission, owner-scoped reads, notifications and analytics. Physical camera and deployed evidence remain RB09/RB10. |
| R23 | Complete and verified locally. Adds guarded startup, code/config checks, HTTPS smoke and synthetic upgrade/restore. Live checks are read-only and prove the old database cannot accept incompatible traffic. |
| R24 | Partially implemented. Operational plan, target prerequisites and manual acceptance instructions prepared. Actual named target, rollout, hosted Sandbox, RC, acceptance and final release are blocked by open RB gates. |

| Original test IDs and NFRs | M8 evidence IDs and remaining limitations |
| --- | --- |
| T01–T12 | M8-RUNTIME-CONFIG, M8-HTTPS-SESSION. Existing auth/JWT/refresh/role regressions intact. External mail and target sessions remain open. |
| T13–T35 | M8-BOOKING-NEON, M8-BOOKING-REGRESSION, M8-WORKERS. Public/role Chrome, database compatibility and reservation tests. No persistent booking writes. |
| T36–T45 | M8-SANDBOX-PRODUCTION-ISOLATION. Local simulated money, trusted events, admission suspension and reconciliation preserved. Hosted trusted testing is gated. |
| T46–T49 | M8-CHROME-ROLE-REGRESSION, M8-RUNTIME-MOCKS. Actual isolated decoder and APIs, production-ready target evidence remains open. |
| T50–T53 | M8-ISOLATED-REGRESSION, M8-RELEASE-BUILD. 309 ordinary, 122 real PostgreSQL and 66 Chrome groups. Target and owner acceptance remain separate. |
| T54–T56 and applicable NFRs | M8-READINESS, M8-OLD-SCHEMA, M8-BACKUP-RESTORE, M8-DEPENDENCIES, M8-DRIVER. Compatibility and secure operational prerequisites validated locally and diagnosed read-only on actual Neon. Final browser/device, accessibility, real SMTP, physical camera, target performance, RB14 and pg 9 are unverified. |

The original T01–T56 definitions and earlier evidence sets are retained. [Release gates and owners](release-readiness.md)

### M8 zero-cost deployment slice

Implementation `ee21a32` adds the production static frontend mount and Render Free template. The same Express process serves React and mounted APIs. The HTTP contract and 67 API entries, 42 React routes, migration inventory and financial trust boundaries remain unchanged. Targeted tests covered HTML fallback, stale assets, API JSON failures, readiness request budgeting, the Render origin and auth/HMAC isolation. Production Chromium from built assets on isolated HTTPS/PostgreSQL verified relative Events/session requests without using the former local API fallback. RB07 remains gated on the separately proposed hosted financial profile. RB08/RB12/RB13 still require real Render/cold-start/SMTP/browser/physical QR evidence. [Verification and exact approval package](release-report.md)

### M8 E06 Hosted Sandbox slice

Implementation `14c95c2` covers R14–R18 and the R24 Hosted Sandbox requirements in isolated PostgreSQL. The Mac CLI and owner tool use PostgreSQL with identity verification and dedicated roles. The existing mounted HTTP inventory stays at 67. Payment start and scoped reads retain their contracts. Hosted webhook requests return 503. Trusted signed command processing, capture accounting, simulated payout, ticket check-in and recovery passed with real PostgreSQL grants. Actual named cloud targets, permitted sending and RB07 target verification are pending. [E06 evidence](agent-progress.md#m8-e06-hosted-sandbox-local-checkpoint)
