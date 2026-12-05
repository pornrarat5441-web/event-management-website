# EventHub — Authentication & Authorization Handoff

> ไฟล์เป้าหมาย: `docs/auth-handoff.md`
> วันที่สรุป: 5 ธันวาคม 2026
> วัตถุประสงค์: ส่งมอบบริบทระบบ Authentication และพื้นฐาน Authorization ให้ AI Coding Agent พัฒนาต่อ โดยรักษาพฤติกรรมและข้อกำหนดเดิม
>
> **เอกสารนี้สรุปจากโค้ดและผลทดสอบที่ปรากฏในบทสนทนา ไม่ใช่ผล audit repository ล่าสุด**
>
> ก่อนแก้ไข Agent ต้องตรวจ source code, Prisma schema, migrations, API contract และ tests ของ branch ปัจจุบัน หากพบความต่าง ต้องระบุให้ชัด ไม่ถือว่าตัวอย่างในเอกสารนี้ตรงกับ implementation ปัจจุบันโดยอัตโนมัติ

## 1. ขอบเขตและสถานะหลักฐาน

ใช้สถานะดังนี้:

- **ยืนยันจากโค้ด**: เคยเห็น implementation ในบทสนทนา แต่ต้องเทียบกับ repository ล่าสุด
- **ยืนยันผลทดสอบ**: ผู้พัฒนาส่งผลการรันทดสอบสำเร็จมาแล้ว
- **รายงานว่าใช้งานได้**: ผู้พัฒนารายงานผล manual/browser test แต่ไม่มีหลักฐานครบทุกกรณี
- **ยังไม่ยืนยัน**: มีการเสนอหรือให้โค้ดแล้ว แต่ยังไม่มีผลล่าสุดที่ยืนยันพฤติกรรมนั้น

### 1.1 ภาพรวมสถานะ

| ส่วนงาน | หลักฐานที่มี |
|---|---|
| Register Visitor, Verify Email, Login, `/me`, Refresh, Logout | มี implementation และรายงาน manual test สำเร็จ |
| Resend verification OTP | มี implementation และรายงานว่าใช้งานได้ |
| Forgot / Reset Password | มี implementation, unit tests และ integration test ของ reset |
| Register Vendor | มี implementation, unit tests และ integration tests |
| Access JWT และ session validation | มี implementation และ tests |
| Refresh rotation / reuse detection | มี implementation และ tests กับ PostgreSQL จริง |
| Role authorization middleware | ให้ implementation และ tests แล้ว ต้องตรวจผลล่าสุด |
| Organizer อ่านรายการ/รายละเอียดงานของตัวเอง | ให้ implementation และ tests แล้ว ต้องตรวจผลล่าสุด |
| Frontend เชื่อม Visitor Auth | ภายหลังมีรายงานว่า Register → OTP → Login → restore session → Logout ใช้งานได้ |
| Production deployment / production email / browser security ทุก deployment | ยังไม่ยืนยัน |

### 1.2 ผลทดสอบที่ยืนยันโดยตรง

มีผลผ่านจริงของ:

- Tests ชุดปกติ **95 tests ใน 8 ไฟล์**
- Integration กับ PostgreSQL จริง **7 tests**
- ESLint ผ่าน ณ รอบดังกล่าว

ภายหลังมีการเพิ่มโค้ด/tests ของ Authorization และ Organizer events โดยจำนวนที่คาดไว้คือ:

- Tests ชุดปกติ **151 tests**
- Integration **10 tests**

**จำนวน 151 + 10 เป็นจำนวนตามชุดที่ส่งให้เพิ่ม ไม่ใช่หลักฐานว่าผลล่าสุดผ่านทั้งหมด** Agent ต้องรันและบันทึกจำนวนจริงอีกครั้ง

## 2. Architecture

### 2.1 Technology stack

Frontend ปัจจุบัน:

- React
- JavaScript
- React Router
- Tailwind CSS
- Vite

Backend:

- Node.js
- Express 5
- ES Modules
- Prisma ORM และ Prisma Migrate
- PostgreSQL บน Neon
- Zod
- bcrypt
- jsonwebtoken
- cookie-parser
- cors
- helmet
- express-rate-limit
- Nodemailer
- Vitest

เวอร์ชันที่เคยใช้ ได้แก่ Prisma 7.10.1 และ Vitest 5.1.0 แต่ **ให้ใช้ `package.json` และ lockfile ล่าสุดเป็นหลัก** ห้ามอัปเกรด major version เพื่อทำงาน Auth โดยไม่จำเป็น

### 2.2 Authentication flow

1. Frontend ส่ง request ไป Express API
2. Middleware ตรวจ Origin, rate limit, request body หรือ Bearer token ตาม endpoint
3. Auth service ตรวจ business rules และทำงานกับฐานข้อมูลผ่าน Prisma
4. Login ส่ง access JWT ใน JSON และ refresh token ผ่าน HttpOnly cookie
5. Protected API ตรวจ JWT พร้อมตรวจสถานะ session และบัญชีในฐานข้อมูล
6. Refresh ใช้ refresh cookie เพื่อออก access JWT และ refresh token ใหม่
7. Logout เพิกถอน session ปัจจุบันและล้าง refresh cookie

### 2.3 การแยกความรับผิดชอบ

| Layer | หน้าที่ |
|---|---|
| Router | URL, middleware, HTTP status, response และ cookie |
| Zod schemas | ตรวจและ normalize input |
| Auth service | Business rules, token/session lifecycle, transactions |
| Access token service | Sign และ verify JWT |
| Password / OTP helpers | Hash และ compare |
| Mailer | ส่งอีเมล |
| Prisma / PostgreSQL | เก็บข้อมูลและบังคับ consistency |
| Error handler | แปลงข้อผิดพลาดเป็น response มาตรฐาน |
| Frontend Auth provider / API client | เก็บ access token, restore session และประสาน refresh |

`app.js` รับ dependencies ผ่าน parameters เพื่อให้ทดสอบโดยไม่เชื่อมฐานข้อมูลจริงได้ ส่วน `server.js` เป็นจุดสร้าง dependencies สำหรับรันระบบจริง

## 3. Source Code ที่ต้องตรวจ

เส้นทางที่ใช้ระหว่างพัฒนา:

```text
backend/src/app.js
backend/src/server.js
backend/src/prisma.js

backend/src/config/auth.js

backend/src/auth/auth.routes.js
backend/src/auth/auth.service.js
backend/src/auth/auth.schemas.js
backend/src/auth/auth.cookies.js
backend/src/auth/access-token.js
backend/src/auth/password.js

backend/src/middleware/require-auth.js
backend/src/middleware/require-role.js
backend/src/middleware/require-origin.js
backend/src/middleware/validate-body.js
backend/src/middleware/error-handler.js

backend/src/utils/app-error.js
backend/src/services/mailer.js

backend/prisma/schema.prisma
backend/prisma/migrations/
backend/prisma/seeds/vendor-categories.sql

backend/prisma7.config.ts
backend/prisma.test.config.ts
backend/vitest.integration.config.js
```

ให้ค้นหาไฟล์ helper OTP, refresh token และ password-reset token จาก imports ใน service เพราะชื่อไฟล์อาจเปลี่ยนไป

Frontend ที่เคยใช้งาน:

```text
frontend/index.js
frontend/src/api/AuthProvider.jsx
frontend/src/api/authApi.js
frontend/src/pages/login.jsx
frontend/src/pages/register.jsx
frontend/src/pages/home.jsx
frontend/src/pages/verify-email.jsx
frontend/src/pages/register-vendor.jsx
frontend/src/routes/ProtectedRoute.jsx
```

เคยมีปัญหา import ชี้ `src/auth/AuthProvider.jsx` แต่ไฟล์จริงอยู่ `src/api/AuthProvider.jsx` จึงต้องตรวจตำแหน่งจริงก่อนแก้ import หรือสร้างไฟล์ซ้ำ

## 4. Roles และ Business Rules

Roles ของแอป:

```text
VISITOR
VENDOR
ORGANIZER
```

ข้อกำหนด:

- Public registration รองรับเฉพาะ Visitor และ Vendor
- Backend เป็นผู้กำหนด role จาก endpoint
- ห้ามรับ role จากผู้สมัครแล้วนำไปกำหนดสิทธิ์
- Organizer จัดเตรียมผ่านกระบวนการหลังบ้านที่ควบคุมได้
- ไม่มี public Organizer registration
- ไม่มี Admin role/UI ในขอบเขตแอปที่ตกลงไว้
- ไม่ถือว่า Organizer มีสิทธิ์เหนือทุกบัญชีหรือทุกอีเวนต์
- Role check และ ownership check เป็นคนละขั้นตอน
- การซ่อนปุ่มใน Frontend ไม่ใช่การบังคับสิทธิ์

สถานะบัญชีที่ปรากฏใน schema/service:

```text
PENDING_EMAIL
ACTIVE
SUSPENDED
DISABLED
```

ตรวจ enum ล่าสุดก่อนใช้งาน แต่หลักสำคัญคือ:

- สมัครใหม่ต้องเป็น `PENDING_EMAIL`
- ยืนยันอีเมลสำเร็จจึงเป็น `ACTIVE`
- Login และ protected API ต้องบังคับสถานะที่อนุญาต
- บัญชีที่ถูกระงับหรือปิดใช้งานต้องไม่ใช้ session เดิมเข้าถึง API ได้

หาก schema มี `must_change_password` ให้ตรวจ contract และ implementation ปัจจุบัน การบังคับเปลี่ยนรหัสผ่านชั่วคราวไม่ได้ถูกยืนยันครบในงานส่งมอบนี้

## 5. Database Models

> ตารางต่อไปนี้แสดงเฉพาะ fields ที่เกี่ยวกับ Auth ไม่ใช่ Prisma schema ฉบับเต็ม ชนิดข้อมูล, defaults, indexes และ foreign-key actions ต้องตรวจจาก schema/migrations ล่าสุด

### 5.1 `users`

Fields สำคัญ:

- `id`: PostgreSQL bigint
- `email`: unique
- `password_hash`
- `first_name`
- `last_name`
- `phone`: nullable
- `role`
- `account_status`
- timestamps

ข้อกำหนด:

- เก็บ password hash เท่านั้น
- API ส่ง ID เป็น string เพื่อไม่เสียความแม่นยำ
- Normalize email ให้สอดคล้องกันก่อน query และ insert
- ต้องมี unique constraint ที่ฐานข้อมูล ไม่พึ่งการ query เช็ก email ซ้ำอย่างเดียว

### 5.2 `email_otps`

Fields ที่เคยใช้:

- `id`
- `user_id`
- `email`
- `otp_hash`
- `purpose`
- `expires_at`
- `attempt_count`
- `verified_at`
- `invalidated_at`
- timestamps

ใช้เก็บ OTP สำหรับยืนยันอีเมล รวมถึงสถานะหมดอายุ ใช้แล้ว ถูกยกเลิก และจำนวนครั้งที่กรอกผิด

### 5.3 `auth_sessions`

Fields ที่เคยใช้:

- `id`
- `user_id`
- `created_at`
- `expires_at`
- `revoked_at`

Session เป็นหน่วยหลักในการเพิกถอนสิทธิ์ Login:

- บัญชีหนึ่งมีหลาย session ได้
- Logout เพิกถอน session ปัจจุบัน
- Reset password เพิกถอน session เก่าทั้งหมดของบัญชี

### 5.4 `refresh_tokens`

Fields ที่เคยใช้:

- `id`
- `session_id`
- `token_hash`: unique
- `created_at`
- `expires_at`
- `used_at`

**implementation ที่ใช้ทดสอบ rotation อาศัย `used_at`** เพื่อระบุ token ที่เคยใช้แล้ว และใช้ `auth_sessions.revoked_at` เพิกถอนทั้ง session

อย่าสร้างสมมติฐานว่า refresh token มี `revoked_at` ตามเอกสารเก่า ต้องตรวจ schema จริง

### 5.5 `password_reset_tokens`

Fields ที่เคยใช้:

- `id`
- `user_id`
- `token_hash`: unique
- `created_at`
- `expires_at`
- `used_at`
- `invalidated_at`

เก็บ hash ของ reset token พร้อม lifecycle ไม่เก็บ token ดิบ

### 5.6 Vendor registration models

- `vendor_profiles`
  - `id`
  - `user_id`: unique
  - `shop_name`
- `vendor_categories`
  - `id`
  - `parent_id`: nullable
  - `name`
  - `is_active`
- `vendor_profile_categories`
  - `vendor_profile_id`
  - `vendor_category_id`
  - composite key ตาม schema

สมัคร Vendor ต้องสร้างผู้ใช้ ร้าน ความสัมพันธ์หมวด และ OTP อย่างสอดคล้องกันภายใน transaction เดียว

### 5.7 Organizer ownership

ความสัมพันธ์:

```text
users.id
→ organizer_profiles.user_id

organizer_profiles.id
→ events.organizer_profile_id
```

**ห้ามเทียบ `events.organizer_profile_id` กับ `users.id` โดยตรง**

## 6. API Conventions

Development URLs ที่ใช้ระหว่างพัฒนา:

```text
Frontend: http://localhost:5173
Backend:  http://localhost:3000
Base API: /api
```

Conventions:

- JSON request/response
- IDs เป็น string
- วันที่ส่งเป็น ISO 8601 string
- ค่าที่ไม่มีอาจเป็น `null`
- Successful response ส่วนใหญ่ใช้ `{ "data": ... }`
- Logout สำเร็จไม่มี response body
- Auth routes ตั้ง `Cache-Control: no-store`

Protected API ใช้:

```http
Authorization: Bearer <accessToken>
```

## 7. API Endpoints และ Request/Response

> ชื่อ endpoint ของ Resend OTP ปรากฏในรายงาน Frontend ภายหลัง ส่วน path ของ Forgot/Reset ต้องตรวจ router ล่าสุดก่อนถือเป็น contract ยืนยัน

| Method | Path | การตรวจหลัก | Success |
|---|---|---|---|
| POST | `/api/auth/register/visitor` | Rate limit + Zod | 201 |
| POST | `/api/auth/register/vendor` | Rate limit ตาม router + Zod | 201 |
| POST | `/api/auth/verify-email` | Rate limit + Zod + OTP rules | 200 |
| POST | `/api/auth/resend-verification-otp` | Limits + Zod + account/OTP rules | ตรวจ router ล่าสุด |
| POST | `/api/auth/login` | Origin + limits + Zod + password/account | 200 |
| GET | `/api/auth/me` | Bearer JWT + session + account | 200 |
| POST | `/api/auth/refresh` | Origin + empty body + refresh cookie | 200 |
| POST | `/api/auth/logout` | Origin + empty body + refresh cookie | 204 |
| POST | Forgot-password route ใน `auth.routes.js` | Limits + Zod + account rules | ตรวจ router ล่าสุด |
| POST | Reset-password route ใน `auth.routes.js` | Limits + Zod + reset-token rules | 200 |

### 7.1 Register Visitor

```http
POST /api/auth/register/visitor
Content-Type: application/json
```

Request:

```json
{
  "email": "visitor@example.com",
  "password": "<password meeting policy>",
  "firstName": "Example",
  "lastName": "Visitor",
  "phone": null
}
```

Response shape ที่เคยใช้:

```json
{
  "data": {
    "userId": "42",
    "email": "visitor@example.com",
    "role": "VISITOR",
    "accountStatus": "PENDING_EMAIL"
  }
}
```

- ไม่ส่ง OTP กลับใน response
- ไม่ Login อัตโนมัติ
- Route ที่เคยส่งมาตั้ง `Location: /api/auth/me`
- `/me` ยังต้องใช้ Authentication ไม่ใช่ URL ที่ผู้สมัครใหม่เรียกได้ทันทีโดยไม่มี token

### 7.2 Register Vendor

```http
POST /api/auth/register/vendor
Content-Type: application/json
```

Request:

```json
{
  "email": "vendor@example.com",
  "password": "<password meeting policy>",
  "firstName": "Example",
  "lastName": "Vendor",
  "phone": null,
  "shopName": "Example Shop",
  "categoryIds": ["1", "2"]
}
```

Response shape:

```json
{
  "data": {
    "userId": "43",
    "email": "vendor@example.com",
    "role": "VENDOR",
    "accountStatus": "PENDING_EMAIL"
  }
}
```

Category IDs ในตัวอย่างเป็น placeholder ต้องใช้ ID จริงจากฐานข้อมูล

### 7.3 Verify Email

```http
POST /api/auth/verify-email
```

Request:

```json
{
  "email": "visitor@example.com",
  "otp": "012345"
}
```

Success:

- ตอบ 200 พร้อมข้อมูลจาก service ใน `data`
- เปลี่ยนบัญชีเป็น `ACTIVE`
- บันทึก OTP ว่าใช้แล้ว
- ตรวจ field ของ response จริงก่อนผูก Frontend
- ไม่ถือว่าการ verify เป็นการออก session อัตโนมัติ

### 7.4 Resend Verification OTP

Request:

```json
{
  "email": "visitor@example.com"
}
```

ต้องตรวจ implementation ล่าสุดสำหรับ:

- Response message
- Cooldown และจำนวนครั้ง
- พฤติกรรมเมื่อไม่พบบัญชีหรือบัญชี ACTIVE แล้ว
- การ invalidate OTP เก่า
- พฤติกรรมเมื่อส่งอีเมลไม่สำเร็จ

ห้ามให้ Frontend เรียก Register ซ้ำแทนการขอ OTP ใหม่

### 7.5 Login

```http
POST /api/auth/login
```

Request:

```json
{
  "email": "visitor@example.com",
  "password": "<user password>"
}
```

Response:

```json
{
  "data": {
    "accessToken": "<jwt>",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "user": {
      "id": "42",
      "email": "visitor@example.com",
      "firstName": "Example",
      "lastName": "Visitor",
      "phone": null,
      "role": "VISITOR",
      "accountStatus": "ACTIVE"
    }
  }
}
```

Refresh token ส่งผ่าน `Set-Cookie` เท่านั้น ไม่ส่งซ้ำใน JSON

### 7.6 Current User

```http
GET /api/auth/me
Authorization: Bearer <accessToken>
```

Response:

```json
{
  "data": {
    "id": "42",
    "email": "visitor@example.com",
    "firstName": "Example",
    "lastName": "Visitor",
    "phone": null,
    "role": "VISITOR",
    "accountStatus": "ACTIVE"
  }
}
```

ไม่ส่ง password hash, OTP hash หรือ token hash

### 7.7 Refresh

```http
POST /api/auth/refresh
Content-Type: application/json
Cookie: eventhub_refresh=<opaque-token>
```

Body:

```json
{}
```

Success:

- ออก access token ใหม่ใน `data`
- หมุน refresh token และส่ง cookie ใหม่
- รูปแบบ token response ใช้แนวทางเดียวกับ Login โดยต้องตรวจ fields ล่าสุด
- ไม่ต้องมี access token ที่ยังใช้ได้

### 7.8 Logout

```http
POST /api/auth/logout
Content-Type: application/json
```

Body:

```json
{}
```

Success:

```http
204 No Content
```

- ใช้ refresh cookie ระบุ session
- เพิกถอน session ปัจจุบัน
- ล้าง refresh cookie
- implementation ที่เคยตรวจรองรับ token ขาดหาย ผิดรูปแบบ หรือไม่พบ โดยไม่ทำให้ Logout ล้มเหลวจากกรณีเหล่านั้น
- Frontend ห้ามเรียก `response.json()` โดยไม่มีเงื่อนไขกับ 204

### 7.9 Forgot Password

ตรวจ path ล่าสุดจาก router

Request:

```json
{
  "email": "visitor@example.com"
}
```

พฤติกรรม:

- ใช้ข้อความตอบกลาง ไม่เปิดเผยโดยตรงว่าพบบัญชีหรือไม่
- ส่ง reset token ทางอีเมลเมื่อบัญชีเข้าเงื่อนไข
- ไม่ส่ง reset token ใน API response
- ตรวจข้อความและ status ล่าสุดจาก source

### 7.10 Reset Password

ตรวจ path ล่าสุดจาก router

Request:

```json
{
  "token": "<64 lowercase hexadecimal characters>",
  "newPassword": "<new password meeting policy>"
}
```

Success response ที่เคยใช้:

```json
{
  "data": {
    "message": "Password has been reset. Please log in again."
  }
}
```

หลังสำเร็จต้อง Login ใหม่ด้วยรหัสผ่านใหม่

## 8. Input Validation

### 8.1 Email

ลำดับที่เคยใช้:

1. รับ string
2. Trim หัวท้าย
3. แปลงเป็น lowercase
4. ความยาวไม่เกิน 255
5. ตรวจรูปแบบ email

ต้องใช้ normalization เดียวกันใน Register, Login, Verify, Resend และ Forgot Password

### 8.2 Password

รหัสผ่านใหม่:

- อย่างน้อย 12 Unicode code points ตาม `Array.from(value).length`
- ไม่เกิน 72 UTF-8 bytes ตาม `Buffer.byteLength`
- มี `[A-Z]`
- มี `[a-z]`
- มี `[0-9]`

ห้าม trim หรือเปลี่ยนตัวพิมพ์ของ password

Login schema ใช้ password input schema ไม่บังคับเงื่อนไขสร้างรหัสผ่านใหม่ทั้งหมดซ้ำ

### 8.3 Registration fields

- `firstName`: trim, 1–100 ตัวตาม validation
- `lastName`: trim, 1–100
- `phone`: optional, nullable, default `null`; หากส่ง string ต้องผ่าน validation
- `shopName`: trim, 1–200
- `categoryIds`: 1–20 รายการ ไม่ซ้ำ

ใช้ `z.strictObject()` เพื่อปฏิเสธ fields ที่ไม่อนุญาต เช่น `role`

### 8.4 PostgreSQL bigint IDs

- รับเป็น string
- เป็นจำนวนเต็มบวก
- ไม่เกิน `9223372036854775807`
- ไม่แปลงผ่าน JavaScript `Number` ก่อนใช้ `BigInt`

### 8.5 Empty body

Refresh และ Logout ใช้ strict empty object schema:

```json
{}
```

อย่าเพิ่ม fields ให้ client ส่งโดยไม่แก้ contract และ validation ให้สอดคล้องกัน

## 9. Registration Transactions

### 9.1 Visitor

Flow ที่เคยใช้:

1. ตรวจ email ซ้ำ
2. Hash password และสร้าง OTP
3. Transaction:
   - สร้าง `users` เป็น `VISITOR` / `PENDING_EMAIL`
   - สร้าง `email_otps`
4. Commit
5. ส่งอีเมลหลัง commit
6. ตอบ 201

### 9.2 Vendor

Flow:

1. ตรวจ email ซ้ำ
2. Validate category IDs
3. Hash password และสร้าง OTP
4. Transaction:
   - ตรวจหมวดจากฐานข้อมูล
   - สร้าง `users` เป็น `VENDOR` / `PENDING_EMAIL`
   - สร้าง `vendor_profiles`
   - สร้าง `vendor_profile_categories`
   - สร้าง `email_otps`
5. Commit
6. ส่งอีเมลหลัง commit
7. ตอบ 201

implementation ที่เคยตรวจ:

- ใช้ active main categories: `parent_id IS NULL` และ `is_active = true`
- เรียง category IDs ก่อน lock
- ตรวจหมวดภายใน transaction ด้วย `FOR SHARE`
- ใช้ `ReadCommitted`
- แปลง unique violation ที่เกี่ยวข้องกับ email เป็น application error

V1 ใช้หมวดหลักหลายหมวดต่อร้าน ยังไม่บังคับเลือกหมวดย่อย

### 9.3 Email failure หลัง commit

การส่งเมลอยู่หลัง transaction จึงมีโอกาส:

- บัญชีและ OTP บันทึกสำเร็จ
- แต่ส่งอีเมลไม่สำเร็จ

implementation ที่เคยเห็น catch/log ความผิดพลาดดังกล่าว โดยบัญชียังอยู่และอาจตอบสมัครสำเร็จ

Agent ต้องตรวจพฤติกรรมจริงและรักษาช่องทาง Resend OTP ไม่ทำให้ผู้ใช้ต้องสมัครซ้ำ การมี response สำเร็จไม่ได้ยืนยันว่าอีเมลถึงกล่องรับแล้ว

## 10. OTP Lifecycle

ค่าที่เคยกำหนด:

```text
Purpose: VERIFY_EMAIL
Length: 6 digits
TTL: 5 minutes
Maximum incorrect attempts: 5
Hash: bcrypt, cost 12
```

การสร้าง:

- ใช้ cryptographically secure `randomInt`
- ช่วง 0–999999
- เติมศูนย์ให้ครบ 6 หลัก
- OTP เป็น string
- เก็บเฉพาะ hash

การตรวจต้องพิจารณา:

- ผู้ใช้และสถานะบัญชี
- Purpose
- OTP ที่มีสิทธิ์ใช้งานตาม service
- หมดอายุหรือไม่
- ถูกใช้หรือ invalidate แล้วหรือไม่
- จำนวน attempts
- Hash comparison

**การกรอกผิดต้องบันทึก attempt ลงฐานข้อมูลจริง** ระวังการ throw ภายใน transaction จน rollback จำนวนครั้งที่ผิด

service ที่เคยตรวจใช้รูปแบบคืน error outcome ออกจาก transaction แล้วค่อย throw ภายนอก เพื่อให้การอัปเดตสำคัญ commit ได้

ต้องรักษา single-use semantics และตรวจ concurrency เมื่อ verify/resend ชนกัน

## 11. Access JWT

Configuration ที่เคยใช้:

```text
Algorithm: HS256
TTL: 900 seconds
Subject (sub): user ID string
Payload sid: session ID string
Issuer: จาก config
Audience: จาก config
```

`loadAuthConfig` ตรวจ:

- `JWT_ACCESS_SECRET`: hexadecimal 64 ตัวอักษร
- `JWT_ISSUER`: ไม่ว่าง
- `JWT_AUDIENCE`: ไม่ว่าง

Token verification ตรวจ:

- Signature
- Allowed algorithm
- Issuer
- Audience
- Expiration
- `sub` และ `sid` เป็น positive PostgreSQL bigint string
- `exp` เป็น integer

ห้ามเปลี่ยนวิธีตีความ secret เช่นจาก string เป็น decoded bytes โดยไม่วางแผน compatibility เพราะอาจทำให้ token เดิมทั้งหมดใช้ไม่ได้

## 12. Session Validation

`requireAuth`:

1. อ่าน `Authorization`
2. ไม่มี header → `401 AUTH_REQUIRED`
3. รูปแบบ Bearer ไม่ถูกต้อง → `401 INVALID_TOKEN`
4. ส่ง token ให้ `authService.authenticateAccessToken`
5. เก็บผลใน `req.auth`
6. เรียก middleware/handler ถัดไป

รูปแบบภายใน request:

```js
req.auth = {
    sessionId: '...',
    user: {
        id: '...',
        role: '...',
        accountStatus: '...',
    },
};
```

Auth service ตรวจเพิ่มจาก JWT:

- Session มีอยู่
- Session เป็นของ user ใน token
- `revoked_at` ยังเป็น `null`
- `expires_at` ยังไม่ผ่าน
- User มีอยู่
- User มีสถานะ ACTIVE

ผลสำคัญ:

- JWT ยังไม่หมดอายุ ก็ถูกปฏิเสธได้หาก session ถูกเพิกถอน
- Role และ account status ใช้ข้อมูลปัจจุบันจากฐานข้อมูล
- ไม่เชื่อ role ที่ client ส่งมาเอง
- `sessionId` ใช้ภายใน Backend ไม่จำเป็นต้องส่งออกใน user response

## 13. Refresh Token Rotation และ Reuse Detection

### 13.1 Token format

- สุ่ม 32 bytes
- แปลงเป็น hexadecimal 64 ตัวอักษร
- เก็บ SHA-256 hash ในฐานข้อมูล
- Token ดิบส่งผ่าน HttpOnly cookie

### 13.2 Rotation

เมื่อรับ refresh token:

1. ตรวจว่ามี token และรูปแบบถูกต้อง
2. Hash token เพื่อค้นฐานข้อมูล
3. ตรวจ token, session และ user
4. Lock ข้อมูลที่เกี่ยวข้องตามลำดับที่ implementation กำหนด
5. อ่านสถานะซ้ำภายใต้ lock
6. ถ้ายังไม่เคยใช้:
   - ตั้ง `used_at` ของ token เดิม
   - สร้าง token ใหม่ใน session เดิม
   - ออก access JWT ใหม่
7. Commit
8. ส่ง token ใหม่ผ่าน cookie

อายุ session ที่เคยกำหนดคือ 7 วันนับจากสร้าง session

**Refresh ไม่ต่ออายุ session เป็นอีก 7 วันทุกครั้ง** Token ใหม่และ cookie ใช้เวลาที่เหลือของ session เดิม

### 13.3 Reuse

หากพบ token เดิมมี `used_at` แล้ว:

- เพิกถอน session นั้น
- ปฏิเสธด้วย error ตาม service
- ต้อง commit การเพิกถอนก่อนส่ง error

ห้าม throw จน transaction rollback การเพิกถอน

### 13.4 Concurrent refresh

Integration ที่ยืนยันผ่าน:

- ส่ง refresh พร้อมกันด้วย token เดียว
- หนึ่งคำขอสำเร็จ
- อีกคำขอตรวจพบ reuse
- Session ถูกเพิกถอน
- Token ใหม่ที่เพิ่งออกจากคำขอแรกก็ใช้ต่อไม่ได้หลังการเพิกถอน

นี่คือ strict reuse policy ที่มีอยู่ ต้องไม่เปลี่ยนเป็น grace window โดยไม่ตกลง requirements และปรับ tests

### 13.5 Locking

implementation ที่เคยตรวจ lock user ก่อน session และอ่านสถานะซ้ำภายใน transaction

ห้ามปรับลำดับ locks หรือย้ายการตรวจสำคัญออกนอก transaction โดยไม่วิเคราะห์ race conditions กับ Login, Refresh และ Reset Password

## 14. Cookie

Configuration ที่เคยใช้:

```text
Name: eventhub_refresh
HttpOnly: true
Secure: true เมื่อ NODE_ENV=production
SameSite: lax
Path: /api/auth
Max-Age: เวลาที่เหลือของ session
```

`setRefreshCookie`:

- คำนวณ `sessionExpiresAt - Date.now()`
- หาก session หมดอายุแล้ว ต้องไม่ตั้ง cookie

`clearRefreshCookie`:

- ใช้ชื่อและ scope options ให้ตรงกับตอนตั้ง
- ห้ามเปลี่ยน Path/Domain จนล้าง cookie คนละตัว

Refresh route ที่เคยตรวจจะล้าง cookie เมื่อ service ส่ง:

- AppError status 401
- หรือ code `ACCOUNT_NOT_ACTIVE`

ไม่ควรล้าง session ฝั่ง client เพียงเพราะ network error หรือ server error ชั่วคราว

หากย้าย Frontend/Backend ไปคนละ site ต้องทบทวน SameSite, Secure, CORS และ Origin อย่างเป็นระบบ ไม่เปลี่ยนเป็น `SameSite=None` โดยไม่มีเหตุผลและการทดสอบ

## 15. Password Reset

### 15.1 Forgot Password

implementation ที่เคยตรวจ:

- ทำงานเฉพาะบัญชี ACTIVE
- ใช้ response กลางเพื่อลด account enumeration
- มี cooldown 60 วินาที
- จำกัดการออก reset token 5 ครั้งต่อชั่วโมง
- Invalidate token เก่าตามเงื่อนไขใน service
- สุ่ม token 32 bytes → hex 64 ตัว
- เก็บ SHA-256 hash
- อายุ 15 นาที
- ส่งอีเมลหลัง commit

ค่าข้างต้นต้องเทียบ source ล่าสุด โดยแยก service-level limits ออกจาก route-level IP limits

### 15.2 Reset Password

1. ตรวจ token ว่ามีอยู่ ยังไม่ใช้ ไม่ invalidate และไม่หมดอายุ
2. Validate และ hash password ใหม่
3. Transaction:
   - Lock user
   - อ่าน token ซ้ำและตรวจสถานะ
   - ตรวจ user ACTIVE
   - เปลี่ยน password hash
   - Mark token ใช้แล้ว
   - Invalidate reset tokens อื่นที่ยังใช้ได้ตามกติกา
   - เพิกถอน active sessions ทั้งหมดของ user
4. Commit
5. ตอบข้อความให้ Login ใหม่

ข้อกำหนด:

- Token ใช้ได้ครั้งเดียว
- รหัสผ่านเก่าใช้ Login ไม่ได้หลัง reset
- รหัสผ่านใหม่ใช้ได้
- Access/refresh token ของ session เก่าใช้ต่อไม่ได้
- ห้าม Login อัตโนมัติจาก reset token
- ไม่ส่ง token/hash ลง logs

ยังไม่ได้ยืนยันว่ามี rule ห้ามตั้งรหัสใหม่เหมือนรหัสเดิม จึงห้ามอ้างว่ามีจนกว่าจะตรวจ source

## 16. Authorization

### 16.1 Role middleware

`requireRole(...allowedRoles)` ที่ให้ไว้:

- รองรับ `VISITOR`, `VENDOR`, `ORGANIZER`
- ตั้ง route โดยไม่ระบุ role หรือระบุ role ที่ไม่มี → configuration error
- ไม่มี `req.auth.user` → 401
- Role ไม่อยู่ใน allowlist → 403
- ใช้หลัง `requireAuth`

ห้ามรับสิทธิ์จาก:

- Request body
- Query string
- Frontend state
- ค่า role ที่ผู้ใช้แก้ได้

### 16.2 Organizer ownership

API ที่เพิ่มในงานชุดนี้:

```text
GET /api/organizer/events
GET /api/organizer/events/:eventId
```

บังคับ:

- Login แล้ว
- Role ORGANIZER
- Query ผ่าน `organizer_profile_relation.user_id`
- ไม่รับ owner ID จาก client เพื่อใช้แทนผู้ที่ Login
- รายละเอียดงานไม่พบหรือไม่ใช่เจ้าของ → `404 EVENT_NOT_FOUND`

รายชื่อไฟล์:

```text
backend/src/events/organizer-events.service.js
backend/src/events/organizer-events.routes.js
```

การตรวจเจ้าของสำหรับอ่านข้อมูลไม่ได้ยืนยันว่าคำสั่งแก้ไข ลบ เผยแพร่ หรือ API อื่นทั้งหมดปลอดภัยแล้ว ทุก mutation ต้องมี authorization ของตัวเอง

**งานนี้ไม่ได้ยืนยัน public event visibility rules ครบทั้งระบบ** Agent ต้องตรวจ Public event APIs ล่าสุดแยกต่างหาก

## 17. Security Controls

### 17.1 Password security

- ใช้ bcrypt ผ่าน helper
- ไม่เก็บ password ดิบ
- มี dummy password hash สำหรับกรณีไม่พบผู้ใช้ เพื่อลดความแตกต่างของเส้นทางตรวจรหัสผ่าน
- Login อ่านข้อมูลซ้ำภายใต้ lock ตาม implementation เพื่อรองรับการเปลี่ยนรหัสผ่าน/สถานะที่เกิดพร้อมกัน

Dummy hash ไม่ใช่หลักประกันว่า timing ทุกกรณีเท่ากันทั้งหมด

### 17.2 Rate limits ที่เคยเห็นในโค้ด

| จุด | ค่าที่เคยกำหนด |
|---|---|
| `/api` โดยรวม | 300 requests / 15 นาที / IP |
| Register Visitor | 5 requests / ชั่วโมง / IP |
| Verify Email | 30 requests / 15 นาที / IP |
| Login ต่อ IP | 30 failed requests / 15 นาที |
| Login ต่อ email | 5 failed requests / 15 นาที |

Login:

- `skipSuccessfulRequests: true`
- Email key สร้างจาก normalized email แล้ว hash
- ตรวจ schema ก่อนนำ email ไปสร้าง key

ต้องตรวจ limiter ของ Vendor, Resend, Forgot และ Reset จาก router ล่าสุด ไม่อนุมานจาก Visitor

Default store ที่เคยใช้เป็น memory ของ process:

- ไม่แชร์ข้าม instances
- Restart ทำให้ counters ใน memory หาย
- Deploy หลาย instances ต้องพิจารณา shared store
- ต้องตั้ง proxy/trust proxy ให้ตรง infrastructure จริง

### 17.3 Origin และ CORS

- Login, Refresh และ Logout มี `requireOrigin(frontendUrl)` ในโค้ดที่เคยตรวจ
- ตรวจ mutation endpoints อื่นจาก router ล่าสุด
- CORS อนุญาต Frontend origin ที่กำหนดและ credentials
- CORS ไม่ใช่สิ่งทดแทน Authentication/Authorization/CSRF controls
- อย่าปิด Origin check เพื่อแก้ปัญหา request จาก Postman หรือ Frontend
- อย่าสลับ `localhost` กับ `127.0.0.1` โดยไม่ปรับ configuration ให้สอดคล้องกัน

### 17.4 HTTP hardening

- Helmet
- JSON body limit 64 KiB
- Cookie parser
- Request ID
- Standard error handler
- `Cache-Control: no-store` บน Auth routes

โค้ด CORS ที่เคยส่งมีคอมเมนต์เรื่อง exposed headers แต่ยังไม่แสดง `exposedHeaders` ใน options ดังนั้นถ้า Frontend ต้องอ่าน `X-Request-Id` หรือ `Retry-After` ข้าม origin ให้ตรวจ configuration จริง

### 17.5 Logging

ห้าม log:

- Password
- OTP ดิบ
- Access token
- Refresh token
- Reset token
- SMTP password
- Database connection string

เคยมี debug statements ที่ตั้งใจให้เอาออก:

```js
console.log('DEV RESET TOKEN:', delivery.token);
console.error(appError);
```

Agent ต้องค้นหาและตรวจ logs ล่าสุด โดยรักษา structured logging ที่จำเป็นและไม่เปิดเผย secrets

## 18. Email และ Ethereal

Mailer ใช้ Nodemailer และ SMTP configuration

Environment variables ที่เคยใช้:

```text
SMTP_HOST
SMTP_PORT
SMTP_SECURE
SMTP_USER
SMTP_PASS
MAIL_FROM
```

Mailer ที่เคยตรวจ:

- ตรวจ required config
- ตรวจ port 1–65535
- `SMTP_SECURE` ต้องเป็น `true` หรือ `false`
- ใช้ `requireTLS: true`
- ตั้ง connection/greeting/socket timeouts
- ปิด file access และ URL access ของ Nodemailer
- ตรวจ SMTP accepted/rejected
- ห้ามใช้ Ethereal ใน production

Development เคยใช้:

```text
SMTP_HOST=smtp.ethereal.email
```

**Ethereal เป็นกล่องทดสอบ อีเมลจะไม่ถูกส่งต่อไป Gmail หรือกล่องจริงของผู้รับ** ต้องดูข้อความใน Ethereal หรือ preview URL

- SMTP accepted ไม่ได้หมายถึงผู้ใช้ได้รับอีเมลจริงใน inbox
- ห้ามสรุปว่า OTP จะเข้ามือถือหรือ Gmail เพียงเพราะกรอก email จริง
- ตรวจ SMTP provider ปัจจุบันก่อนอธิบายพฤติกรรม
- ห้ามใส่ SMTP credentials ในเอกสารหรือ repository
- รูปแบบ reset-password URL และตำแหน่ง token ในลิงก์ต้องตรวจ mailer ล่าสุด

ยังไม่มีหลักฐานยืนยัน durable queue/outbox และ retry delivery ที่ทนต่อ process crash

## 19. Error Contract

รูปแบบที่เคยทดสอบ:

```json
{
  "timestamp": "2026-11-21T00:00:00.000Z",
  "status": 401,
  "error": "AUTH_REQUIRED",
  "message": "Authentication is required",
  "path": "/api/auth/me",
  "requestId": "<request-id>",
  "details": []
}
```

Codes ที่ปรากฏใน implementation/tests:

| Code | ความหมาย |
|---|---|
| `AUTH_REQUIRED` | ขาดข้อมูล Authentication ที่จำเป็น |
| `INVALID_TOKEN` | Token หรือ Authorization header ไม่ถูกต้อง |
| `TOKEN_EXPIRED` | Access JWT หมดอายุ |
| `SESSION_EXPIRED` | Session ใช้ไม่ได้ตามกติกา service |
| `ACCOUNT_NOT_ACTIVE` | บัญชีไม่อยู่ในสถานะที่อนุญาต |
| `INVALID_EMAIL_OR_PASSWORD` | Login ไม่สำเร็จ |
| `EMAIL_ALREADY_EXISTS` | Email ถูกใช้แล้ว |
| `RESET_TOKEN_INVALID` | Reset token ใช้ไม่ได้ |
| `FORBIDDEN` | บทบาทไม่มีสิทธิ์ |
| `VALIDATION_ERROR` | Input ไม่ผ่าน validation |
| `RATE_LIMITED` | เกินขีดจำกัด request |
| `EVENT_NOT_FOUND` | ไม่พบงานที่ผู้ใช้มีสิทธิ์อ่าน |
| `ROUTE_NOT_FOUND` | ไม่มี endpoint |
| `INVALID_JSON` | JSON ไม่ถูกต้อง |
| `INTERNAL_SERVER_ERROR` | ข้อผิดพลาดภายใน |

ตรวจ HTTP status และ exact message ล่าสุดจาก source/tests อย่าเปลี่ยน code เพียงเพื่อให้ Frontend แสดงข้อความง่ายขึ้น

Unknown internal errors ต้องไม่เปิดเผย stack trace หรือรายละเอียดฐานข้อมูลแก่ client

## 20. Frontend Integration Requirements

### 20.1 Token storage

- Access token อยู่ใน memory
- Refresh token อยู่ใน HttpOnly cookie
- ไม่เก็บ tokens ใน localStorage หรือ sessionStorage
- ไม่อ่าน refresh token ด้วย JavaScript

### 20.2 Restore session

เมื่อโหลดหน้าใหม่:

1. เข้าสถานะ checking
2. เรียก Refresh พร้อม cookie
3. สำเร็จ → ตั้ง access token และ user
4. Session ใช้ไม่ได้ → guest
5. Network/server error → แสดงสถานะผิดพลาดตาม UX ที่ออกแบบ ไม่สรุปว่าเป็นรหัสผ่านผิด

Protected route ต้องรอ checking จบ ไม่รีบ redirect จนเกิดหน้า Login กระพริบ

### 20.3 Request handling

- ใช้ `credentials: 'include'` สำหรับ requests ที่ต้องรับ/ส่ง refresh cookie
- Protected API ส่ง Bearer token
- Handle 204 โดยไม่ parse JSON
- Disable submit ระหว่าง request
- รองรับ 429 และการรอ retry
- ไม่ retry mutation อย่างไม่มีเงื่อนไข

### 20.4 Refresh coordination

- หลายคำขอในแท็บเดียวต้องรอ refresh เดียวกัน
- ตรวจการประสานข้ามแท็บ เพราะ cookie ใช้ร่วมกัน
- ตรวจ React StrictMode ไม่ให้ restore session ส่ง refresh ซ้ำโดยไม่ตั้งใจ
- Retry protected request หลัง refresh ไม่เกินหนึ่งครั้ง
- ไม่ refresh ทุก 401 โดยไม่แยกบริบท
- 403 ไม่มีสิทธิ์ไม่ควรทำให้ Logout อัตโนมัติ
- ป้องกัน refresh response ที่มาช้าคืนสถานะ Login หลัง Logout

พฤติกรรมข้ามแท็บ, StrictMode และ Logout race **ยังไม่ได้ยืนยันครบจากผลทดสอบที่เห็น**

### 20.5 UX ที่ตกลง

- หน้า Register ปกติเป็น Visitor
- มีทางไปสมัคร Vendor
- Verify OTP แยกจาก Login
- OTP เป็น string และมี Resend
- Vendor เลือกหลายหมวดหลักใน V1
- Frontend validation ช่วย UX แต่ Backend เป็นแหล่งบังคับกติกา

## 21. Tests

### 21.1 Tests ชุดปกติที่ยืนยันผ่าน

| File | จำนวน |
|---|---:|
| `tests/auth-login.test.js` | 9 |
| `tests/auth-refresh.test.js` | 20 |
| `tests/auth-logout.test.js` | 10 |
| `tests/auth-reset-password.test.js` | 12 |
| `tests/auth-access-token.test.js` | 16 |
| `tests/app.test.js` | 4 |
| `tests/auth-register-vendor.test.js` | 11 |
| `tests/auth-http.test.js` | 13 |
| **รวม** | **95** |

Tests เหล่านี้มีทั้ง unit tests และ HTTP tests โดยหลายชุด mock Prisma หรือ Auth service

### 21.2 Integration ที่ยืนยันผ่านกับ PostgreSQL จริง

ไฟล์:

```text
backend/integration/auth.integration.js
```

7 กรณีที่มีผลผ่าน:

1. Refresh หมุน token และ reuse token เก่าเพิกถอน session จริง
2. Logout ทำให้ session นั้นใช้ไม่ได้ โดย session อื่นยังใช้ได้
3. Reset password เปลี่ยนรหัสจริงและเพิกถอน session เก่าทั้งหมด
4. JWT หมดอายุถูกปฏิเสธ แม้ session ยังใช้งานได้
5. สมัคร Vendor บันทึกบัญชี ร้าน หมวด และ OTP ครบ
6. สมัคร Vendor ล้มเหลวหลังเขียนข้อมูล แล้ว rollback ทั้งชุด
7. Refresh พร้อมกันด้วย token เดียวสำเร็จหนึ่งคำขอ และเพิกถอน session เมื่อพบ reuse

Integration นี้เรียก service จริงกับฐานข้อมูลจริง แต่ไม่ได้หมายความว่าทุกกรณีเป็น browser end-to-end test หรือส่ง SMTP จริง

### 21.3 Tests ที่ให้เพิ่มภายหลัง

```text
tests/require-role.test.js
tests/authorization-http.test.js
tests/organizer-events.service.test.js
tests/organizer-events.http.test.js
```

รวมถึง integration:

- Organizer เห็นเฉพาะงานของตัวเอง
- แบ่งหน้าโดยไม่ปนงานของคนอื่น
- รายละเอียดงานอ่านได้เฉพาะเจ้าของ

ต้องตรวจว่ามีไฟล์และ cases ครบจริง รวมถึงรันผลล่าสุด

### 21.4 คำสั่งที่ใช้

จาก `backend`:

```bash
npm run lint
npm test
npx vitest run --config vitest.integration.config.js
git diff --check
```

`npm test` เดิมไม่ได้รวมไฟล์ `.integration.js` โดยอัตโนมัติ ต้องใช้ config แยก

### 21.5 Test database

ใช้ฐานข้อมูลแยก:

```text
eventhub_test
```

Configuration:

```text
backend/.env.test
TEST_DATABASE_URL
backend/prisma.test.config.ts
```

การป้องกันที่เคยเพิ่ม:

- ตรวจ protocol ของ URL
- ตรวจ database name ใน URL ว่าตรง `eventhub_test`
- ปฏิเสธ query parameters ที่ใช้ override database ตาม guard
- ตรวจ `current_database()` ก่อนเปิดให้ cleanup ทำงาน
- Track email/IDs ที่ tests สร้าง
- Cleanup ตาม foreign-key order

ห้าม:

- ใช้ development/production database กับ integration cleanup
- นำ `.env.test` ขึ้น Git
- ปิด guard เพื่อให้ test รันผ่าน
- เปลี่ยน cleanup เป็นการลบข้อมูลทั้งฐาน

Neon test database เคย apply migrations:

```text
20261110172720_init
20261113022425_add_auth_sessions
```

ตรวจ migrations ใหม่ที่เพิ่มภายหลังด้วย

## 22. ข้อจำกัดและสิ่งที่ยังไม่ยืนยัน

1. ยังไม่ได้ audit source ล่าสุดทั้ง repository
2. จำนวน tests หลัง 95 + 7 ต้องยืนยันใหม่
3. ยังไม่มี coverage report ที่พิสูจน์ว่าทุก branch ของ Auth ถูกทดสอบ
4. OTP expiry, resend concurrency, attempt limits และ email delivery failure ไม่ได้มีหลักฐานทดสอบครบทุกกรณีในชุดที่ยืนยัน
5. Rate limiting แบบ memory ไม่พร้อมแชร์ข้ามหลาย instances
6. การส่งอีเมลหลัง commit ยังมีช่องว่างเมื่อ SMTP ล้มเหลวหรือ process หยุด
7. Production SMTP delivery ยังไม่ยืนยัน
8. Cross-site cookie deployment ยังไม่ยืนยัน
9. Multi-tab refresh coordination ยังไม่ยืนยัน
10. Frontend Logout/refresh race และ StrictMode behavior ต้องตรวจเพิ่ม
11. ไม่มีหลักฐานว่ามี MFA, social login หรือหน้าจัดการ sessions
12. ไม่มีหลักฐานยืนยัน cleanup job ของ OTP/session/token ที่หมดอายุ
13. Organizer provisioning และ temporary-password flow ต้องตรวจจากงานล่าสุด
14. Authorization ของทุก business API ยังไม่ถือว่าครบจากการมี `requireRole`
15. ไม่มีหลักฐาน deployment/CI checks ครบทุกชุด
16. การเปลี่ยน Git branch ไม่ได้เปลี่ยนหรือย้อนข้อมูล Neon อัตโนมัติ
17. ข้อมูลบัญชีทดสอบ manual อาจยังอยู่ใน development database แต่ห้ามเดารหัสผ่านจากตัวอย่างใน tests

## 23. สิ่งที่ Agent ห้ามเปลี่ยนโดยพลการ

ห้ามเปลี่ยนสิ่งต่อไปนี้โดยไม่มี requirement ชัดเจน การประเมินผลกระทบ และ tests รองรับ:

- Public roles ที่สมัครได้: Visitor และ Vendor เท่านั้น
- การกำหนด role ฝั่ง Backend
- การบังคับยืนยัน email ก่อนใช้บัญชีตามกติกาเดิม
- การตรวจ account status และ session บน protected API
- Access token TTL และ session TTL
- JWT algorithm, issuer, audience และ payload identity
- Refresh token rotation
- Reuse detection และ session revocation
- Fixed session expiry ให้กลายเป็น sliding expiry
- Logout ให้เหลือเพียงการลบ cookie โดยไม่ revoke session
- Reset password ให้ไม่เพิกถอน session เก่า
- Token/OTP single-use behavior
- OTP TTL และ attempt limits
- Password hashing และ 72-byte validation
- การเก็บ token/hash ในฐานข้อมูล
- HttpOnly cookie ให้กลายเป็น token ใน localStorage หรือ JSON response
- Origin check หรือ rate limits เพื่อแก้ปัญหาการทดสอบเฉพาะหน้า
- Transaction boundaries และ lock ordering ที่รักษา consistency
- การส่ง OTP/reset token ดิบกลับ API หรือ logs
- การใช้ trusted user identity แทน owner ID ที่ client ส่ง
- Bigint IDs แบบ string ใน API
- Standard error codes/response shape โดยไม่ประสาน Frontend
- Test database guards
- Migrations ที่ใช้ไปแล้ว โดยแก้ไฟล์เก่าแทน migration ใหม่
- การเปิด Organizer registration หรือเพิ่ม Admin role/UI โดยไม่ได้ตกลง
- การอนุญาตหมวดย่อย Vendor ใน V1 โดยไม่ปรับ contract, seed, validation และ UI ร่วมกัน

ห้ามทำให้ tests ผ่านด้วยการลบ security assertions, mock ข้ามพฤติกรรมสำคัญ หรือเปลี่ยน expected results ให้ยอมรับข้อบกพร่อง

## 24. ขั้นตอนสำหรับ Agent ก่อนเริ่มพัฒนาต่อ

1. ตรวจ `git status`, branch และงานที่ยังไม่ commit
2. อ่าน instructions ของ repository
3. อ่าน Auth router/service/schema/config และ Prisma schema ล่าสุด
4. เทียบ API contract กับ implementation
5. ตรวจ Frontend API client และ Auth provider ว่าใช้ response/error contract เดียวกัน
6. ตรวจ environment variable names โดยไม่เปิดเผยค่าลับ
7. รัน lint และ tests ที่เกี่ยวข้อง
8. รัน integration เฉพาะเมื่อ test database ผ่าน guards
9. บันทึก baseline: commit, คำสั่ง, จำนวน tests, ผลผ่าน/ไม่ผ่าน
10. ระบุช่องว่างระหว่างเอกสารนี้กับ source ก่อนแก้ behavior
11. แก้ตามขอบเขตงาน พร้อม tests ที่พิสูจน์พฤติกรรมและ security boundary
12. รายงานสิ่งที่เปลี่ยน เหตุผล ผลทดสอบ และข้อจำกัดที่ยังเหลือ

หาก source กับเอกสารขัดกัน ให้ตรวจ API contract, tests และประวัติการแก้ไขเพื่อหาข้อกำหนดที่ตั้งใจไว้ ไม่ถือว่า source ถูกเสมอหรือเอกสารนี้ใหม่กว่าเสมอ

## 25. เกณฑ์รักษาความถูกต้องของระบบ

หลังแก้ไขงานที่กระทบ Auth ต้องยังยืนยันได้ว่า:

- ผู้สมัครกำหนด role เองไม่ได้
- ผู้ใช้ที่ยังไม่ยืนยัน email ไม่ข้ามกติกา Login
- Password และ token ดิบไม่รั่วใน response/logs
- JWT หมดอายุหรือผิด signature ใช้ไม่ได้
- Session ถูก revoke แล้ว JWT ที่ยังไม่หมดอายุก็ใช้ไม่ได้
- บัญชีไม่ ACTIVE ใช้ protected API ไม่ได้
- Refresh token หมุนและ token เก่าใช้ซ้ำไม่ได้
- Reuse เพิกถอน session และการเพิกถอนถูก commit จริง
- Logout กระทบ session ปัจจุบันตามขอบเขตเดิม
- Reset password ทำให้ credentials/session เก่าใช้ไม่ได้ตามกติกา
- Vendor registration ล้มเหลวแล้วไม่เหลือข้อมูลครึ่งชุด
- Role ที่ไม่อนุญาตเข้าถึง endpoint ไม่ได้
- Organizer อ่านข้อมูลจัดการของคนอื่นไม่ได้
- Frontend จัดการ refresh โดยไม่ทำให้ session ถูก revoke จากคำขอซ้ำของตัวเอง
- Tests ไม่เขียนหรือลบข้อมูล development/production โดยไม่ตั้งใจ

**เอกสารนี้เป็นข้อมูลส่งมอบเพื่อรักษาเจตนาของระบบเดิม Agent ต้องตรวจ source ล่าสุดและใช้ผลทดสอบจริงประกอบก่อนสรุปว่างาน Authentication พร้อมใช้งานในสภาพแวดล้อมใด**