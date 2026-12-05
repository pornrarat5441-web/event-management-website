# EVENTHUB — TECHNICAL HANDOFF REPORT

**Last updated: 5 December 2026**

## 1. จุดประสงค์ของการส่งต่องาน

รายงานฉบับนี้เป็นการอัปเดตสถานะจากแชตย่อยกลับมายังแชตหลักของโปรเจกต์ EventHub หลังจาก Developer A พัฒนาระบบ Visitor Ticket และ Order Management และรวมงานกับ Developer B เรียบร้อยแล้ว

ขอให้แชตหลักรับช่วงต่อในฐานะ Technical Lead และช่วยวางแผนพัฒนาระบบที่เหลือจนสามารถใช้งานได้จริง โดยไม่เริ่ม Architecture ใหม่หรือสร้าง API ที่มีอยู่แล้วซ้ำ

สมาชิกในทีมมี 2 คน:

- Developer A: ฉัน
- Developer B: นิหน่อย

เดิมแบ่งงานตาม Role โดยฉันรับผิดชอบ Authentication, Shared Infrastructure, Public และ Visitor ส่วนนิหน่อยรับผิดชอบ Vendor และ Organizer

หลัง Merge มีแผนปรับการแบ่งงานใหม่เป็นฉันรับผิดชอบ Backend และนิหน่อยรับผิดชอบ Frontend รวมถึงการเปลี่ยน Mock Data ไปใช้ API จริง โดยต้องตรวจ Repository ก่อนกำหนดขอบเขตสุดท้าย

## 2. Technology Stack ปัจจุบัน

### Frontend

- React + JavaScript
- React Router
- Tailwind CSS
- Vite
- ESLint
- Entry point: frontend/index.js
- ใช้ createElement ในการกำหนด Routes
- Development URL: http://localhost:5173

### Backend

- Node.js
- Express
- Prisma ORM
- Prisma Migrate
- Neon PostgreSQL
- Zod
- bcrypt
- jsonwebtoken
- cookie-parser
- cors
- helmet
- express-rate-limit
- nodemailer
- Vitest
- ESLint
- Development URL: http://localhost:3000

Repository อยู่ที่:

`~/Desktop/event-management-website`

ใช้ Git และ GitHub ทำงานร่วมกัน

ปัจจุบันใช้ฐานข้อมูล Neon สำหรับ Development แล้ว ไม่ต้องเปลี่ยนกลับไปใช้ Local PostgreSQL

## 3. Git และ Merge Status

Developer A พัฒนา Ticket Booking, My Tickets, Order History และ Cancellation บน main

Commit ของ Developer A:

`a6e9b04 feat: complete visitor ticket booking and order management`

มีการ Stage เฉพาะไฟล์งานของ Developer A จำนวน 25 ไฟล์ แบ่งเป็น Backend 12 ไฟล์ และ Frontend 13 ไฟล์

ไม่นำการแก้ไข Comment ใน organizer-events.service.js เข้า Commit

Developer B รวมงานผ่าน Branch:

`mainAndorganizerMangement`

Developer B ได้ Merge งานกลับเข้า main เรียบร้อยแล้ว

Git History ล่าสุด:

```
5624085 (HEAD -> main, origin/main, origin/HEAD) Merge branch 'mainAndorganizerMangement'
4374119 (origin/mainAndorganizerMangement) able searchpage 2
f8cdbc6 able the search page
a6e9b04 feat: complete visitor ticket booking and order management
88e549e fixing vendor auth bugs
```

Developer A ได้รัน git pull --ff-only origin main สำเร็จแล้ว

สถานะล่าสุด:

```
## main...origin/main
```

Working Tree สะอาด และ Local main ตรงกับ origin/main

ผลเปรียบเทียบ origin/main กับ origin/mainAndorganizerMangement คือ 2 0 ซึ่งหมายความว่าไม่มี Commit ของ Integration Branch ที่ยังไม่ได้รวมเข้า main

ไม่จำเป็นต้อง Merge หรือ Pull Commit ชุดเดิมซ้ำอีก

ก่อนเริ่มงานใหม่ให้ git fetch origin และตรวจสถานะล่าสุดอีกครั้ง

## 4. Authentication และ Shared Infrastructure

ระบบที่พัฒนาไว้แล้ว:

- Visitor Registration
- Vendor Registration
- Email OTP Verification
- Resend Verification OTP
- Login
- GET /api/auth/me
- Refresh Token
- Logout
- Forgot Password
- Reset Password
- Role-based Authorization
- Session Management
- Rate Limiting
- Origin Validation
- Error Handling

Authentication ใช้ Access Token แบบ JWT และ Refresh Token ผ่าน HttpOnly Cookie พร้อม Server-side Session และ Refresh Token Rotation

มี Shared Middleware:

- require-auth.js
- require-role.js
- require-origin.js
- require-idempotency-key.js
- validate-body.js
- error-handler.js

Frontend มี AuthProvider.jsx สำหรับจัดการ Session และ authenticatedFetch()

authenticatedFetch() รองรับการ Refresh Access Token เมื่อหมดอายุ และ Retry Request ตามกลไกที่สร้างไว้แล้ว

API Client ที่ใช้ authenticatedFetch() ให้ส่ง Path เช่น /api/me/tickets โดยตรง ไม่ต้องประกอบ Backend Base URL ซ้ำ

ระบบมี Role:

- VISITOR
- VENDOR
- ORGANIZER

ไม่มี Admin Role ใน Application

Organizer Account และการ Provision Event ใช้กระบวนการ Back-office ตาม Business Rules เดิม

## 5. Idempotency Infrastructure

ได้พัฒนา Shared Idempotency Infrastructure ไว้แล้ว

มี Prisma Model และ Migration สำหรับ idempotency_keys ซึ่งนำขึ้น Neon แล้ว

ไฟล์สำคัญ:

- backend/src/services/idempotency.service.js
- backend/src/middleware/require-idempotency-key.js
- backend/tests/idempotency.service.test.js
- backend/tests/idempotency.middleware.test.js

ใช้ป้องกันการประมวลผลคำขอทางธุรกิจซ้ำ เช่น Ticket Booking, Cancellation และ Payment ที่จะพัฒนาต่อ

ควรนำระบบนี้กลับมาใช้กับ Vendor Application และ Payment แทนการสร้าง Idempotency Mechanism ใหม่

ต้องตรวจ Implementation และ Transaction Semantics ก่อนนำไปใช้กับงานที่มีความเสี่ยงด้านการชำระเงิน

## 6. Public และ Visitor ที่พัฒนาแล้ว

### Public Events

- Home Page
- Browse Events
- Event Search
- Event Detail
- Public Ticket Types
- การแสดงข้อมูลร้านค้าที่ได้รับการยืนยันแล้วตาม Public Visibility

Public Events ใช้ข้อมูลผ่าน Express API และ Prisma ไม่ได้ใช้ Mock เป็นแหล่งข้อมูลหลักแล้ว

Home แสดง Upcoming Events จำนวน 3 รายการ และหน้า Events มี Pagination

### Favorites

API:

- GET /api/me/favorites
- PUT /api/me/favorites/:eventId
- DELETE /api/me/favorites/:eventId

Business Rules ล่าสุด:

- ใช้ได้เฉพาะ ACTIVE VISITOR
- Guest สามารถเห็น Heart Button และถูกพาไป Login เมื่อกด
- Vendor และ Organizer ไม่มี Favorite Button และ API ปฏิเสธสิทธิ์
- ป้องกันการเพิ่ม Favorite ซ้ำ
- DELETE รองรับ Idempotent Behavior
- GET รองรับ Pagination
- เก็บข้อมูลผ่านฐานข้อมูลจริง ไม่ใช้ localStorage เป็นแหล่งข้อมูลหลัก

Frontend ใช้ FavoritesProvider และ FavoriteButton ร่วมกัน

มีหน้า /favorites และเมนูอีเวนต์โปรดใน Visitor Navbar

มี Automated Tests ทั้ง Service และ HTTP API

## 7. Ticket Booking

พัฒนา Ticket Order Backend และ Frontend แล้ว

ไฟล์หลัก:

- backend/src/ticket-orders/ticket-orders.service.js
- backend/src/ticket-orders/ticket-orders.routes.js
- backend/src/ticket-orders/ticket-orders.schemas.js
- backend/src/ticket-orders/ticket-order.utils.js
- backend/src/ticket-orders/ticket-issuance.service.js

API:

POST /api/ticket-orders

Request ตาม Implementation ปัจจุบันใช้ eventId และ ticketTypeId พร้อม Idempotency-Key

Business Rules:

- 1 Visitor Account จองตั๋วได้ 1 ใบต่อ Event ตาม MVP
- Backend ตรวจ Event และ Ticket Type
- Backend คำนวณราคาจากฐานข้อมูล
- ป้องกันการจองซ้ำ
- ตรวจจำนวนตั๋วที่สามารถจองได้
- ใช้ Reservation สำหรับตั๋วเสียเงิน
- ไม่รวม Reservation ที่หมดอายุในการคำนวณจำนวนที่กันไว้ตาม Logic ที่พัฒนาไว้

กรณีตั๋วฟรี:

```
Create Ticket Order
→ CONFIRMED
→ Issue Ticket
→ My Tickets
```

กรณีตั๋วเสียเงิน:

```
Create Ticket Order
→ PENDING_PAYMENT
→ Order Detail
→ รอ Payment Integration
```

ยังไม่ได้เชื่อม Payment จริง

Frontend:

- frontend/src/api/ticketOrdersApi.js
- frontend/src/api/ticketsApi.js
- frontend/src/pages/select-ticket.jsx
- frontend/src/pages/event-detail.jsx

Select Ticket ใช้ Idempotency-Key ที่เก็บใน sessionStorage เพื่อรองรับการ Retry คำขอเดิม

หลังสร้าง Order สำเร็จ:

- CONFIRMED → /my-tickets
- PENDING_PAYMENT → /orders/:orderId

ตรวจโค้ด Redirect แล้วและ Frontend Build ผ่าน

## 8. My Tickets และ QR Code

API:

- GET /api/me/tickets
- GET /api/tickets/:ticketId

Backend:

- backend/src/tickets/tickets.routes.js
- backend/src/tickets/tickets.service.js

Frontend:

- frontend/src/api/myTicketsApi.js
- frontend/src/pages/my-tickets.jsx
- frontend/src/pages/ticket-detail.jsx
- frontend/src/components/TicketStatusBadge.jsx

ระบบรองรับ:

- ดูรายการตั๋วของตัวเอง
- Pagination
- Filter ตามสถานะ
- ดูรายละเอียดตั๋ว
- แสดง QR Code ตามเงื่อนไขที่อนุญาต

QR Token เป็น Credential และไม่ควรเปิดเผยใน List API

Ticket Detail ตรวจ Ownership และสถานะก่อนส่ง QR Token

เงื่อนไขหลักในการเปิด QR Token ได้แก่ Ticket ACTIVE, ยังไม่ Check-in, Order CONFIRMED และ Event อยู่ในสถานะที่อนุญาตและยังไม่สิ้นสุด

ยังต้องพัฒนา Organizer Check-in API และการสแกน QR ให้ครบวงจร

## 9. Order History และ Order Detail

API ที่พัฒนาแล้ว:

- GET /api/me/ticket-orders
- GET /api/ticket-orders/:orderId

Backend:

- backend/src/ticket-orders/ticket-orders.read.service.js
- backend/src/ticket-orders/ticket-orders.routes.js
- backend/src/ticket-orders/ticket-orders.schemas.js

Frontend:

- frontend/src/api/orderHistoryApi.js
- frontend/src/pages/orders.jsx
- frontend/index.js

Pages:

- /orders
- /orders/:orderId

รองรับ:

- ประวัติคำสั่งซื้อจาก API
- Pagination
- Filter ตามสถานะ
- รายละเอียดคำสั่งซื้อ
- รายละเอียดประเภทตั๋ว
- ราคาตั๋วและยอดรวม
- Countdown เวลาชำระเงิน
- ปุ่มยกเลิกคำสั่งซื้อ
- เปิดหน้า My Tickets จากรายการ CONFIRMED

Order Status:

- PENDING_PAYMENT
- CONFIRMED
- CANCELLED
- EXPIRED
- REFUNDED

Countdown ไม่เปลี่ยนสถานะในฐานข้อมูลโดยตรง Backend ต้องเป็นผู้ตัดสินสถานะ

Read Service สามารถแสดง EXPIRED เมื่อ Pending Order เลยกำหนดชำระเงิน แม้สถานะในฐานข้อมูลอาจยังไม่ได้ถูกเปลี่ยนโดย Expiration Job

ต้องตรวจและจัดการ Persisted Expiration ในระบบที่เหลือต่อไป

## 10. Ticket Order Cancellation

API:

POST /api/ticket-orders/:orderId/cancel

Body:

```
{}
```

ต้องส่ง Idempotency-Key

Backend:

- backend/src/ticket-orders/ticket-orders.cancel.service.js

Business Logic ที่สร้างไว้:

1. Lock Ticket Order ด้วย SELECT FOR UPDATE โดยตรวจ Order ID และ User ID
2. ตรวจ Ownership
3. ตรวจสถานะคำสั่งซื้อ
4. อนุญาตให้ยกเลิกเฉพาะ PENDING_PAYMENT ที่ยังไม่หมดเวลาและยังไม่ได้ชำระ
5. Lock Payment ที่เกี่ยวข้อง
6. ตรวจว่าไม่มี Payment ที่ชำระสำเร็จ
7. เปลี่ยน Pending Payment ที่เกี่ยวข้องเป็น CANCELLED
8. เปลี่ยน Ticket Order เป็น CANCELLED
9. บันทึก cancelled_at
10. คืน Order Detail ผ่าน Read Service โดยใช้ Transaction Client เดียวกัน

หาก Order ถูกยกเลิกแล้ว สามารถคืนข้อมูลเดิมได้

หากสถานะเปลี่ยนระหว่างดำเนินการ ให้เกิด Error เพื่อ Rollback Transaction

ข้อสำคัญสำหรับ Payment Integration:

Payment Service ต้องใช้ลำดับการ Lock ที่สอดคล้องกับ Cancellation เพื่อป้องกันการชำระเงินและยกเลิก Order พร้อมกัน

การคืน Capacity ใช้สถานะ Order และ Reservation ที่ถูกนำมาคำนวณ ไม่ควรเพิ่มหรือลดจำนวนตั๋วซ้ำโดยไม่ตรวจ Logic เดิม

### ผลทดสอบ Cancellation

Manual Test กับ Neon:

Order ID 4 มีสถานะ CONFIRMED และ payment_due_at เป็น NULL

เมื่อเรียก Cancel API ได้:

409 INVALID_STATE

ถือว่าผ่านกรณีป้องกันการยกเลิก Order ที่ยืนยันแล้ว

ยังไม่ได้ Manual Test กรณียกเลิก PENDING_PAYMENT สำเร็จ เพราะขณะทดสอบไม่มี Pending Order ที่ยังไม่หมดอายุ และต้องเร่ง Merge งาน

Automated Tests:

- ticket-orders.cancel.test.js จำนวน 20 Tests
- ticket-orders.cancel.http.test.js จำนวน 10 Tests

ผ่านทั้งหมดหลัง Merge

ข้อจำกัด: Tests ใช้ Mock Prisma หรือ Mock Service จึงไม่ได้ยืนยัน Row Lock, Concurrent Transactions, Rollback และการคืน Capacity บน Neon จริงทั้งหมด

ต้องมี Integration Test กับฐานข้อมูลทดสอบเพิ่มเติมก่อน Production

## 11. ผลทดสอบหลัง Merge

หลัง Pull main ล่าสุดได้รัน npm ci ทั้ง Backend และ Frontend

### Backend

- Test Files: 24 passed (24)
- Tests: 293 passed (293)
- Backend ESLint: ผ่าน ไม่มี Error

ชุดทดสอบ:

| Test File | Passed |
|---|---:|
| tickets.service.test.js | 15 |
| ticket-orders.cancel.test.js | 20 |
| auth-refresh.test.js | 20 |
| auth-register-vendor.test.js | 11 |
| auth-reset-password.test.js | 12 |
| favorites.http.test.js | 24 |
| ticket-orders.read.test.js | 19 |
| idempotency.service.test.js | 11 |
| auth-login.test.js | 9 |
| organizer-events.http.test.js | 28 |
| auth-http.test.js | 13 |
| favorites.service.test.js | 8 |
| auth-access-token.test.js | 16 |
| auth-logout.test.js | 10 |
| public-ticket-types.test.js | 10 |
| require-role.test.js | 15 |
| organizer-events.service.test.js | 6 |
| ticket-orders.http.test.js | 12 |
| authorization-http.test.js | 7 |
| ticket-orders.cancel.http.test.js | 10 |
| ticket-order.utils.test.js | 6 |
| idempotency.middleware.test.js | 4 |
| app.test.js | 4 |
| vendor-profiles.http.test.js | 3 |
| Total | 293 |

### Frontend

Production Build ผ่าน

- 94 modules transformed
- Build time: 169ms
- CSS: 67.73 kB
- JavaScript: 530.71 kB
- JavaScript gzip: 137.12 kB

Vite แจ้ง Chunk Size Warning เนื่องจาก JavaScript มีขนาดเกิน 500 kB

เป็น Performance Warning ไม่ใช่ Build Error

เก็บไว้ปรับ Code Splitting ภายหลัง

Frontend ESLint ไม่ผ่าน มี 16 Errors

ดังนั้นยังไม่ควรสรุปว่าทั้งระบบพร้อม Production

## 12. Frontend ESLint ที่ต้องแก้

เสนอให้นิหน่อยรับผิดชอบ

| File | Error |
|---|---|
| frontend/index.js | SiteNavbar is unused |
| ogSidebarLayout.jsx | Link is unused |
| vendorEventPreview.jsx | scrollEvents is unused |
| organizerEventTicket.jsx | handleEditProduct, handleDeleteProduct และ product ไม่ได้ประกาศ รวม 8 Errors |
| organizerHistory.jsx | Link is unused |
| vendorEvent.jsx | React is unused |
| vendorProduct.jsx | handleEditProduct และ handleDeleteProduct ไม่ได้ประกาศ |
| vendorShopEdit.jsx | handleSubmit is unused |

รวม 16 Errors

- no-undef จำนวน 10 Errors
- no-unused-vars จำนวน 6 Errors

ควรแก้ no-undef ก่อน เนื่องจากอาจทำให้เกิด Runtime Error เมื่อผู้ใช้กดปุ่ม

ไม่ควรปิด ESLint Rules หรือสร้าง Empty Handler เพื่อให้ผ่านโดยไม่ได้แก้พฤติกรรมจริง

## 13. Dependency Security

ผล npm ci หลัง Merge:

Backend:

- 7 vulnerabilities
- 3 Moderate
- 3 High
- 1 Critical

Frontend:

- 4 vulnerabilities
- 3 Moderate
- 1 Critical

ยังไม่ได้ตรวจรายละเอียด Package ที่ได้รับผลกระทบ

ให้ใช้ npm audit และตรวจ Production Dependencies ก่อน Deploy

ห้ามรีบรัน npm audit fix --force เพราะอาจทำให้ Dependency Versions ไม่เข้ากัน

มี npm install-scripts Warning เกี่ยวกับ Prisma, @prisma/engines, bcrypt และ fsevents

ยังไม่ได้เปลี่ยน npm Script Permissions

ควรตรวจว่า Prisma Client Generation และ Native Modules ทำงานได้จริงหลังติดตั้ง Dependencies

## 14. Repository Audit เบื้องต้นหลัง Merge

ได้สำรวจด้วย:

```
find backend/src -type f | sort
find frontend/src -type f | sort
git grep -inE 'mock' -- frontend/src backend/src
git grep -nE 'router\.(get|post|put|patch|delete)\(' -- backend/src
git status -sb
```

ผลเป็นการสำรวจ File Structure, Mock References และ Router Declarations ยังไม่ใช่ Full Source Code Audit

พบ 27 Router Method Declarations จากคำสั่ง grep แต่ยังไม่ใช่จำนวน Endpoint ทั้งหมดของระบบ เนื่องจากต้องตรวจ app.js, Router Mounting และ Routes ที่ประกาศด้วยวิธีอื่นเพิ่มเติม

### Backend Modules ที่พบ

- auth
- categories
- events
- favorites
- middleware
- services
- ticket-orders
- tickets
- vendor-profiles
- vendorApplication
- users.service.js

ไม่พบ Dedicated Backend Modules สำหรับ:

- Booth Management
- Vendor Products
- Payments
- Refunds
- Payouts
- Notifications
- Check-in

อย่างไรก็ตาม ต้องตรวจว่าฟังก์ชันเหล่านี้ถูก Implement ภายใน Module อื่นหรือไม่ ก่อนสรุปว่ายังไม่มี API

### งานของนิหน่อยที่พบว่ามี Backend แล้ว

Vendor Profiles:

- backend/src/vendor-profiles/vendor-profiles.routes.js
- backend/src/vendor-profiles/vendor-profiles.service.js

มี vendor-profiles.http.test.js จำนวน 3 Tests ซึ่งผ่านแล้ว

Vendor Applications:

- backend/src/vendorApplication/vendor-applications.routes.js
- backend/src/vendorApplication/vendor-applications.service.js

พบ GET Router Declaration ใน vendor-applications.routes.js

ยังไม่ได้ตรวจ Path เต็ม, Router Mounting, Business Logic, Prisma Query และการเชื่อม Frontend

Organizer Events:

- backend/src/events/organizer-events.routes.js
- backend/src/events/organizer-events.service.js

พบ Routes สำหรับ List และ Detail:

- GET /events
- GET /events/:eventId

ต้องตรวจ Prefix จาก app.js

มี Organizer Events HTTP Tests และ Service Tests ผ่านแล้ว

ดังนั้นไม่ควรสร้าง Vendor Profile, Vendor Application หรือ Organizer Event API ใหม่ทั้งหมดโดยไม่ตรวจของเดิม

## 15. Mock Data ที่ยังใช้งานอยู่

Mock Data หลัก:

`backend/src/mocks/vendorMock.js`

ประกอบด้วยข้อมูลจำลอง:

- Organizer Profiles
- Events
- Ticket Types
- Booth Zones
- Booth Types
- Booths
- Vendor Profiles
- Vendor Products
- Vendor Applications
- Ticket Orders
- Payments
- Refunds
- Payouts

พบ Frontend Files ที่มี Mock References ทั้งหมด 21 ไฟล์

### Vendor — 6 Pages และ 1 Component

1. vendorEvent.jsx
2. vendorHistory.jsx
3. vendorPayment.jsx
4. vendorProduct.jsx
5. vendorReserve.jsx
6. vendorShopEdit.jsx
7. vendorEventPreview.jsx (Component)

vendorShopEdit.jsx มี mockVendorCategories ภายในไฟล์

vendorEvent.jsx ยังเลือก Mock Event ด้วย ID 101 แบบ Hardcoded

ต้องเปลี่ยนให้ใช้ Event ID จริงจาก Route หรือ State ที่ถูกต้อง

vendorSearch.jsx ไม่พบ Mock Reference จากคำสั่ง grep รอบล่าสุด

พบ frontend/src/api/vendorApi.js

อาจมีการเริ่มเชื่อม Real API ใน Vendor Search แล้ว แต่ต้องตรวจ Implementation ก่อนสรุปว่าใช้งานจริงครบหรือไม่

### Organizer — 14 Pages

1. organizerDashboard.jsx
2. organizerHistory.jsx
3. organizerMyEvents.jsx
4. organizerProfile.jsx
5. organizerEventAnalytics.jsx
6. organizerEventBoothManagement.jsx
7. organizerEventDetails.jsx
8. organizerEventMap.jsx
9. organizerEventPayment.jsx
10. organizerEventTicket.jsx
11. organizerEventVendorManagement.jsx
12. organizerPayments.jsx
13. organizerPayouts.jsx
14. organizerRefunds.jsx

Organizer ยังพึ่งพา Mock Data ในหลายหน้า ทั้ง Event Management, Booth, Ticket, Vendor Application, Payment และ Analytics

ยังไม่ควรลบ vendorMock.js ทันที เพราะจะทำให้หน้าที่ยัง Import อยู่เสียหาย

เปลี่ยนทีละ Feature แล้วจึงนำ Mock ออกจาก Runtime เมื่อไม่มีการใช้งานเหลือ

## 16. การแบ่งงานใหม่ที่เสนอ

เนื่องจากนิหน่อยยังไม่เข้าใจวิธีเปลี่ยน Mock Data เป็นข้อมูลจริงทั้งหมด จึงมีแผนปรับการแบ่งงานตามความถนัด

### Developer A — ฉัน

รับผิดชอบ Backend:

- Audit Backend API ทั้งหมด
- ตรวจ API Contract และ Prisma Schema
- สร้าง API ที่ยังขาด
- Prisma Queries
- Authentication และ Authorization
- Ownership Checks
- Business Logic
- Database Transactions
- Idempotency
- Shared Payment Backend
- Automated Tests
- Security Review
- Backend Deployment

### Developer B — นิหน่อย

รับผิดชอบ Frontend:

- แก้ ESLint Errors
- Audit Mock Data Usage
- เปลี่ยน Mock Data เป็น API จริง
- สร้างหรือแก้ API Clients
- เชื่อม API กับหน้า Vendor
- เชื่อม API กับหน้า Organizer
- Loading State
- Empty State
- Error State
- Forms และ UI Validation
- Payment UI ของ Visitor และ Vendor
- UI/UX และ Responsive
- Frontend Deployment

### งานร่วมกัน

- กำหนด Request และ Response ของ API
- ตรวจ End-to-End Flow
- ทดสอบ Payment
- ตรวจการทำงานหลัง Merge
- Deployment และ Final Demo

การแบ่งงานนี้เป็นข้อเสนอสำหรับรอบถัดไป ต้องให้นิหน่อยรับทราบและตกลงขอบเขตด้วย

Developer A ไม่ควรรับผิดชอบทั้ง Backend และ Frontend ทั้งหมดคนเดียว

## 17. Business Rules ที่ต้องรักษา

### Vendor Eligibility

Vendor สามารถเห็น Event ได้ตาม Public Visibility

แต่จองบูธได้เมื่อ Vendor Categories มีหมวดหมู่ที่ตรงกับ Event Allowed Vendor Categories ตามเงื่อนไขที่กำหนดไว้

ต้องตรวจ Eligibility ฝั่ง Backend ไม่พึ่ง Frontend อย่างเดียว

### Vendor Booking

Flow เดิม:

```
Vendor เลือก Booth
→ ตรวจ Eligibility และ Availability
→ สร้าง Vendor Application
→ Hold Booth
→ Payment
→ PAID_PENDING_REVIEW
→ RESERVED_PENDING_REVIEW
→ Organizer Review
```

Approve:

- Application ได้รับการยืนยัน
- Booth ถูก Confirm

Reject:

- Application ถูกปฏิเสธพร้อมเหตุผล
- ดำเนินการ Refund ตาม Business Rules
- คืน Booth ตามเงื่อนไขที่กำหนด

ต้องตรวจชื่อ Enum และ Transition ที่แท้จริงจาก Prisma Schema และ API Contract ล่าสุด

### Organizer

Organizer เห็นและจัดการเฉพาะ Event ที่ตัวเองเป็นเจ้าของ

ต้องตรวจ Ownership ที่ Backend ทุกครั้ง ไม่ใช่เพียงซ่อนปุ่มใน Frontend

ไม่มี Admin UI ใน Application

ไม่ควรเพิ่ม Public Organizer Registration โดยไม่ได้เปลี่ยน Requirement

## 18. Shared Payment Integration

ระบบ Payment เป็นงานกลางที่ใช้ร่วมกันระหว่าง Visitor และ Vendor

ไม่ควรสร้าง Payment Backend แยกสองชุด

```
Visitor Ticket Order
          \
           Shared Payment Service
          /
Vendor Application
```

Payment Backend ต้องรองรับ:

- สร้าง Payment จาก Ticket Order หรือ Vendor Application
- ตรวจ Ownership
- ตรวจสถานะรายการ
- คำนวณ Amount จากฐานข้อมูล
- ตรวจ Expiration
- ป้องกัน Duplicate Payment
- Idempotency
- PromptPay QR หรือ Payment Provider Sandbox
- Payment Status
- ตรวจสอบผลการชำระเงินจากแหล่งที่เชื่อถือได้
- Transaction
- Payment Success Lifecycle

Visitor Payment Success:

```
Payment PAID
→ Ticket Order CONFIRMED
→ Issue Ticket exactly once
```

Vendor Payment Success:

```
Payment PAID
→ Application PAID_PENDING_REVIEW
→ Booth RESERVED_PENDING_REVIEW
→ Organizer Review
```

ต้องออกแบบให้ Payment และ Cancellation ใช้ลำดับการ Lock ที่สอดคล้องกัน

ต้องตรวจ Late Payment, Expired Reservation, Duplicate Callback และการออกตั๋วซ้ำ

ยังไม่ได้เลือกหรือยืนยัน Payment Provider ตัวจริง

ถ้า Requirement ของมหาวิทยาลัยไม่จำเป็นต้องรับเงินจริง ให้พิจารณา Sandbox หรือ Test Payment ที่อัปเดตฐานข้อมูลจริง โดยแสดงให้ชัดว่าเป็นระบบทดสอบ

ห้ามใช้การกดปุ่มจาก Frontend เป็นหลักฐานว่าชำระเงินจริงสำเร็จ

## 19. แผนงานที่เหลือตามลำดับ

### Phase 1 — Full Repository Audit

ตรวจ:

- backend/src/app.js
- backend/src/server.js
- backend/prisma/schema.prisma
- docs/api-contract.md
- Vendor Profile Routes และ Service
- Vendor Application Routes และ Service
- Organizer Events Routes และ Service
- frontend/src/api/vendorApi.js
- frontend/index.js
- ProtectedRoute.jsx
- VendorPageLayout และ Organizer Layout

จัดทำ API Inventory โดยระบุ:

- Method
- Full Endpoint
- Authentication
- Ownership
- Request
- Response
- Prisma Models
- Implementation Status
- Router Mounted หรือไม่
- Frontend Connected หรือไม่
- Test Coverage
- ผู้รับผิดชอบ

### Phase 2 — Vendor Basic Features

- Vendor Event Search
- Category Eligibility
- Vendor Profile
- Vendor Products
- Product CRUD

ใช้ API เดิมที่มีอยู่ให้มากที่สุด

### Phase 3 — Booth และ Vendor Application

- Booth Availability
- Booth Zones และ Types
- Booth Map
- Application Creation
- Booth Hold และ Expiration
- Application History
- Cancellation ก่อนชำระเงิน

ต้องทำระบบนี้ให้พร้อมก่อนเชื่อม Payment

### Phase 4 — Organizer Management

- Organizer Events
- Event Detail
- Booth Management
- Ticket Type Management
- Vendor Application Review
- Approval และ Rejection
- Organizer Dashboard จากข้อมูลจริง

รักษากฎ Back-office Provisioning เดิม

### Phase 5 — Shared Payment

- Visitor Payment
- Vendor Payment
- Payment Lifecycle
- Ticket Issuance
- Refund Handling
- Payment History

### Phase 6 — Supporting Features

- QR Check-in
- Notifications
- Refunds
- Payouts
- Analytics

จัดลำดับตาม Requirement และเวลาที่เหลือ

### Phase 7 — Final Testing และ Deployment

- Backend Automated Tests
- Frontend ESLint
- Frontend Production Build
- Database Integration Tests
- End-to-End Tests
- Security Review
- Dependency Audit
- Production Environment
- Deployment
- Final Demo

## 20. สิ่งที่ขอให้แชตหลักทำต่อทันที

อย่าเพิ่งเริ่มเขียน Payment หรือสร้าง Backend Modules ทั้งหมดพร้อมกัน

ขอให้เริ่มด้วยการ Audit Repository เวอร์ชันล่าสุดที่ Commit 5624085 หรือ Commit ใหม่กว่าหากมีการอัปเดต

ตรวจว่า API ใด Implement แล้ว API ใดยังไม่ได้ Mount API ใดยังไม่เชื่อม Frontend และ API ใดยังไม่มีจริง

จากนั้นจัดทำ API Gap Analysis และแผนงานของฉันกับนิหน่อยที่ละเอียดพอสำหรับทำงานพร้อมกัน

ขอให้จัดลำดับ Feature ตาม Dependency และความสำคัญต่อ MVP

ฉันต้องการประเมินจำนวนงานที่เหลือจริง ไม่ใช่เริ่มสร้างทุก API จากศูนย์หรือคาดเดาจำนวนงานจากจำนวนหน้า Mock

## 21. รูปแบบการทำงานที่ต้องการ

ช่วยพาทำทีละ Feature ตั้งแต่:

```
Requirement
→ API Contract
→ Prisma Schema Review
→ Validation
→ Service
→ Route
→ Mount Router
→ Automated Tests
→ Postman
→ Frontend Integration
→ Git Commit
```

กรุณาระบุชื่อไฟล์ ตำแหน่งที่ต้องแก้ และ Terminal Commands อย่างชัดเจน

หากให้โค้ด ขอเป็น Code Block ที่สามารถก๊อปวางลง VS Code ได้โดยตรง เพราะก่อนหน้านี้มีปัญหาเปิดไฟล์ ZIP และไฟล์ดาวน์โหลดไม่ได้

ไม่แทนที่ Shared Files ทั้งหมดโดยไม่ตรวจโค้ดเดิม โดยเฉพาะ app.js, server.js และ frontend/index.js

ไม่แก้ Prisma Schema โดยไม่ตรวจ Schema และ Migration ที่มีอยู่ก่อน

ไม่ใช้ git add . เนื่องจากมีความเสี่ยงนำงานของอีกคนหรือไฟล์ที่ไม่เกี่ยวข้องเข้า Commit

ให้ Stage เฉพาะไฟล์ที่เกี่ยวข้อง ตรวจ git diff --cached และ git status ก่อน Commit

ก่อน Push ให้ Fetch และตรวจ Remote History

ไม่ใช้ Force Push

อย่าลบ Mock ทั้งหมดก่อนที่ Frontend ทุกส่วนจะเปลี่ยนไปใช้ Real API แล้ว

เป้าหมายคือทำ EventHub ให้ใช้งานได้จริงครบตาม MVP โดยรักษางานที่ทั้งสองคนสร้างไว้แล้วให้ครบ และลดการเขียนโค้ดซ้ำให้มากที่สุด

## 22. ข้อจำกัดของรายงาน

รายงานนี้อ้างอิงจากการพัฒนาในแชตย่อย ผล Terminal ที่ Developer A ส่งมา Git History ผล Automated Tests และการสำรวจ Repository

ยังไม่ได้อ่าน Implementation ล่าสุดของทุก Backend Service และทุก Frontend Page หลัง Merge

ยังไม่ได้ทดสอบ End-to-End ทุก Role หลัง Merge

ยังไม่ได้ยืนยันว่าการ Cancellation สำเร็จทำงานกับ Neon จริงภายใต้ Concurrent Transactions

ยังไม่ได้เชื่อม Payment จริง

ยังไม่ได้ตรวจ Security Vulnerabilities ราย Package

ต้องตรวจ API Contract, Prisma Schema และ Source Code ล่าสุดประกอบก่อนออกแบบหรือแก้ไข Business Logic ที่เหลือ

สถานะปัจจุบันคือ Merge สำเร็จ Backend Tests ผ่าน 293/293 Frontend Build ผ่าน แต่ Frontend Lint ยังมี 16 Errors และ Vendor/Organizer ยังมีการใช้ Mock Data หลายหน้า

พร้อมเข้าสู่การพัฒนารอบถัดไปแล้ว