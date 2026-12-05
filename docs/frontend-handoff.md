# EventHub — Frontend Development Handoff

เอกสารส่งต่องานพัฒนา Frontend และระบบที่เกี่ยวข้องสำหรับ AI Coding Agent ที่จะรับผิดชอบการพัฒนาโปรเจกต์ EventHub ต่อ

เอกสารนี้สรุป Architecture, Implementation, Business Rules, API Integration, Testing, ข้อผิดพลาดที่เคยเกิดขึ้น และงานที่ยังต้องดำเนินการ โดยอ้างอิงจากการพัฒนาร่วมกันจนถึงวันที่ 5 ธันวาคม 2026

---

## 1. Important Notice for AI Coding Agent

### 1.1 อ่านก่อนเริ่มพัฒนา

Repository นี้พัฒนาโดยสมาชิกสองคน ได้แก่

- **Ammie (Person A)** รับผิดชอบ Authentication, Shared Components, Public และ Visitor
- **นิหน่อย (Person B)** รับผิดชอบ Organizer, Vendor และ Payment

ภายหลังมีการรวมงานระหว่างสมาชิก และนิหน่อยได้ใช้ Gemini Agent ช่วยพัฒนาระบบเพิ่มเติม

ดังนั้น Source Code ใน Repository ล่าสุดอาจมีรายละเอียดแตกต่างจากเอกสารนี้ โดยเฉพาะ Routing, Payment, Organizer, Vendor และ Shared Components

AI Coding Agent ต้องดำเนินการดังต่อไปนี้ก่อนแก้ไขระบบ

1. ตรวจสอบ Branch และ Commit ล่าสุด
2. ตรวจสอบไฟล์ที่มีการแก้ไขแต่ยังไม่ได้ Commit
3. อ่าน Repository และ Source Code ปัจจุบัน
4. อ่าน Prisma Schema และ Migration ล่าสุด
5. อ่าน API Contract
6. ตรวจสอบระบบที่นิหน่อยและ Gemini Agent พัฒนาเพิ่มเติม
7. ตรวจสอบ Automated Tests และผล Build ปัจจุบัน
8. เปรียบเทียบ Implementation กับ Requirement ในเอกสารนี้
9. ระบุส่วนที่เสร็จแล้ว ส่วนที่ทำซ้ำกัน และส่วนที่ยังขาด
10. รักษาการทำงานของระบบเดิมที่ทดสอบผ่านแล้ว

ห้ามสรุปว่าฟังก์ชันใดยังไม่มีเพียงเพราะเอกสารนี้ไม่ได้กล่าวถึง

ห้ามสร้างระบบซ้ำกับสิ่งที่มีอยู่ใน Repository

หาก Source Code และเอกสารขัดแย้งกัน ให้ตรวจสอบสาเหตุและแยก Requirement ทางธุรกิจออกจากรายละเอียด Implementation ก่อนตัดสินใจแก้ไข

### 1.2 ระดับสถานะที่ใช้ในเอกสาร

| สถานะ | ความหมาย |
|---|---|
| Implemented & Tested | มีการพัฒนาและผู้พัฒนารายงานผลทดสอบผ่านแล้ว |
| Implemented | มี Implementation แต่ยังไม่มีหลักฐานว่าทดสอบครบทุกกรณี |
| Prepared | มีการเตรียมโค้ดหรือแนวทางไว้ แต่ยังต้องตรวจว่าถูกนำเข้า Repository แล้วหรือยัง |
| Partially Implemented | พัฒนาบางส่วนแล้ว |
| Pending | งานที่ยังต้องดำเนินการตามข้อมูลล่าสุดในแชต |
| Verify After Merge | ต้องตรวจสอบ Repository ล่าสุดอีกครั้งหลังรวมงาน |

สถานะทั้งหมดเป็นข้อมูล ณ ช่วงเวลาที่พัฒนาในแชตนี้ และอาจเปลี่ยนแปลงภายหลัง

---

# 2. Project Overview

## 2.1 Project Name

EventHub — Event Management Website

## 2.2 Project Objectives

แพลตฟอร์มสำหรับจัดการอีเวนต์ที่รองรับผู้ใช้งานหลายบทบาทภายในระบบเดียวกัน

ความสามารถหลักของระบบประกอบด้วย

- ค้นหาอีเวนต์
- ดูรายละเอียดอีเวนต์
- บันทึกอีเวนต์ที่สนใจ
- สมัครสมาชิก
- ยืนยันอีเมลผ่าน OTP
- จองตั๋วเข้าร่วมงาน
- ชำระเงินค่าตั๋ว
- แสดงตั๋วและ QR Code สำหรับเข้างาน
- สมัครร้านค้าเข้าร่วมอีเวนต์
- เลือกและจองบูธ
- ชำระเงินค่าบูธ
- จัดการร้านค้าและสินค้า
- จัดการอีเวนต์โดย Organizer
- ตรวจสอบใบสมัครร้านค้า
- จัดการประเภทตั๋ว
- ตรวจสอบการเข้างาน
- ดูข้อมูลสรุปและ Analytics

## 2.3 User Roles

| Role | รายละเอียด |
|---|---|
| Guest | ผู้เข้าชมทั่วไปที่ยังไม่ได้เข้าสู่ระบบ |
| VISITOR | ผู้ใช้ที่ค้นหาและจองตั๋วเข้าร่วมงาน |
| VENDOR | ร้านค้าที่สมัครเข้าร่วมอีเวนต์และจองบูธ |
| ORGANIZER | ผู้จัดงานที่มีสิทธิ์จัดการอีเวนต์ของตนเอง |

Guest เป็นสถานะของผู้ที่ยังไม่ได้เข้าสู่ระบบ

ระบบเดิมไม่มี Admin UI สำหรับผู้ใช้งานทั่วไป โดยบัญชี Organizer สามารถจัดเตรียมผ่านระบบหลังบ้านหรือ Seed Script

---

# 3. Original Team Responsibilities

## 3.1 Person A — Ammie

รับผิดชอบส่วนกลางและระบบของ Visitor

### Authentication

- AuthProvider
- API Client
- Login
- Register Visitor
- Register Vendor
- Verify Email OTP
- Resend OTP
- Forgot Password
- Reset Password
- Refresh Session
- Logout
- Protected Routes

### Shared and Public

- Public Navbar
- Role-aware Navbar
- Shared Footer
- Shared UI Components
- Home
- About
- Events
- Event Detail
- Public Events API
- Favorites

### Visitor

- Visitor Navbar
- Visitor Layout
- Profile
- Ticket Selection
- Ticket Booking
- Ticket Orders
- Order History
- Order Detail
- Ticket Cancellation
- Ticket Issuance
- My Tickets
- Ticket Detail
- QR Code สำหรับเข้างาน

### Shared Backend Infrastructure

- Authentication Middleware
- Authorization Middleware
- Error Handling
- Idempotency-Key
- Prisma Migration ที่เกี่ยวข้อง
- Automated Tests

## 3.2 Person B — นิหน่อย

รับผิดชอบส่วน Organizer, Vendor และ Payment

### Organizer

- Organizer Layout
- Organizer Dashboard
- My Events
- Event Workspace
- Vendor Applications
- Booths Management
- Tickets Management
- Analytics UI

### Vendor

- Vendor Layout
- Vendor Dashboard
- Shop Profile
- Products
- Vendor Events
- Booth Selection
- Applications
- Payment
- Refund UI

### Payment

รับผิดชอบระบบชำระเงินส่วนกลางสำหรับ

- Vendor Booth Payment
- Visitor Ticket Payment

AI Coding Agent ที่รับผิดชอบ Repository ทั้งหมดสามารถพัฒนาข้ามส่วนเดิมของสมาชิกได้ แต่ต้องตรวจสอบ Implementation ล่าสุดและรักษาเส้นทางการทำงานของแต่ละระบบ

---

# 4. Technology Stack

## 4.1 Frontend

| Technology | Usage |
|---|---|
| React | Component-based UI |
| JavaScript | ภาษาหลักของ Frontend |
| React Router DOM | Client-side Routing |
| Vite | Development Server และ Build |
| Tailwind CSS | Styling |
| CSS | Custom Styles และ Animation |
| React Context | Authentication และ Shared State |
| Fetch API | ติดต่อ Backend |
| qrcode.react | สร้าง QR Code สำหรับตั๋ว |
| ESLint | ตรวจสอบคุณภาพโค้ด |

โปรเจกต์ใช้ React ร่วมกับ JavaScript และ JSX

ให้รักษาโครงสร้างและ Toolchain ปัจจุบันไว้ เว้นแต่มี Requirement ใหม่ที่ชัดเจน

### Frontend Dependencies ที่เคยใช้งาน

- React 19
- React Router DOM 7
- Tailwind CSS 4
- Vite 8
- ESLint 10
- qrcode.react 4

ตรวจสอบเวอร์ชันจริงจาก `frontend/package.json` และ `frontend/package-lock.json`

## 4.2 Backend

| Technology | Usage |
|---|---|
| Node.js | Runtime |
| Express 5 | REST API |
| Prisma | ORM |
| Prisma Migrate | Database Migration |
| PostgreSQL | Relational Database |
| Neon | Shared Cloud Database |
| Zod | Request Validation |
| bcrypt | Password Hashing |
| jsonwebtoken | Access Token |
| cookie-parser | Refresh Token Cookie |
| cors | Cross-origin Configuration |
| helmet | HTTP Security Headers |
| express-rate-limit | Rate Limiting |
| nodemailer | Email และ OTP |
| Vitest | Automated Tests |

## 4.3 Development Environment

Environment เดิมของ Ammie

- macOS
- MacBook Air M3
- VS Code
- Terminal ใช้ zsh
- Node.js ผ่าน Homebrew
- DBeaver
- Postman
- Git และ GitHub

Local Project Path เดิม

```text
~/Desktop/event-management-website
```

Development URLs

```text
Frontend  http://localhost:5173
Backend   http://localhost:3000
API       http://localhost:3000/api
```

---

# 5. Repository Structure

โครงสร้างสำคัญที่เคยใช้งานในโปรเจกต์

```text
event-management-website/
├── backend/
│   ├── package.json
│   ├── prisma.config.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seeds/
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── prisma.js
│   │   ├── auth/
│   │   ├── categories/
│   │   ├── config/
│   │   ├── events/
│   │   ├── favorites/
│   │   ├── generated/
│   │   ├── middleware/
│   │   ├── mocks/
│   │   ├── services/
│   │   ├── ticket-orders/
│   │   ├── tickets/
│   │   └── utils/
│   └── tests/
├── frontend/
│   ├── index.html
│   ├── index.js
│   ├── style.css
│   ├── package.json
│   ├── package-lock.json
│   └── src/
│       ├── api/
│       ├── components/
│       │   └── ui/
│       ├── pages/
│       │   └── vendorPage/
│       ├── routes/
│       └── styles/
└── docs/
    └── api-contract.md
```

หลัง Merge อาจมีโฟลเดอร์เพิ่มเติมเกี่ยวกับ Organizer, Vendor, Payment และระบบอื่น ๆ

Agent ต้องตรวจโครงสร้างจริงก่อนสร้างไฟล์ใหม่

---

# 6. Frontend Architecture

## 6.1 Architecture Overview

Frontend ใช้ React แบบ Single Page Application

```mermaid
flowchart TD
    Browser[Browser] --> Router[React Router]
    Router --> Auth[AuthProvider]
    Auth --> Favorites[FavoritesProvider]
    Favorites --> Layout[Role Layout]
    Layout --> Page[Page Components]
    Page --> UI[Shared UI Components]
    Page --> Client[API Clients]
    Client --> Express[Express REST API]
    Express --> Middleware[Authentication and Validation]
    Middleware --> Service[Business Services]
    Service --> Prisma[Prisma ORM]
    Prisma --> Neon[Neon PostgreSQL]
```

หลักการออกแบบที่ต้องรักษา

- Page Component รับผิดชอบการแสดงผลและ Interaction
- API Client รับผิดชอบการสื่อสารกับ Backend
- AuthProvider รับผิดชอบ Session และ Authenticated Requests
- Shared Components ใช้ร่วมกันระหว่างหน้า
- Backend Service รับผิดชอบ Business Logic
- Backend เป็นผู้ตรวจสอบสิทธิ์และความถูกต้องของข้อมูล
- Database เป็นแหล่งข้อมูลหลักของระบบ

## 6.2 Application Entry Point

ไฟล์สำคัญ

```text
frontend/index.js
```

ไฟล์นี้รับผิดชอบ

- Import Global CSS
- Import Page Components
- กำหนด React Router
- กำหนด Layout
- กำหนด Protected Routes
- Mount AuthProvider
- Mount Shared Providers
- Render Application
- ตรวจสอบ Backend Health

ใน Implementation เดิม ไฟล์นี้ใช้ `createElement()` เนื่องจากเป็นไฟล์ `.js`

ตัวอย่าง

```js
createElement(Route, {
    path: '/events',
    element: createElement(Home, null, createElement(Events)),
})
```

หากต้องการเปลี่ยนไปใช้ JSX ต้องตรวจการตั้งค่า Vite และนามสกุลไฟล์ก่อน

อย่าเปลี่ยน Entry Point หรือสร้าง Router ซ้อนโดยไม่มีเหตุผล

## 6.3 State Management

ระบบเดิมใช้

- `useState`
- `useEffect`
- `useRef`
- `useCallback`
- React Context
- React Router State
- URL Search Parameters
- `sessionStorage` เฉพาะบางกรณี เช่น Idempotency-Key

ยังไม่มี Requirement ที่จำเป็นต้องเพิ่ม Redux หรือ State Management Library ใหม่

## 6.4 Data Fetching

หลักการที่ต้องรักษา

- Public Request เรียก API Client ที่ใช้ Backend Base URL
- Protected Request เรียกผ่าน `authenticatedFetch`
- ใช้ `AbortController` สำหรับ Request ที่อาจถูกยกเลิกเมื่อ Component Unmount
- รองรับ Loading, Empty, Error และ Success State
- ไม่แสดงข้อมูลของบัญชีเดิมหลัง Logout หรือเปลี่ยนบัญชี
- ไม่ Fetch ซ้ำโดยไม่มีเหตุผล
- หลีกเลี่ยง Race Condition ระหว่างการเปลี่ยนหน้าและตัวกรอง
- รองรับ Pagination ของ Backend

React StrictMode อาจทำให้ Effect ถูกเรียกซ้ำระหว่าง Development

ห้ามสร้าง Order, Payment หรือทำ Mutation ที่มีผลต่อฐานข้อมูลผ่าน Effect โดยไม่มีการควบคุมที่เหมาะสม

---

# 7. Routing

## 7.1 Public Routes

เส้นทางที่เคยมีในระบบ

| Path | Page | Access |
|---|---|---|
| `/` | Home | Public |
| `/home` | Redirect ไป `/` | Public |
| `/about` | About | Public |
| `/events` | Events | Public |
| `/events/:slug` | Event Detail | Public |
| `/login` | Login | Public |
| `/register` | Register Visitor | Public |
| `/register/vendor` | Register Vendor | Public |
| `/verify-email` | Verify Email | Public |

ตรวจสอบ Route ล่าสุดหลัง Merge ก่อนเพิ่มเส้นทางใหม่

## 7.2 Visitor Routes

| Path | Page | Access |
|---|---|---|
| `/profile` | Profile | VISITOR |
| `/favorites` | Favorites | ตรวจสิทธิ์ตาม Contract ล่าสุด |
| `/events/:slug/tickets` | Select Ticket | VISITOR หรือมีขั้นตอนให้ Login ก่อนจอง |
| `/my-tickets` | My Tickets | VISITOR |
| `/my-tickets/:ticketId` | Ticket Detail | VISITOR เจ้าของตั๋ว |
| `/orders` | Order History | VISITOR |
| `/orders/:orderId` | Order Detail | VISITOR เจ้าของคำสั่งซื้อ |

สถานะของ `/orders/:orderId` ต้องตรวจสอบว่าชุดโค้ดล่าสุดถูกติดตั้งและ Merge แล้วหรือยัง

## 7.3 Vendor Routes

Route ที่เคยมี

```text
/vendor-search-event
/vendor-event
/vendors/:id
/vendors/:id/edit
/vendors/:id/reservation
```

นิหน่อยอาจเพิ่มหรือปรับ Route เหล่านี้แล้วหลัง Merge

Requirement สำคัญ

- Visitor ต้องไม่สามารถใช้งานหน้าหลักเฉพาะ Vendor ได้
- Vendor Dashboard และหน้าจัดการร้านค้าต้องตรวจ Role
- Vendor ต้องจัดการเฉพาะร้านค้าของตัวเอง
- หน้าร้านค้าสาธารณะสามารถเปิดให้ Role อื่นดูได้หากเป็น Requirement
- ต้องแยกหน้าร้านค้าสาธารณะออกจากหน้าจัดการร้านค้า
- การเปลี่ยน ID ใน URL ต้องไม่ทำให้เข้าถึงข้อมูลส่วนตัวของร้านค้าอื่นได้

## 7.4 Organizer Routes

ตรวจสอบ Implementation ล่าสุดจาก Branch ที่ Merge

Requirement เดิม

- Organizer ต้องเข้าสู่ระบบผ่าน Login ปกติได้
- Organizer ต้องเข้าถึงอีเวนต์ที่ตัวเองเป็นเจ้าของเท่านั้น
- Organizer Dashboard และ Event Workspace ต้องตรวจ Role
- Organizer Profile ต้องเชื่อมกับ User Account
- การเปลี่ยน URL หรือ Event ID ต้องไม่ทำให้จัดการงานของ Organizer คนอื่นได้

## 7.5 ProtectedRoute

ไฟล์

```text
frontend/src/routes/ProtectedRoute.jsx
```

พฤติกรรมเดิม

| Condition | Behaviour |
|---|---|
| กำลังตรวจ Session | แสดง Loading |
| เกิด Session Error | แสดง Error |
| ยังไม่ได้ Login | Redirect ไป Login |
| Role ไม่ตรง | แสดงข้อความไม่มีสิทธิ์ |
| ผ่านการตรวจ | Render Component |

เมื่อ Redirect ไป Login ต้องรองรับการเก็บปลายทางเดิมใน `returnTo` ตามความเหมาะสม

ต้องตรวจสอบว่า `returnTo` เป็นเส้นทางภายในแอปและเป็นหน้าที่ผู้ใช้มีสิทธิ์เข้าถึง

การตรวจสิทธิ์ใน Frontend มีไว้เพื่อควบคุมการเข้าหน้าและประสบการณ์ผู้ใช้

Backend ต้องตรวจ Authentication, Role และ Ownership ซ้ำทุกครั้ง

---

# 8. Layouts, Navbar and Footer

## 8.1 Shared Components

ไฟล์สำคัญเดิม

```text
frontend/src/components/
├── SiteNavbar.jsx
├── SiteNavbar.css
├── RoleNavbar.jsx
├── VisitorNavbar.jsx
├── VendorNavbar.jsx
├── VisitorLayout.jsx
├── SiteFooter.jsx
└── sidebarLayout.jsx
```

ตรวจสอบ Organizer Layout และ Vendor Layout ล่าสุดหลัง Merge

## 8.2 Role-aware Navbar Requirement

เป็น Requirement สำคัญที่เคยเกิด Bug และต้องรักษาไว้

เมื่อผู้ใช้ Login แล้วกดโลโก้ EventHub เพื่อกลับหน้า Home ต้องคง Navbar ของ Role เดิม

| สถานะผู้ใช้ | Navbar ที่ควรแสดง |
|---|---|
| Guest | Public Navbar |
| VISITOR | Visitor Navbar |
| VENDOR | Vendor Navbar |
| ORGANIZER | Organizer Navigation ตาม Layout ที่ตกลงร่วมกัน |

หน้า Home สามารถใช้เนื้อหาสาธารณะร่วมกันได้

Navbar ต้องอ้างอิงสถานะผู้ใช้จาก AuthProvider แม้ URL จะเป็น `/`

ห้ามกำหนด Navbar จาก URL เพียงอย่างเดียว

ระหว่างตรวจ Session หลัง Refresh ต้องป้องกันการแสดง Guest Navbar ชั่วคราวโดยไม่จำเป็น

## 8.3 Visitor Layout

ไฟล์

```text
frontend/src/components/VisitorLayout.jsx
```

หน้าที่

- แสดง Visitor Navbar
- แสดงเนื้อหาผ่าน `Outlet`
- แสดง Shared Footer
- รักษา Layout ร่วมกันของหน้าส่วนตัว

หน้าที่อยู่ใต้ VisitorLayout ไม่ควรสร้าง Navbar หรือ Footer ซ้ำ

## 8.4 Footer Requirement

ไฟล์

```text
frontend/src/components/SiteFooter.jsx
```

Footer มีส่วน Contact Us สำหรับผู้เข้าชมทั่วไป

Requirement เดิม

| ผู้ใช้งาน | แสดง Contact Us |
|---|---|
| Guest | แสดง |
| VISITOR | ซ่อน |
| VENDOR | ซ่อน |
| ORGANIZER | ซ่อน |

หากผู้ใช้ Login แล้วกดโลโก้กลับหน้า Home ต้องยังคงซ่อน Contact Us

เคยใช้ Prop ลักษณะดังนี้

```jsx
<SiteFooter showContact={false} />
```

Agent ต้องตรวจทุก Layout เพื่อป้องกัน Footer แสดงผิด Role

สถานะการส่งข้อความ Contact Us ไป Backend ยังต้องตรวจสอบ

---

# 9. Authentication Integration

รายละเอียดระบบ Authentication เชิงลึกควรอ่านร่วมกับ

```text
docs/auth-handoff.md
docs/api-contract.md
```

หากไฟล์ Auth Handoff ยังไม่ได้สร้าง ให้ตรวจ Source Code และ Authentication Tests โดยตรง

## 9.1 AuthProvider

ไฟล์

```text
frontend/src/api/AuthProvider.jsx
```

เป็นศูนย์กลางการจัดการสถานะผู้ใช้และ Session

ความรับผิดชอบ

- เก็บข้อมูลผู้ใช้ปัจจุบัน
- เก็บ Access Token ตามกลไกที่ระบบกำหนด
- Restore Session เมื่อ Refresh หน้าเว็บ
- เริ่ม Session หลัง Login
- ล้าง Session หลัง Logout
- จัดการ Session Error
- Refresh Access Token
- รองรับ Authenticated Requests
- ป้องกันการใช้ Response ของ Session เก่ากับบัญชีใหม่

Context ที่เคยใช้งานประกอบด้วย

```js
const {
    user,
    accessToken,
    authStatus,
    isCheckingSession,
    sessionError,
    startSession,
    clearSession,
    authenticatedFetch,
} = useAuth();
```

ตรวจสอบชื่อ Property และ Function ล่าสุดก่อนใช้งาน

## 9.2 Authentication Status

สถานะที่เคยใช้ในระบบ

```text
checking
authenticated
unauthenticated
```

Agent ต้องแยกกรณีต่อไปนี้ออกจากกัน

- ยังตรวจ Session ไม่เสร็จ
- ไม่มี Session
- Session หมดอายุ
- Session ถูกเพิกถอน
- Backend หรือ Network มีปัญหา

ห้ามตัดสินว่าผู้ใช้ออกจากระบบทันทีเพียงเพราะ Network Request ล้มเหลว

## 9.3 Access Token and Refresh Token

Architecture เดิม

- Access Token เป็น JWT
- Access Token มีอายุสั้น
- Refresh Token ใช้ HttpOnly Cookie
- Backend มี Session Store
- รองรับ Refresh Token Rotation
- Logout สามารถเพิกถอน Session ได้

Requirement ที่ต้องรักษา

- ไม่เก็บ Refresh Token ใน JavaScript
- ไม่เก็บรหัสผ่านใน Local Storage
- ไม่เปิดเผย Access Token ใน Console หรือ Error
- ไม่สร้าง Authentication Store ซ้ำในแต่ละหน้า
- ไม่เปลี่ยนระบบ Session โดยไม่ตรวจผลกระทบ
- ป้องกัน Refresh Token Race Condition

## 9.4 Authenticated Fetch

Protected API ต้องใช้ Wrapper จาก AuthProvider

ตัวอย่าง

```js
const { authenticatedFetch } = useAuth();

const response = await authenticatedFetch(
    '/api/me/tickets',
    {
        method: 'GET',
        signal,
    },
);
```

Wrapper เดิมรับ Path ที่ขึ้นต้นด้วย `/api/` และเติม Backend Base URL ให้อัตโนมัติ

ห้ามส่ง Absolute URL ซ้ำหาก Wrapper ยังมีพฤติกรรมนี้

Wrapper รองรับการจัดการ Access Token, Refresh Session และ Retry ตามกลไกเดิม

เมื่อ Retry Mutation ต้องรักษา Request Body และ Idempotency-Key เดิม

## 9.5 Login and Registration

ไฟล์สำคัญ

```text
frontend/src/pages/login.jsx
frontend/src/pages/register.jsx
frontend/src/pages/register-vendor.jsx
frontend/src/pages/verify-email.jsx
frontend/src/api/authApi.js
```

Registration Flow

1. ผู้ใช้กรอกข้อมูล
2. Frontend ตรวจสอบข้อมูลเบื้องต้น
3. Backend ตรวจสอบข้อมูลด้วย Zod
4. สร้างบัญชีและจัดเก็บ Password Hash
5. ส่ง OTP ทางอีเมล
6. ผู้ใช้ยืนยัน OTP
7. บัญชีเปลี่ยนสถานะตามระบบ Authentication
8. ผู้ใช้ Login

รองรับ Visitor และ Vendor Registration

Vendor ต้องเลือกหมวดหมู่ร้านค้าตาม API Contract

หน้าสมัครสมาชิกหลักเป็นของ Visitor และมีลิงก์ไปหน้าสมัคร Vendor

Organizer ใช้หน้า Login เดียวกับ Role อื่น แต่บัญชีถูกจัดเตรียมผ่านช่องทางที่กำหนดไว้

## 9.6 Forgot and Reset Password

Backend เคยพัฒนา Endpoint ดังต่อไปนี้แล้ว

```text
POST /api/auth/forgot-password
POST /api/auth/reset-password
```

มี Automated Tests ฝั่ง Backend

อย่างไรก็ตาม Requirement ล่าสุดในแชตนี้เคยลดขอบเขต Frontend ของ Forgot Password ให้เป็นเพียง Mockup เนื่องจากข้อจำกัดด้านเวลา

Agent ต้องตรวจสอบ Requirement และ Implementation หลัง Merge

หากหน้ายังเป็น Mockup ต้องแสดงสถานะให้ชัดเจน และห้ามอ้างว่าส่งอีเมลหรือเปลี่ยนรหัสผ่านสำเร็จทั้งที่ไม่ได้เรียก Backend จริง

---

# 10. API Client Architecture

## 10.1 API Base URL

Frontend เคยใช้การกำหนด Base URL ดังนี้

```js
const API_URL = (
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000'
).replace(/\/+$/, '');
```

Environment Variable

```text
VITE_API_URL
```

ข้อกำหนด

- ไม่ Hardcode Production URL หลายตำแหน่ง
- ตรวจสอบว่า Base URL และ API Path ไม่ต่อ `/api` ซ้ำ
- ไม่ใส่ Database URL, JWT Secret หรือ SMTP Credentials ใน `VITE_*`
- Environment Variable ที่ขึ้นต้นด้วย `VITE_` สามารถเข้าถึงได้จาก Client Bundle

## 10.2 Important API Client Files

```text
frontend/src/api/
├── AuthProvider.jsx
├── FavoritesProvider.jsx
├── authApi.js
├── eventsApi.js
├── eventDetailApi.js
├── favoritesApi.js
├── upcomingEvents.js
├── ticketsApi.js
├── myTicketsApi.js
├── ticketOrdersApi.js
└── orderHistoryApi.js
```

ตรวจสอบการมีอยู่ของแต่ละไฟล์อีกครั้ง โดยเฉพาะไฟล์ล่าสุดที่เกี่ยวข้องกับ Order History และ Cancellation

| File | Responsibility |
|---|---|
| `authApi.js` | Authentication API |
| `AuthProvider.jsx` | Session และ authenticatedFetch |
| `eventsApi.js` | Public Events List |
| `eventDetailApi.js` | Public Event Detail |
| `favoritesApi.js` | Favorites API |
| `FavoritesProvider.jsx` | Shared Favorites State |
| `upcomingEvents.js` | Logic สำหรับ Upcoming Events |
| `ticketsApi.js` | Public Ticket Types |
| `myTicketsApi.js` | My Tickets และ Ticket Detail |
| `ticketOrdersApi.js` | Create Ticket Order |
| `orderHistoryApi.js` | List, Detail และ Cancel Ticket Order |

## 10.3 API Conventions

- Base Path เป็น `/api`
- ใช้ JSON
- ใช้ Camel Case ใน API Response
- Database ใช้ Snake Case
- ID ที่มาจาก BigInt ต้องส่งเป็น String
- วันที่ใช้ ISO 8601
- จำนวนเงินส่งเป็น Number หน่วยบาทตาม API Contract เดิม
- List Endpoint รองรับ Pagination

ตัวอย่าง List Response

```json
{
    "data": [],
    "meta": {
        "page": 1,
        "pageSize": 20,
        "totalItems": 0,
        "totalPages": 0
    }
}
```

ตัวอย่าง Detail Response

```json
{
    "data": {
        "id": "101"
    }
}
```

## 10.4 Error Handling

รูปแบบ Error เดิม

```json
{
    "timestamp": "2026-12-05T10:00:00.000Z",
    "status": 409,
    "error": "INVALID_STATE",
    "message": "This order cannot be cancelled",
    "path": "/api/ticket-orders/5/cancel",
    "requestId": "request-id",
    "details": []
}
```

Frontend ต้องรองรับ

| HTTP Status | การแสดงผล |
|---|---|
| 400 | Request ไม่ถูกต้อง |
| 401 | Session หรือ Authentication มีปัญหา |
| 403 | ไม่มีสิทธิ์ |
| 404 | ไม่พบข้อมูล |
| 409 | Business Rule Conflict |
| 415 | Content-Type ไม่ถูกต้อง |
| 422 | Validation Error |
| 429 | ส่งคำขอถี่เกินไป |
| 500–599 | Server Error |

ควรใช้ Error Code เพื่อเลือกข้อความภาษาไทยที่เหมาะสม

ห้ามแสดง Stack Trace หรือ Internal Error ที่มีข้อมูลอ่อนไหวแก่ผู้ใช้

รองรับ `Retry-After` เมื่อ Backend ส่งกลับมา

---

# 11. Public Events

## 11.1 Important Files

Frontend

```text
frontend/src/pages/home.jsx
frontend/src/pages/about.jsx
frontend/src/pages/events.jsx
frontend/src/pages/event-detail.jsx
frontend/src/pages/event-summary.jsx
frontend/src/pages/event-detail.css
frontend/src/components/EventCard.jsx
frontend/src/components/EventResults.jsx
frontend/src/api/eventsApi.js
frontend/src/api/eventDetailApi.js
frontend/src/api/upcomingEvents.js
```

Backend

```text
backend/src/events/public-events.routes.js
backend/src/events/public-events.schemas.js
backend/src/events/public-events.service.js
backend/src/events/public-event-detail.js
```

## 11.2 Public Events List

Endpoint

```http
GET /api/events
```

ตัวกรองที่เคยพัฒนา

| Query | Description |
|---|---|
| `page` | หน้าปัจจุบัน |
| `pageSize` | จำนวนรายการต่อหน้า |
| `q` | คำค้นหา |
| `categoryId` | หมวดหมู่อีเวนต์ |
| `province` | จังหวัด |
| `status` | สถานะอีเวนต์ |
| `startFrom` | วันเริ่มต้นต่ำสุด |
| `startTo` | วันเริ่มต้นสูงสุด |
| `bookableForMe` | กรองงานที่ Vendor บัญชีนั้นสามารถจองได้ |

`bookableForMe` ต้องอาศัย Authentication และ Role VENDOR

หมายถึงสิทธิ์จองพื้นที่ร้านค้า

ห้ามนำไปใช้เป็นเงื่อนไขตรวจว่าผู้เข้าชมสามารถซื้อตั๋วได้หรือไม่

## 11.3 Event Visibility

เงื่อนไข Public Visibility เดิมอนุญาตสถานะ

```text
VENDOR_OPEN
PUBLISHED
ONGOING
COMPLETED
```

และ

```text
CANCELLED
```

เฉพาะกรณีที่เคยเผยแพร่แล้วและมี `published_at`

งาน `DRAFT` ต้องถูกซ่อนจาก Public

Agent ต้องตรวจสอบกติกาล่าสุดหลัง Merge

ห้ามเปลี่ยน Public Visibility โดยไม่ตรวจผลกระทบต่อ

- Public Events List
- Event Detail
- Favorites
- Ticket Types
- Vendor Event Search
- Ticket Booking

## 11.4 Event Summary Response

รูปแบบข้อมูลที่เคยพัฒนา

```json
{
    "id": "1",
    "title": "Craft & Coffee Fest",
    "slug": "craft-and-coffee-fest",
    "shortDescription": "เทศกาลกาแฟและสินค้าทำมือ",
    "coverImageUrl": "https://example.com/event.jpg",
    "venueName": "Samyan Mitrtown Hall",
    "province": "กรุงเทพมหานคร",
    "startAt": "2026-12-18T03:00:00.000Z",
    "endAt": "2026-12-19T13:00:00.000Z",
    "status": "PUBLISHED",
    "categories": [
        {
            "id": "14",
            "name": "เครื่องดื่ม",
            "icon": null
        }
    ],
    "availableBoothCount": 0
}
```

Backend แปลง Prisma BigInt เป็น String ก่อนส่ง JSON

`availableBoothCount` หมายถึงจำนวนบูธที่ว่าง

จำนวนนี้ไม่มีความสัมพันธ์โดยตรงกับจำนวนตั๋วที่เหลือ

ห้ามนำจำนวนบูธมาใช้คำนวณจำนวนตั๋ว

## 11.5 Home Page

Requirement เดิม

- Hero Banner
- Search Bar
- Upcoming Events
- Event Cards
- View All
- Role-aware Navbar
- Footer ตามสถานะ Login

เคยพัฒนา Search Animation และ Sticky Search Dock โดยใช้ React Refs, Browser Observers และ CSS

ต้องตรวจสอบและรักษาพฤติกรรมเดิมหากยังใช้งานอยู่

### Search Behaviour

- รองรับ Query ผ่าน URL
- รองรับการค้นหาจาก Home และ Navbar
- รองรับการกลับหน้าเดิม
- ป้องกันผลลัพธ์เก่าทับคำค้นใหม่
- ไม่โหลด Events ซ้ำโดยไม่จำเป็น

## 11.6 Events Page

หน้า `/events` เคยใช้ Mock Data ก่อนเปลี่ยนไปเชื่อม Backend

ตรวจสอบว่า Implementation ล่าสุดโหลดข้อมูลจาก API จริงแล้ว

Requirement

- แสดงรายการอีเวนต์
- รองรับการค้นหา
- แสดงจำนวนผลลัพธ์
- รองรับ Pagination
- รองรับสถานะไม่พบข้อมูล
- รองรับ Error และ Retry

ข้อควรระวัง

UI เดิมมี Placeholder ที่ระบุว่าค้นหาจากชื่องาน หมวดหมู่ หรือสถานที่ได้ แต่ Public Events Service ในช่วงหนึ่งค้นเฉพาะ `title` และ `short_description`

Agent ต้องตรวจสอบว่าความสามารถจริงตรงกับข้อความบน UI หรือไม่

หากต้องการค้นหาสถานที่หรือหมวดหมู่ ให้ปรับ Backend และ Tests ให้ตรงกัน

## 11.7 Upcoming Events

Public Events API สามารถส่งงานที่จบแล้วหรือถูกยกเลิกกลับมาได้

หน้า Upcoming Events ต้องกรองตามนิยามของงานที่กำลังจะมาถึง

ห้ามนำรายการทั้งหมดจาก API มาใช้โดยตรงโดยไม่ตรวจวันและสถานะ

หากกรองข้อมูลเฉพาะ Frontend ต้องระวังปัญหา Pagination เช่น

- หน้าแรกมีงานจบแล้วทั้งหมด
- งานที่กำลังจะมาถึงอยู่หน้าถัดไป
- จำนวนผลลัพธ์บนหน้าเว็บไม่ตรงกับ `meta.totalItems`

ควรใช้ Backend Filters เมื่อรองรับ

## 11.8 Event Detail

Route

```text
/events/:slug
```

Backend Endpoint และรูปแบบ Slug Lookup ต้องตรวจจาก

```text
backend/src/events/public-events.routes.js
frontend/src/api/eventDetailApi.js
```

Requirement

- โหลดข้อมูลจากอีเวนต์จริง
- ใช้ Slug สำหรับ URL
- ใช้ Event ID ที่ได้จาก API สำหรับการดำเนินการต่อ
- รองรับ Loading, Error และ Not Found
- แสดงชื่อ รายละเอียด สถานที่ วันเวลา หมวดหมู่ และรูปภาพ
- รองรับ Favorite Button
- เชื่อมไปหน้าเลือกตั๋ว
- แสดงสถานะการเปิดขายตามข้อมูลจริง

ห้ามใช้ Event Slug แทน Event ID ใน Endpoint ที่ต้องการ BigInt ID

---

# 12. Event Categories and Vendor Categories

## 12.1 Business Decision

ทีมตกลงให้หมวดหมู่อีเวนต์มี 16 หมวดภาษาไทย เช่นเดียวกับหมวดหมู่ร้านค้า

รายการที่เคยยืนยันใน Neon ได้แก่

1. อาหาร
2. เครื่องดื่ม
3. แฟชั่น
4. ความงาม
5. สุขภาพ
6. ศิลปะและงานคราฟต์
7. บ้านและไลฟ์สไตล์
8. สัตว์เลี้ยง
9. เทคโนโลยี
10. หนังสือและเครื่องเขียน
11. เด็กและครอบครัว
12. กีฬา
13. ต้นไม้
14. บริการ
15. ของสะสม
16. ดนตรี

ให้ยึดชื่อจริงจากฐานข้อมูลล่าสุด รวมถึงรูปสะกดภาษาไทย

## 12.2 Database Tables

| Table | หน้าที่ |
|---|---|
| `event_categories` | หมวดหมู่ของอีเวนต์ |
| `event_category_mappings` | ความสัมพันธ์ระหว่างงานและหมวดหมู่อีเวนต์ |
| `vendor_categories` | หมวดหมู่ประเภทร้านค้า |
| `vendor_profile_categories` | หมวดหมู่ที่ร้านค้าเลือก |
| `event_allowed_vendor_categories` | หมวดหมู่ร้านค้าที่ Organizer เปิดรับ |

แม้ชื่อหมวดหมู่จะเหมือนกัน แต่เป็นคนละชุดข้อมูลและมีความหมายทางธุรกิจแยกกัน

ตัวอย่างข้อมูลเดิม

```text
event_categories.id = 13  → อาหาร
vendor_categories.id = 1 → อาหาร
```

ห้ามสมมติว่า ID ทั้งสองตารางตรงกัน

ห้าม Hardcode ID จากข้อมูล Seed

ห้ามรวมตารางหมวดหมู่โดยพลการ

การมีหมวดหมู่อีเวนต์เป็นอาหารไม่ได้หมายความว่างานเปิดรับร้านอาหารโดยอัตโนมัติ ต้องตรวจ `event_allowed_vendor_categories` ตาม Business Rules

---

# 13. Favorites

## 13.1 Important Files

```text
frontend/src/api/FavoritesProvider.jsx
frontend/src/api/favoritesApi.js
frontend/src/components/FavoriteButton.jsx
frontend/src/components/FavoriteButton.css
frontend/src/pages/favorites.jsx
backend/src/favorites/favorites.routes.js
backend/src/favorites/favorites.schemas.js
backend/src/favorites/favorites.service.js
```

## 13.2 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/me/favorites` | ดูรายการโปรดของผู้ใช้ |
| PUT | `/api/me/favorites/:eventId` | บันทึกอีเวนต์ |
| DELETE | `/api/me/favorites/:eventId` | นำอีเวนต์ออกจากรายการโปรด |

ตรวจสอบ Contract และ Implementation ล่าสุดสำหรับ Response ของ DELETE

ตัวอย่างการบันทึก

```http
PUT /api/me/favorites/101
```

```json
{}
```

ตัวอย่าง Response

```json
{
    "data": {
        "eventId": "101",
        "isFavorite": true
    }
}
```

## 13.3 Business Rules

- ผู้ใช้ต้อง Login ก่อนบันทึกรายการโปรด
- ใช้ User ID จาก Authentication
- ป้องกันรายการซ้ำด้วยความสัมพันธ์ของ User และ Event
- แสดงเฉพาะอีเวนต์ที่ยังมองเห็นแบบ Public
- เรียงตามวันที่บันทึกล่าสุด
- กดบันทึกซ้ำต้องไม่สร้างข้อมูลซ้ำ
- รองรับ Empty State
- Favorite State ต้องตรงกันระหว่าง Event Card, Event Detail และ Favorites Page
- ล้าง State เมื่อ Logout หรือเปลี่ยนบัญชี

## 13.4 Authorization Discrepancy

มีความแตกต่างระหว่าง Requirement และ Implementation ในบางช่วง

API Contract ฉบับหนึ่งระบุว่า Favorites รองรับทุก Role ที่ ACTIVE

ขณะที่ Implementation บางช่วงจำกัดเฉพาะ Visitor

Agent ต้องตรวจสอบ

- API Contract ล่าสุด
- Favorites Router
- FavoritesProvider
- VisitorNavbar
- Requirement ที่ทีมตกลงหลัง Merge

ห้ามขยายหรือลดสิทธิ์โดยไม่ตรวจสอบ

## 13.5 Testing Status

เคยมีผล Automated Tests ผ่าน

- `favorites.http.test.js` จำนวน 24 Tests
- `favorites.service.test.js` จำนวน 8 Tests

ให้รันใหม่หลัง Merge

---

# 14. Visitor Ticket Booking

## 14.1 Core Business Rule

EventHub เวอร์ชันปัจจุบันกำหนดให้

> หนึ่งบัญชี Visitor สามารถมีตั๋วที่ยืนยันแล้วได้หนึ่งใบต่อหนึ่งอีเวนต์

ดังนั้น

- เลือกประเภทตั๋วได้ครั้งละหนึ่งประเภท
- จำนวนตั๋วต่อคำสั่งซื้อเท่ากับ 1
- ไม่ให้ Frontend กำหนดจำนวนตั๋วเอง
- ไม่สามารถซื้อประเภทอื่นเพิ่มในงานเดียวกันเมื่อมีตั๋วยืนยันแล้ว
- ไม่สามารถสร้าง Order ซ้ำเมื่อยังมี Pending Order ที่ไม่หมดเวลา
- เมื่อ Order ที่ยังไม่จ่ายถูกยกเลิกหรือหมดเวลา สามารถลองจองใหม่ได้หากยังผ่านเงื่อนไข
- Logic เดิมตรวจ Order ที่เคย `REFUNDED` และตั๋วที่เคยออกแล้วด้วย

ห้ามเปลี่ยนจำนวนตั๋วต่อบัญชีโดยไม่ปรับ Business Rules, API Contract, Backend และ Tests ให้สอดคล้องกัน

## 14.2 Important Files

```text
frontend/src/pages/select-ticket.jsx
frontend/src/api/ticketsApi.js
frontend/src/api/ticketOrdersApi.js

backend/src/events/public-ticket-types.js

backend/src/ticket-orders/
├── ticket-orders.routes.js
├── ticket-orders.schemas.js
├── ticket-orders.service.js
├── ticket-orders.read.service.js
├── ticket-orders.cancel.service.js
├── ticket-order.utils.js
└── ticket-issuance.service.js
```

## 14.3 Public Ticket Types API

```http
GET /api/events/:eventId/ticket-types
```

Endpoint นี้ใช้โหลดประเภทบัตรที่สามารถแสดงต่อผู้ใช้ได้

ตัวอย่าง Response

```json
{
    "data": [
        {
            "id": "802",
            "eventId": "101",
            "name": "General Admission",
            "description": "บัตรเข้างานทั่วไป",
            "price": 250,
            "quantityTotal": 3000,
            "confirmedQuantity": 0,
            "pendingQuantity": 1,
            "availableQuantity": 2999,
            "eventAvailableQuantity": 4999,
            "maxPerOrder": 1,
            "saleStartAt": "2026-11-10T00:00:00.000Z",
            "saleEndAt": "2026-12-17T20:00:00.000Z",
            "status": "ON_SALE",
            "canBook": true
        }
    ],
    "meta": {
        "page": 1,
        "pageSize": 20,
        "totalItems": 1,
        "totalPages": 1
    }
}
```

## 14.4 Ticket Type Status

```text
DRAFT
ON_SALE
SOLD_OUT
CLOSED
```

ข้อกำหนด

- DRAFT ต้องไม่เปิดให้จอง
- SOLD_OUT ต้องไม่เปิดให้จองตามกติกาที่เคยตกลงแก้ไข
- CLOSED ต้องไม่เปิดให้จอง
- ON_SALE ต้องตรวจช่วงเวลา จำนวนคงเหลือ และสถานะงานเพิ่มเติม
- Frontend ใช้ `canBook` ของ Backend เป็นตัวกำหนดการเปิดปุ่มเบื้องต้น
- Backend ตรวจทุกเงื่อนไขอีกครั้งเมื่อสร้าง Order

`canBook` ของ Public Ticket Types ไม่ได้ยืนยันเสมอไปว่าบัญชีปัจจุบันไม่มีคำสั่งซื้อเดิม

Backend Create Order ต้องตรวจสิทธิ์รายบัญชีด้วย

## 14.5 Ticket Availability

จำนวนตั๋วที่ใช้โควตาตาม Logic เดิมประกอบด้วย

- Order ที่ `CONFIRMED`
- Order ที่ `PENDING_PAYMENT` และยังไม่ถึง `payment_due_at`

ตัวอย่างการคำนวณ

```text
availableQuantity =
quantityTotal - confirmedQuantity - pendingQuantity
```

หากงานกำหนด `max_attendees` ต้องตรวจเพดานรวมทุกประเภทตั๋วด้วย

```text
effectiveAvailable =
min(availableQuantity, eventAvailableQuantity)
```

หาก `eventAvailableQuantity` เป็น `null` ให้ตีความตาม Contract ว่าไม่มีเพดานรวมที่กำหนด

ห้ามเพิ่มหรือลด `quantity_total` เพื่อจำลองการจองหรือการคืนตั๋ว เพราะเป็นจำนวนที่ Organizer กำหนดไว้

## 14.6 Ticket Selection Page

Route

```text
/events/:slug/tickets
```

Flow

1. อ่าน Slug จาก URL
2. เรียก Event Detail API
3. ได้ Event ID จริง
4. เรียก Ticket Types API
5. แสดงประเภทตั๋ว
6. Visitor เลือกตั๋วหนึ่งประเภท
7. แสดงราคาสรุป
8. ยืนยันการจอง
9. ส่ง Create Ticket Order API
10. เปลี่ยนหน้าตามผลของ Backend

ไฟล์ `ticketsApi.js` เดิมรองรับการโหลด Ticket Types หลายหน้า โดยใช้ `pageSize=100` และอ่านข้อมูลต่อจนถึง `totalPages`

ต้องรักษาการรองรับ Pagination

---

# 15. Create Ticket Order

## 15.1 Endpoint

```http
POST /api/ticket-orders
```

Required Headers

```text
Authorization: Bearer <access-token>
Content-Type: application/json
Idempotency-Key: <uuid>
```

Request Body

```json
{
    "eventId": "101",
    "ticketTypeId": "802"
}
```

Backend ใช้ Zod Strict Object ในการตรวจ Request

Frontend ห้ามส่งข้อมูลเพิ่มเติมที่ Backend ไม่รับ เช่น

- userId
- price
- subtotal
- totalAmount
- quantity
- status
- paymentDueAt

Backend เป็นผู้กำหนดข้อมูลเหล่านี้

## 15.2 Success Response

```http
201 Created
```

```json
{
    "data": {
        "id": "501",
        "orderNo": "TO-EXAMPLE-001",
        "eventId": "101",
        "userId": "20",
        "status": "PENDING_PAYMENT",
        "subtotal": 250,
        "totalAmount": 250,
        "paymentDueAt": "2026-12-05T10:15:00.000Z",
        "items": [
            {
                "id": "601",
                "ticketTypeId": "802",
                "ticketTypeName": "General Admission",
                "quantity": 1,
                "unitPrice": 250,
                "subtotal": 250
            }
        ],
        "paymentId": null,
        "ticketId": null,
        "createdAt": "2026-12-05T10:00:00.000Z",
        "confirmedAt": null,
        "paidAt": null,
        "cancelledAt": null
    }
}
```

Response อาจมี Header

```text
Location: /api/ticket-orders/501
```

## 15.3 Backend Booking Validation

Implementation เดิมตรวจสอบ

- Event มีอยู่จริง
- Event ผ่าน Public Visibility
- Event อยู่ในสถานะที่เปิดขายตั๋ว
- Ticket Type เป็นของ Event ดังกล่าว
- Ticket Type ผ่านเงื่อนไขสถานะ
- อยู่ในช่วงเวลาขายของ Event
- อยู่ในช่วงเวลาขายของ Ticket Type
- Event ยังไม่เริ่มตามกติกาการขายเดิม
- ราคาตั๋วถูกต้อง
- มีจำนวนตั๋วคงเหลือ
- ไม่เกินจำนวนผู้เข้าร่วมงานรวม
- ผู้ใช้ไม่มี Order ที่ขัดกับกติกาหนึ่งใบต่อบัญชี
- ผู้ใช้ไม่มี Pending Order ที่ยังไม่หมดเวลา

Backend ใช้ Database Transaction และ Row Lock เพื่อป้องกันการจองเกินจำนวน

เคยใช้ `SELECT ... FOR UPDATE` กับ Event และ Ticket Type

ห้ามนำการตรวจจำนวนเหลือออกนอก Transaction โดยไม่มีวิธีควบคุม Concurrency ที่เทียบเท่า

## 15.4 Important Error Codes

```text
EVENT_NOT_FOUND
TICKET_TYPE_NOT_FOUND
TICKET_SALES_NOT_OPEN
TICKET_SOLD_OUT
TICKET_ALREADY_BOOKED
PENDING_ORDER_EXISTS
VALIDATION_ERROR
```

Frontend ควรแสดงข้อความภาษาไทยที่แยกสาเหตุให้ชัดเจน

หากมี Pending Order อยู่แล้ว ควรพาผู้ใช้ไปตรวจสอบคำสั่งซื้อเดิม

API Client ช่วงหนึ่งใช้ข้อความรวมสำหรับ HTTP 409 ซึ่งยังควรปรับให้แยกตาม Error Code

---

# 16. Idempotency-Key

## 16.1 Purpose

ใช้ป้องกันการสร้างหรือดำเนินรายการซ้ำเมื่อ

- ผู้ใช้กดปุ่มหลายครั้ง
- Network หลุด
- Response สูญหาย
- Access Token หมดอายุและต้อง Retry
- Frontend ส่ง Request เดิมอีกครั้ง

## 16.2 Shared Backend Files

```text
backend/src/services/idempotency.service.js
backend/src/middleware/require-idempotency-key.js
backend/src/middleware/error-handler.js
backend/tests/idempotency.service.test.js
backend/tests/idempotency.middleware.test.js
```

Prisma Model

```text
idempotency_keys
```

Migration ที่เคย Deploy แล้ว

```text
20261205005500_add_idempotency_keys
```

มีการ Commit และ Push ส่วนกลางและ Automated Tests ขึ้น `main` แล้วในช่วงพัฒนาเดิม

ห้ามสร้าง Migration นี้ซ้ำ

## 16.3 Stored Scope

ระบบเดิมกำหนด Unique Scope ด้วย

```text
user_id
http_method
request_path
idempotency_key
```

ข้อมูลที่จัดเก็บรวมถึง

```text
request_hash
response_status
response_body
location
created_at
expires_at
```

## 16.4 Existing Behaviour

- รับ UUID เป็น Idempotency-Key
- ใช้ SHA-256 สร้าง Request Hash
- Normalize ลำดับ Property ก่อน Hash
- ใช้ PostgreSQL Transaction Advisory Lock
- จัดเก็บผลสำเร็จภายใน Transaction เดียวกับ Mutation
- เก็บผลลัพธ์ไว้ประมาณ 24 ชั่วโมง
- ส่งคำขอเดิมซ้ำด้วย Key เดิมสามารถได้รับผลเดิม
- ใช้ Key เดิมกับ Payload คนละรายการต้องถูกปฏิเสธ
- คำขอที่กำลังดำเนินการสามารถคืน `REQUEST_IN_PROGRESS`
- Transaction ที่ล้มเหลวต้องไม่บันทึกผลสำเร็จ

Error Codes สำคัญ

```text
REQUEST_IN_PROGRESS
IDEMPOTENCY_KEY_REUSED
```

## 16.5 Frontend Requirements

Create Order และ Cancel Order ต้องสร้าง UUID แยกตามการดำเนินการ

```js
crypto.randomUUID();
```

สำหรับ Create Order เคยใช้ Storage Key รูปแบบ

```text
eventhub:ticket-order:<userId>:<eventId>:<ticketTypeId>
```

สำหรับ Cancel Order เคยเสนอ Storage Key รูปแบบ

```text
eventhub:cancel:<userId>:<orderId>
```

หลักการ

- ใช้ Key เดิมเมื่อ Retry คำขอเดิมที่ยังไม่ทราบผล
- ใช้ Key ใหม่เมื่อเป็นการดำเนินการใหม่จริง
- ไม่ใช้ Key เดียวกันระหว่าง Create และ Cancel
- ไม่สร้าง UUID ใหม่ทุกครั้งที่ Retry
- ปิดปุ่มระหว่าง Request
- ใช้ Ref หรือกลไกอื่นป้องกัน Double Submit
- ตรวจสอบผล Order เดิมก่อนเริ่มรายการใหม่เมื่อไม่ทราบผล
- รองรับการจัดการ Key หมดอายุและ Key ค้างใน Session Storage

ข้อควรระวัง

ผล Replay เป็น Snapshot ของ Response เดิม

หาก Order เปลี่ยนสถานะภายหลัง ควรเรียก GET Order Detail เพื่ออ่านสถานะปัจจุบันอีกครั้ง

Idempotency-Key ช่วยป้องกัน Request ซ้ำในขอบเขตที่กำหนด ส่วนกฎป้องกันการจองซ้ำข้าม Key และข้ามแท็บยังต้องบังคับที่ Backend

ห้ามสร้าง Idempotency Service ชุดใหม่หาก Service กลางรองรับอยู่แล้ว

---

# 17. Ticket Order Lifecycle

## 17.1 Order Status

```text
PENDING_PAYMENT
CONFIRMED
EXPIRED
CANCELLED
REFUNDED
```

## 17.2 Free Ticket Flow

```mermaid
flowchart TD
    A[Visitor เลือกตั๋วฟรี] --> B[สร้าง Ticket Order]
    B --> C[Backend ตรวจเงื่อนไข]
    C --> D[Order CONFIRMED]
    D --> E[ออก Ticket ACTIVE]
    E --> F[My Tickets]
    F --> G[แสดง QR สำหรับเข้างาน]
```

กติกา

- ราคาตั๋วเท่ากับ 0
- Order ยืนยันได้ทันที
- ไม่ต้องสร้าง Payment
- ไม่ต้องมีขั้นตอนชำระเงิน
- ออกตั๋วจริงภายใน Transaction
- Redirect ไป `/my-tickets`

มีการทดสอบสร้างตั๋วฟรีผ่านหน้าเว็บ และพบข้อมูลตั๋วจริงใน Neon แล้ว

## 17.3 Paid Ticket Flow

```mermaid
flowchart TD
    A[Visitor เลือกตั๋วเสียเงิน] --> B[สร้าง Ticket Order]
    B --> C[PENDING_PAYMENT]
    C --> D[Order Detail]
    D --> E[Payment]
    E --> F{ผลการชำระเงิน}
    F -->|สำเร็จ| G[CONFIRMED]
    G --> H[ออก Ticket ACTIVE]
    F -->|หมดเวลา| I[EXPIRED]
    D -->|ยกเลิกได้ตามเงื่อนไข| J[CANCELLED]
```

กติกา

- สร้าง Order และ Order Item
- กันโควตาตั๋วชั่วคราว
- กำหนด `payment_due_at` จาก Backend
- ยังไม่ออก Ticket ระหว่างรอจ่าย
- เมื่อ Payment ได้รับการยืนยันแล้วจึงยืนยัน Order และออกตั๋ว
- ห้าม Frontend เปลี่ยน Order เป็น CONFIRMED เอง

การเชื่อม Payment ครบวงจรยังต้องตรวจสอบกับงานล่าสุดของนิหน่อย

---

# 18. Ticket Issuance

## 18.1 Important File

```text
backend/src/ticket-orders/ticket-issuance.service.js
```

ฟังก์ชันที่เคยใช้

```js
await issueTicket(tx, orderId);
```

Ticket Issuance Service ถูกสร้างเพื่อใช้ร่วมกันระหว่าง

- การออกตั๋วฟรี
- การออกตั๋วหลังชำระเงินสำเร็จ

## 18.2 Requirements

- ออกตั๋วให้ Order ที่ผ่านเงื่อนไขเท่านั้น
- ผูก Ticket กับ Order Item
- ผูก Ticket กับ Event
- ผูก Ticket กับเจ้าของ
- สร้าง Ticket Code ที่ไม่ซ้ำ
- สร้าง QR Token ที่ไม่ซ้ำและคาดเดาได้ยาก
- ป้องกันการออกตั๋วซ้ำ
- รองรับการเรียกซ้ำจาก Payment Flow อย่างปลอดภัย
- ใช้ Transaction ที่เหมาะสม
- ไม่สร้างตั๋วให้ Order ที่ยังรอจ่าย
- ไม่สร้างตั๋วให้ Order ที่ถูกยกเลิกหรือหมดเวลาโดยไม่มีการจัดการกรณีชำระล่าช้าอย่างถูกต้อง

## 18.3 Payment Integration Requirement

เมื่อ Payment ของ Visitor สำเร็จ Agent ต้องตรวจสอบว่า Payment Service

1. ตรวจสอบความถูกต้องของการชำระเงินจากแหล่งที่เชื่อถือได้
2. ตรวจสอบยอดเงินและ Order ที่เกี่ยวข้อง
3. ควบคุมการดำเนินการพร้อมกับ Cancellation และ Expiry
4. บันทึก Payment เป็น PAID ตามเงื่อนไข
5. เปลี่ยน Order เป็น CONFIRMED
6. บันทึก `paid_at` และ `confirmed_at`
7. เรียก Ticket Issuance Service เดิม
8. ป้องกันการยืนยันและออกตั๋วซ้ำเมื่อมี Callback หรือ Webhook ซ้ำ

ต้องตรวจสอบ Source Code จริงของ `issueTicket` ก่อน Integration

ห้ามสร้าง Logic ออกตั๋วซ้ำใน Payment Service

---

# 19. My Tickets

## 19.1 Important Files

```text
frontend/src/pages/my-tickets.jsx
frontend/src/pages/ticket-detail.jsx
frontend/src/components/TicketStatusBadge.jsx
frontend/src/api/myTicketsApi.js

backend/src/tickets/tickets.routes.js
backend/src/tickets/tickets.service.js
```

## 19.2 Endpoints

```http
GET /api/me/tickets
GET /api/tickets/:ticketId
```

Authentication

```text
VISITOR
```

ผู้ใช้ต้องเข้าถึงเฉพาะตั๋วของตัวเอง

ตัวกรองที่เคยออกแบบ

```text
status
eventId
page
pageSize
```

## 19.3 Ticket Status

| Status | Thai Label |
|---|---|
| ACTIVE | พร้อมใช้งาน |
| USED | ใช้งานแล้ว |
| CANCELLED | ยกเลิกแล้ว |
| EXPIRED | หมดอายุ |
| REFUNDED | คืนเงินแล้ว |

## 19.4 My Tickets Page

Route

```text
/my-tickets
```

ฟังก์ชันที่เคยพัฒนา

- โหลดตั๋วจาก API จริง
- กรองตามสถานะ
- รองรับ Pagination
- แสดงชื่องาน
- แสดงประเภทตั๋ว
- แสดง Ticket Code
- แสดงวันที่ออกตั๋ว
- แสดง Status Badge
- รองรับ Error และ Retry
- รองรับ Empty State
- เปิด Ticket Detail
- รักษาตัวกรองเมื่อกลับจากหน้า Detail

ก่อนหน้านี้หน้านี้ใช้ `demoTickets` และ `mockEvents`

ห้ามนำ Mock Data เดิมกลับมาใช้แทนข้อมูลจริง

## 19.5 Ticket Detail

Route

```text
/my-tickets/:ticketId
```

ข้อมูลที่เคยใช้

```json
{
    "data": {
        "id": "1",
        "ticketCode": "TK-EXAMPLE",
        "eventId": "3",
        "eventTitle": "Paws & Friends Expo",
        "orderId": "5",
        "ticketTypeId": "10",
        "ticketTypeName": "Free Admission",
        "attendeeName": "Example Visitor",
        "attendeeEmail": "visitor@example.com",
        "status": "ACTIVE",
        "issuedAt": "2026-12-05T08:01:23.000Z",
        "checkedInAt": null,
        "qrToken": "<private-token>"
    }
}
```

หากไม่ใช่เจ้าของหรือไม่พบตั๋ว ต้องคืน Error ตาม Contract เช่น

```text
404 TICKET_NOT_FOUND
```

## 19.6 Observed Test Results

เคยทดสอบพบตั๋วจริงใน Neon สำหรับ Event ID 3

| Ticket ID | Owner User ID | Status |
|---|---|---|
| 1 | 20 | ACTIVE |
| 2 | 22 | ACTIVE |

ข้อมูลดังกล่าวเป็นตัวอย่างจากฐานข้อมูลช่วงทดสอบ

ห้าม Hardcode ID เหล่านี้ในระบบ

---

# 20. QR Code

## 20.1 Ticket QR

ใช้ Library

```text
qrcode.react
```

ตัวอย่าง Implementation

```jsx
<QRCodeSVG
    value={ticket.qrToken}
    size={256}
    level="M"
    marginSize={4}
/>
```

Frontend สร้างภาพ QR Code จากค่า `qrToken` ที่ Backend ส่งกลับโดยตรง

การสร้าง QR เกิดขึ้นภายใน Browser

## 20.2 QR Visibility

เงื่อนไข Frontend ที่เคยใช้

```js
const canShowQr =
    ticket.status === 'ACTIVE' &&
    !ticket.checkedInAt &&
    typeof ticket.qrToken === 'string' &&
    ticket.qrToken.length > 0;
```

Backend ต้องเป็นผู้ตัดสินขั้นสุดท้ายว่ายังอนุญาตให้ส่ง QR Token หรือไม่

กรณีที่ต้องพิจารณาซ่อน QR ได้แก่

- Ticket ถูกใช้แล้ว
- Ticket ถูกยกเลิก
- Ticket หมดอายุ
- Ticket ถูกคืนเงิน
- Order ไม่อยู่ในสถานะที่ใช้งานได้
- Event ถูกยกเลิกหรือสิ้นสุดตาม Business Rules

## 20.3 QR Security Requirements

- ไม่ส่ง `qrToken` ใน Ticket List
- ไม่ส่ง `qrToken` ใน Order History
- ไม่ส่ง `qrToken` ใน Public API
- ไม่ส่ง `qrToken` ไปยังเว็บไซต์สร้าง QR ภายนอก
- ไม่เก็บ `qrToken` ใน Local Storage
- ไม่แสดง Token เป็นข้อความโดยไม่จำเป็น
- ไม่บันทึก QR Token ใน Console หรือ Logs
- ไม่ใส่ QR Token ใน URL
- ป้องกันการ Cache ข้อมูลส่วนตัว
- Backend ตรวจสอบ Token ทุกครั้งที่ Check-in
- ป้องกันการ Check-in ซ้ำ

หน้า Ticket Detail เคยมีระบบ Refresh สถานะทุก 30 วินาทีและเมื่อกลับมายัง Browser Tab

ตรวจสอบว่า Polling ยังทำงานอย่างเหมาะสม ไม่เกิด Request ซ้อน และไม่กระทบ Rate Limit

## 20.4 Entrance QR and Payment QR

ระบบมี QR Code สองประเภท

| QR | Purpose |
|---|---|
| Ticket QR | ใช้ตรวจสิทธิ์เข้างาน |
| PromptPay QR | ใช้ชำระเงิน |

ห้ามใช้ Token หรือ Payload สลับกัน

Organizer Check-in ต้องเชื่อมกับ Backend ที่ตรวจสอบสิทธิ์ของผู้สแกนและ Event ที่เกี่ยวข้อง

สถานะการเชื่อม Check-in ครบวงจรยังต้องตรวจสอบหลัง Merge

---

# 21. Order History and Order Detail

## 21.1 Endpoints

```http
GET /api/me/ticket-orders
GET /api/ticket-orders/:orderId
```

ใช้ได้เฉพาะ Visitor เจ้าของคำสั่งซื้อ

Query สำหรับ List

```text
page
pageSize
eventId
status
```

## 21.2 Important Backend Files

```text
backend/src/ticket-orders/ticket-orders.routes.js
backend/src/ticket-orders/ticket-orders.schemas.js
backend/src/ticket-orders/ticket-orders.service.js
backend/src/ticket-orders/ticket-orders.read.service.js
```

ไฟล์ Read Service แยกจาก Create Order Service เพื่อให้ง่ายต่อการดูแลและทดสอบ

เคยเชื่อมกับ Service หลักด้วย

```js
return {
    createTicketOrder,
    ...createTicketOrdersReadService({ prisma }),
};
```

ตรวจสอบ Implementation ล่าสุดว่ามี Cancel Service และฟังก์ชันอื่นเพิ่มแล้วหรือไม่

## 21.3 Response Fields

ข้อมูลสำคัญ

```text
id
orderNo
userId
eventId
eventTitle
eventSlug
coverImageUrl
venueName
startAt
endAt
status
subtotal
totalAmount
paymentDueAt
paymentId
ticketId
items
createdAt
confirmedAt
paidAt
cancelledAt
```

Order Item

```text
id
ticketTypeId
ticketTypeName
quantity
unitPrice
subtotal
```

ห้ามส่งข้อมูลดังต่อไปนี้จาก Order List โดยไม่มี Requirement

- QR Token สำหรับเข้างาน
- Payment Provider Secret
- ข้อมูลส่วนตัวของผู้ใช้อื่น
- ข้อมูลภายในระบบที่ไม่มีความจำเป็น

## 21.4 Ownership Enforcement

Backend ต้องค้นด้วย Order ID และ User ID พร้อมกัน

ตัวอย่าง

```js
where: {
    id: BigInt(orderId),
    user_id: BigInt(userId),
}
```

กรณีผู้ใช้เปิด Order ของคนอื่น ต้องคืน

```text
404 ORDER_NOT_FOUND
```

## 21.5 Payment ID Selection

เนื่องจาก Order สามารถมีหลาย Payment Attempts ได้ Logic เดิมเลือก Payment ตามลำดับ

1. PAID
2. PENDING
3. Payment ล่าสุด

การมี `paymentId` ไม่ได้แปลว่าชำระเงินสำเร็จแล้ว

ต้องตรวจ Payment Status และ Order Status ประกอบ

## 21.6 Order History Page

Route

```text
/orders
```

Implementation ล่าสุดในแชตถูกเตรียมไว้ในชุดไฟล์ติดตั้ง

```text
frontend/src/pages/orders.jsx
frontend/src/api/orderHistoryApi.js
```

ความสามารถที่เตรียมไว้

- โหลด Order จริงผ่าน `authenticatedFetch`
- แสดงคำสั่งซื้อล่าสุดก่อน
- กรองตามสถานะ
- รองรับ Event ID Filter ผ่าน Query
- รองรับ Pagination
- แสดงเลขคำสั่งซื้อ
- แสดงชื่องาน
- แสดงราคา
- แสดงวันที่สร้าง Order
- แสดงสถานะ
- เชื่อมไปหน้ารายละเอียด
- รองรับ Loading, Error และ Empty State

สถานะ

```text
Prepared / Verify After Merge
```

ต้องตรวจสอบว่าไฟล์ชุดนี้ถูกติดตั้งและทดสอบกับ Repository จริงแล้วหรือยัง

## 21.7 Order Detail Page

Route

```text
/orders/:orderId
```

ในชุดโค้ดล่าสุด Component `OrderDetail` ถูกเตรียมไว้เป็น Named Export ใน `orders.jsx`

```js
import Orders, {
    OrderDetail,
} from './src/pages/orders.jsx';
```

Agent สามารถแยกเป็น `order-detail.jsx` ได้หากช่วยเรื่อง Maintainability และรักษา Route เดิมไว้

Requirement

- โหลดรายละเอียดจาก API จริง
- รองรับ Direct URL และ Refresh
- แสดงเลขคำสั่งซื้อ
- แสดงชื่ออีเวนต์
- แสดงรายการตั๋ว
- แสดงยอดรวมจาก Backend
- แสดงสถานะปัจจุบัน
- แสดงกำหนดชำระเงิน
- แสดง Countdown
- ยกเลิกคำสั่งซื้อที่ผ่านเงื่อนไข
- เปิดตั๋วเมื่อยืนยันแล้วและมี Ticket ID
- กลับไปหน้าประวัติโดยรักษา Filter และ Pagination

Payment Integration ต้องเชื่อมตาม Implementation ล่าสุดของทีม

---

# 22. Payment Countdown

## 22.1 Requirement

Countdown ใช้ `paymentDueAt` ที่ Backend กำหนด

ตัวอย่างแนวคิด

```js
const remainingMs =
    Date.parse(order.paymentDueAt) - Date.now();
```

ห้ามกำหนดเวลาเริ่มต้นใหม่เมื่อ Refresh หน้าเว็บ

ห้ามสมมติว่าทุก Order มีเวลาชำระเท่ากัน

Backend อาจกำหนดเวลาชำระตาม

- ระยะเวลา Reservation
- เวลาปิดขายของ Event
- เวลาปิดขายของ Ticket Type
- เวลาเริ่ม Event

ให้ตรวจสอบ

```text
backend/src/ticket-orders/ticket-order.utils.js
```

โดยเฉพาะฟังก์ชัน

```js
calculatePaymentDueAt()
```

## 22.2 Countdown Behaviour

- แสดงเวลาคงเหลือเมื่อ Order เป็น PENDING_PAYMENT
- อัปเดตเวลาจาก Deadline จริง
- ไม่แสดงเวลาติดลบ
- เมื่อหมดเวลาให้ Disable การชำระและการยกเลิกตาม Business Rules
- เรียก Backend เพื่ออ่านสถานะล่าสุด
- ล้าง Timer เมื่อ Unmount
- รีเฟรชสถานะเมื่อผู้ใช้กลับมายังหน้าเว็บตามความเหมาะสม

Browser Clock อาจคลาดเคลื่อน

Backend ต้องตรวจเวลาและสถานะจริงทุกครั้งที่ดำเนินการสำคัญ

## 22.3 Known Expiry Limitation

Read Service เดิมมี Logic แสดง `EXPIRED` เมื่อ Order ยังเป็น `PENDING_PAYMENT` แต่เลยกำหนดชำระแล้ว

พฤติกรรมนี้อาจเปลี่ยนเฉพาะ Response ที่ส่งกลับ โดยสถานะใน Database ยังเป็น `PENDING_PAYMENT`

Booking Logic เดิมคืนโควตาด้วยการไม่นับ Pending Order ที่หมดเวลาแล้ว

Agent ต้องตรวจสอบเพิ่มเติมว่า Repository ล่าสุดมี

- Expiry Job
- Scheduled Cleanup
- Lazy Expiration
- Payment Expiration
- Transaction สำหรับเปลี่ยนสถานะถาวร

หรือไม่

ต้องทำให้สถานะที่แสดงบน UI, Order API, Payment API และ Database สอดคล้องกัน

---

# 23. Ticket Order Cancellation

## 23.1 Endpoint

```http
POST /api/ticket-orders/:orderId/cancel
```

Headers

```text
Authorization: Bearer <access-token>
Content-Type: application/json
Idempotency-Key: <uuid>
```

Body

```json
{}
```

Success

```http
200 OK
```

Response มีข้อมูล Order หลังยกเลิก

## 23.2 Cancellation Rules

| Condition | Expected Behaviour |
|---|---|
| PENDING_PAYMENT และยังไม่หมดเวลา | ยกเลิกได้หากยังไม่ชำระ |
| CANCELLED | คืนข้อมูลเดิมได้ |
| CONFIRMED | 409 INVALID_STATE |
| REFUNDED | 409 INVALID_STATE |
| EXPIRED | 409 RESERVATION_EXPIRED |
| เวลาเกินกำหนดแม้สถานะยัง Pending | 409 RESERVATION_EXPIRED |
| มี Payment ที่ PAID แล้ว | ปฏิเสธการยกเลิก |
| ไม่ใช่เจ้าของ | 404 ORDER_NOT_FOUND |
| ไม่ได้ Login | 401 |
| Role ไม่ถูกต้อง | 403 |

## 23.3 Backend Implementation

ไฟล์

```text
backend/src/ticket-orders/ticket-orders.cancel.service.js
```

Implementation ที่พัฒนาร่วมกันใช้

- `runIdempotent`
- Transaction จาก Service กลาง
- Row Lock บน Ticket Order
- Row Lock บน Payment ที่เกี่ยวข้อง
- ตรวจ Order Ownership
- ตรวจสถานะคำสั่งซื้อ
- ตรวจ `paid_at` และ `confirmed_at`
- ตรวจ Payment ที่จ่ายแล้ว
- ตรวจ `payment_due_at`
- เปลี่ยน Payment ที่ PENDING และเกี่ยวข้องกับ Ticket Order เป็น CANCELLED
- เปลี่ยน Order เป็น CANCELLED
- บันทึก `cancelled_at`
- คืน Response ด้วย Read Service
- Rollback เมื่อการเปลี่ยนสถานะไม่สำเร็จ

## 23.4 Cancellation and Payment Concurrency

เป็นจุดสำคัญที่ต้องตรวจสอบหลัง Merge กับระบบ Payment

การยกเลิกและการยืนยันการชำระเงินอาจเกิดขึ้นพร้อมกัน

Payment Service ต้องมีกลไกควบคุมที่สอดคล้องกัน เช่น

1. ล็อก Order ที่เกี่ยวข้อง
2. ตรวจสถานะล่าสุด
3. ตรวจ Payment ที่เกี่ยวข้อง
4. ดำเนินการตาม State Transition ที่อนุญาต
5. ป้องกันการยืนยันหรือออก Ticket ซ้ำ

ควรกำหนดลำดับ Lock ให้สอดคล้องกันทุก Service เพื่อหลีกเลี่ยง Deadlock

การล็อก Payment ที่มีอยู่ยังไม่เพียงพอหากอีก Transaction สามารถสร้าง Payment ใหม่โดยไม่ตรวจและล็อก Order เดียวกัน

## 23.5 External Payment Limitation

Implementation Cancellation เดิมเปลี่ยนสถานะ Payment ในฐานข้อมูลภายในระบบ

ยังไม่มีหลักฐานยืนยันว่าการยกเลิกนี้สามารถ

- ยกเลิก QR ที่สร้างโดยผู้ให้บริการภายนอก
- ป้องกันการรับเงินหลังยกเลิกได้ทุกกรณี
- จัดการ Late Payment
- จัดการ Refund หรือ Reconciliation อัตโนมัติ

Agent ต้องตรวจสอบ Payment Provider และ Sandbox ที่ทีมเลือกใช้ล่าสุด

ห้ามสรุปว่าการเปลี่ยน Database Status เป็น CANCELLED จะทำให้ QR ภายนอกใช้งานไม่ได้ทันที

ก่อนรองรับเงินจริงต้องกำหนดวิธีจัดการเงินที่เข้าหลัง Order ถูกยกเลิกหรือหมดเวลา

## 23.6 Frontend Cancellation

Requirement

- แสดงปุ่มเมื่อ Order ยังยกเลิกได้เท่านั้น
- แสดง Confirmation ก่อนดำเนินการ
- ปิดปุ่มระหว่างส่ง Request
- ใช้ Idempotency-Key
- ใช้ Key เดิมเมื่อ Retry Request ที่ยังไม่ทราบผล
- อัปเดตสถานะจาก Backend หลังสำเร็จ
- กรณี Network Error ให้อ่านสถานะล่าสุด
- ห้ามแสดงข้อความยกเลิกสำเร็จก่อน Backend ยืนยัน
- ไม่เปิดให้ยกเลิก Order ที่จ่ายแล้วผ่าน Endpoint นี้

## 23.7 Testing Status

ยืนยันแล้วจาก Postman

- การยกเลิก Order ที่ `CONFIRMED` คืน `409 INVALID_STATE`

ยังไม่ได้ยืนยันในช่วงท้ายของแชต

- การยกเลิก Order ที่ PENDING และยังไม่หมดเวลาบน Neon จริง

เหตุผลคือไม่มี Order ที่เข้าเงื่อนไขในฐานข้อมูลขณะนั้น และทีมมีข้อจำกัดด้านเวลา

ห้ามถือว่า Manual Integration Test กรณีสำเร็จผ่านแล้ว

---

# 24. Payment Integration

## 24.1 Original Ownership

นิหน่อยรับผิดชอบ Payment ร่วมกันสำหรับ

- ค่าบูธ Vendor
- ค่าตั๋ว Visitor

ช่วงหนึ่งนิหน่อยแจ้งว่าพัฒนา Frontend Payment ของ Vendor แล้ว และกำลังดำเนินการ Backend API

ภายหลังมีการใช้ Gemini Agent และมีการ Merge งานเพิ่มเติม

สถานะปัจจุบันต้องตรวจจาก Repository

## 24.2 Shared Payment Model

Prisma Model เดิม

```text
payments
```

รองรับการอ้างอิง

```text
vendor_application_id
ticket_order_id
payer_user_id
```

Payment Status เดิม

```text
PENDING
PAID
FAILED
EXPIRED
CANCELLED
```

Payment Method เดิม

```text
PROMPTPAY_QR
```

ตรวจ Schema ล่าสุดก่อนพัฒนา

## 24.3 Requirements for Visitor Payment

- ใช้ Ticket Order เป็นแหล่งอ้างอิง
- ตรวจสอบเจ้าของ Order
- ใช้ยอดเงินจาก Backend
- ตรวจว่า Order ยังชำระได้
- ตรวจ Deadline
- ป้องกันการสร้าง Payment ซ้ำ
- รองรับ Payment Retry ตาม Business Rules
- แสดง QR ตามข้อมูลที่ Backend ส่งมา
- รับผลการชำระจาก Backend
- ยืนยัน Order และออก Ticket เมื่อชำระสำเร็จ
- ไม่ให้ผู้ใช้เลือกหรือส่งสถานะ PAID ได้เอง
- รองรับ Order หมดเวลา
- รองรับกรณี Callback ซ้ำ
- รองรับกรณี Payment เข้าหลังยกเลิกหรือหมดเวลา

## 24.4 Requirements for Vendor Payment

Workflow เดิมที่ตกลงไว้

1. Vendor เลือกบูธ
2. ระบบตรวจสิทธิ์และกันบูธ
3. Vendor ชำระเงิน
4. Application เปลี่ยนเป็น `PAID_PENDING_REVIEW`
5. Booth เปลี่ยนสถานะตาม Flow การรอตรวจสอบ
6. Organizer อนุมัติหรือปฏิเสธ
7. หากอนุมัติ Application เป็น `CONFIRMED`
8. หากปฏิเสธ ดำเนินการ Refund และคืนบูธตาม Business Rules

ตรวจชื่อ Enum และ Implementation ล่าสุดก่อนใช้งาน

## 24.5 Integration Boundaries

- ไม่สร้าง Payment Table ซ้ำ
- ไม่สร้าง Payment Service ซ้ำหากมีระบบส่วนกลางแล้ว
- ไม่สร้าง PromptPay Implementation แยกสำหรับ Visitor โดยไม่ตรวจของเดิม
- ไม่ใช้ Vendor Application ID แทน Ticket Order ID
- ไม่ใช้ Order Status แทน Payment Status
- ไม่ใช้ QR สำหรับเข้างานแทน QR สำหรับชำระเงิน
- ไม่จำลองการจ่ายสำเร็จใน Production Flow
- หากใช้ Sandbox หรือ Mock Payment ต้องระบุขอบเขตและแยกการตั้งค่าอย่างชัดเจน
- ไม่เรียกเก็บเงินจริงจากการทดสอบโดยไม่ได้รับอนุญาต

---

# 25. Design System

## 25.1 Current Priority

Requirement ล่าสุดในแชตนี้คือ

> ปิดงาน Functional ให้ครบก่อน แล้วจึงปรับ Design และ UX เพิ่มเติม

Agent ควรรักษาหน้าตาและ Layout ที่ใช้งานได้อยู่แล้วระหว่างเชื่อมระบบ

ยังไม่ต้อง Redesign ทั้งเว็บไซต์โดยอัตโนมัติ

## 25.2 Visual Direction

แนวทางเดิมที่ออกแบบร่วมกันใน Figma

- Minimal
- Modern
- Clean
- โทนสีน้ำเงิน ม่วง และฟ้าอ่อน
- Gradient Background
- Rounded Corners
- Soft Shadow
- Liquid Glass สำหรับองค์ประกอบบางส่วน
- อ่านภาษาไทยได้สะดวก
- มีความสอดคล้องระหว่างแต่ละ Role

## 25.3 Typography

ใช้ Font

```text
IBM Plex Sans Thai
```

มีการ Import ผ่าน Global CSS และกำหนด Tailwind Theme

ตัวอย่าง

```css
@theme {
    --font-sans: "IBM Plex Sans Thai", sans-serif;
}
```

รองรับภาษาไทยและภาษาอังกฤษ

## 25.4 Existing Colors

สีที่เคยปรากฏในระบบ

| Color | Usage เดิม |
|---|---|
| `#3C5DA0` | Primary Blue |
| `#A99DD0` | Secondary Purple |
| `#DAE8FF` | Light Blue |
| `#222544` | Dark Text |
| `#373785` | Brand Text |
| `#4545A0` | Existing Primary Button |
| `#FAFAFF` | Page Background |

รายการดังกล่าวเป็นสีจาก Implementation และ Design Reference เดิม

ยังต้องตรวจ `theme.css` และ Figma ล่าสุดก่อนกำหนดเป็น Design Tokens ขั้นสุดท้าย

## 25.5 Existing Style Files

```text
frontend/style.css
frontend/src/styles/theme.css
frontend/src/components/SiteNavbar.css
frontend/src/components/FavoriteButton.css
frontend/src/pages/event-detail.css
```

คลาสเดิมที่อาจยังใช้งาน

```text
eh-home
eh-nav
eh-nav-inner
eh-brand
eh-content
eh-primary
eh-hero
eh-search
eh-search-dock
eh-nav-search
eh-vendor-shell
```

ห้ามลบ Global CSS หรือ Custom Animation โดยไม่ตรวจหน้าอื่นที่ใช้งานร่วมกัน

## 25.6 Shared UI Components

โครงสร้างที่เคยมี

```text
frontend/src/components/ui/
├── Button.jsx
├── Badge-notuse.jsx
├── Input.jsx
├── Card.jsx
├── Alert.jsx
└── FormField.jsx
```

ส่วนประกอบบางไฟล์เคยเป็นเพียง Placeholder หรือยังไม่ได้ถูกนำไปใช้งานจริง

ต้องตรวจเนื้อหาไฟล์ก่อนสรุปสถานะ

### Button

เคยออกแบบและทดสอบรูปแบบ

- Primary
- Secondary
- Outline
- Ghost
- Danger
- Rounded
- Loading
- Disabled
- Liquid Glass

### Badge

มีการทดลองออกแบบสถานะ

- Pending
- In Progress
- Submitted
- In Review
- Success
- Failed
- Expired

นิหน่อยมี Component สำหรับ Vendor Application Badge อยู่แล้ว

ไฟล์ที่เคยพบ

```text
vendorApplicationBadge.jsx
TicketStatusBadge.jsx
```

ความหมายของสถานะแตกต่างกันระหว่าง

- Ticket
- Ticket Order
- Payment
- Vendor Application
- Booth
- Event

สามารถสร้าง Shared Badge Primitive ที่ใช้รูปแบบสีและ Layout ร่วมกัน แต่ต้องรักษา Mapping สถานะทางธุรกิจแยกตามประเภทข้อมูล

## 25.7 Component Showcase

เคยใช้หน้า Profile เพื่อทดลองแสดงตัวอย่าง Button และ Badge

Agent ต้องตรวจว่าตัวอย่างเหล่านี้ถูกนำออกจากหน้าผู้ใช้งานจริงแล้วหรือยัง

หากต้องการเก็บ Showcase ควรย้ายไปพื้นที่สำหรับ Development ที่ไม่รบกวนหน้าจริง

## 25.8 UI Library

เคยใช้แนวทางจาก shadcn/ui เป็น Design Reference สำหรับ

- Badge
- Carousel
- Card

ยังไม่ได้ยืนยันว่า Repository ติดตั้ง shadcn/ui ครบถ้วน

ห้ามสมมติว่ามี Component หรือ Dependency เพียงเพราะมีการอ้างอิงใน Figma

## 25.9 Accessibility and Responsive Design

ข้อกำหนดสำหรับงานต่อไป

- ใช้ Semantic HTML
- ใช้ Label กับ Form Controls
- รองรับ Keyboard Navigation
- มี Focus State ที่มองเห็นได้
- ใช้ `aria-live`, `role="status"` และ `role="alert"` ตามความเหมาะสม
- ป้องกันปุ่มทำงานซ้ำระหว่าง Loading
- ไม่ใช้สีเพียงอย่างเดียวเพื่อบอกสถานะ
- รองรับ Mobile และ Desktop
- รองรับข้อความภาษาไทยยาว
- ตรวจความคมชัดของ QR Code บนอุปกรณ์มือถือ
- ตรวจ Navbar, Modal และ Dropdown บนหน้าจอขนาดเล็ก

---

# 26. Database Models Relevant to Frontend

| Model | Usage |
|---|---|
| `users` | บัญชีผู้ใช้งาน |
| `auth_sessions` | Session ฝั่ง Backend |
| `refresh_tokens` | Refresh Token Rotation |
| `email_otps` | ยืนยันอีเมล |
| `password_reset_tokens` | Reset Password |
| `vendor_profiles` | โปรไฟล์ร้านค้า |
| `organizer_profiles` | โปรไฟล์ผู้จัดงาน |
| `events` | ข้อมูลอีเวนต์ |
| `event_categories` | หมวดหมู่อีเวนต์ |
| `event_category_mappings` | หมวดหมู่ที่ผูกกับ Event |
| `vendor_categories` | หมวดหมู่ร้านค้า |
| `vendor_profile_categories` | หมวดหมู่ที่ร้านค้าเลือก |
| `event_allowed_vendor_categories` | หมวดหมู่ร้านค้าที่งานเปิดรับ |
| `event_images` | รูปภาพอีเวนต์ |
| `booth_zones` | โซนบูธ |
| `booth_types` | ประเภทและราคาบูธ |
| `booths` | บูธจริง |
| `vendor_products` | สินค้าร้านค้า |
| `vendor_applications` | การสมัครเข้าร่วมงาน |
| `ticket_types` | ประเภทตั๋ว |
| `ticket_orders` | คำสั่งซื้อตั๋ว |
| `ticket_order_items` | รายการตั๋วใน Order |
| `tickets` | ตั๋วที่ออกจริง |
| `payments` | การชำระเงิน |
| `refunds` | การคืนเงิน |
| `payouts` | การจ่ายเงินให้ผู้จัด |
| `payout_items` | รายการจ่ายเงิน |
| `favorites` | รายการโปรด |
| `notifications` | การแจ้งเตือน |
| `idempotency_keys` | ป้องกัน Mutation ซ้ำ |

ตรวจสอบ Model ที่เพิ่มภายหลัง Merge จาก

```text
backend/prisma/schema.prisma
```

ห้ามใช้รายการนี้แทนการตรวจ Prisma Schema จริง

---

# 27. Database and Seed Data

## 27.1 Neon Database

โปรเจกต์เปลี่ยนมาใช้ PostgreSQL บน Neon เป็น Shared Development Database

เคยยืนยันผ่าน DBeaver ว่า

```text
Database: neondb
Schema: public
```

Repository อาจใช้ Database หรือ Neon Branch อื่นในปัจจุบัน

ต้องตรวจสอบ Target Environment ก่อนทำ Mutation, Seed หรือ Migration

## 27.2 Organizer Account and Organizer Profile

เหตุการณ์ที่เคยเกิดขึ้น

มีการเปลี่ยน `users.role` เป็น `ORGANIZER` แต่ยังไม่มีข้อมูลใน `organizer_profiles`

Requirement

- บัญชี Organizer ต้องมี User Account
- ต้องมี Organizer Profile เพื่อรองรับการสร้างและเป็นเจ้าของ Event

ตัวอย่างข้อมูลที่เคยพบ

```text
User ID 11 → Organizer Profile ID 1
User ID 21 → Organizer Profile ID 2
```

ห้ามสมมติว่า

```text
users.id = organizer_profiles.id
```

ความสัมพันธ์ที่ถูกต้องคือ

```text
users.id → organizer_profiles.user_id
organizer_profiles.id → events.organizer_profile_id
```

หลักการเดียวกันใช้กับ Vendor Profile

## 27.3 Existing Seed Files

```text
backend/prisma/seeds/
├── vendor-categories.sql
├── organizer.js
├── events.js
└── tickets.js
```

สถานะเดิม

- Vendor Categories Seed มีอยู่
- Organizer Seed เคยสร้างบัญชีสำเร็จ
- Events Seed เคยสร้างข้อมูลอีเวนต์จริง
- `tickets.js` เคยเป็นไฟล์ว่าง
- นิหน่อยเพิ่มข้อมูล Ticket Types ใน Neon เพื่อให้ Visitor พัฒนาต่อได้

ต้องตรวจว่า `tickets.js` ยังว่างอยู่หรือถูกแก้ไขแล้ว

ห้ามเพิ่ม npm Script ที่อ้างถึงไฟล์ว่างหรือไฟล์ที่ไม่ได้ Commit

## 27.4 Test Data Used During Development

เคยมีข้อมูลสองชุดในฐานข้อมูล

### ชุดอีเวนต์จาก Seed เดิม

ตัวอย่าง

| Event ID | Event |
|---|---|
| 1 | Craft & Coffee Fest |
| 2 | Bangkok Art Market |
| 3 | Paws & Friends Expo |
| 4 | Chiang Mai Vinyl Fair |
| 11 | Future Tech Thailand |
| 12 | Family Fun Day |

### ชุดอีเวนต์ที่นิหน่อยเพิ่ม

| Event ID | Event |
|---|---|
| 101 | Craft & Coffee Fest 2026 |
| 102 | Bangkok Art & Illustration Market 2026 |
| 103 | Siam Street Food & Night Market 2026 |
| 104 | Chiang Mai Indie Craft & Vinyl Fair 2027 |

ตัวอย่าง Ticket Types

| Ticket Type ID | Event ID | Price |
|---|---|---|
| 801 | 101 | 150 |
| 802 | 101 | 250 |
| 803 | 101 | 690 |
| 804 | 102 | 0 |
| 805 | 102 | 450 |
| 806 | 103 | 0 |
| 807 | 104 | 199 |

ข้อมูลตัวอย่างมีชื่ออีเวนต์ที่คล้ายกันแต่ ID ต่างกัน

ห้ามจับคู่ด้วยชื่อเพียงอย่างเดียว

ข้อมูลเหล่านี้อาจหมดช่วงขายหรือสิ้นสุดงานแล้วเมื่อ Agent เริ่มพัฒนา

ห้ามแก้ข้อมูลของสมาชิกอีกคนเพื่อให้การทดสอบผ่านโดยไม่ตรวจสอบความเหมาะสม

สำหรับ Automated Tests ที่เกี่ยวข้องกับเวลา ควรใช้เวลาจำลองหรือ Fixture ที่กำหนดเวลาได้

---

# 28. Date, Time and Currency

## 28.1 Date and Time

Frontend ใช้ภาษาไทยและ Time Zone

```js
new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
});
```

Backend ส่งวันที่ในรูปแบบ ISO 8601

ต้องระวัง

- UTC และเวลาไทยต่างกัน 7 ชั่วโมง
- ปี พ.ศ. และ ค.ศ.
- PostgreSQL Timestamp without Time Zone
- PostgreSQL Timestamptz
- เวลาเริ่มและปิดขาย
- เวลาหมดอายุ Reservation
- การเปรียบเทียบวันที่จาก Client และ Server

Schema เดิมมีทั้ง `Timestamp` และ `Timestamptz`

ก่อนแก้ไขการจัดเก็บเวลา ต้องตรวจข้อมูลจริงที่มีอยู่ใน Neon

ห้ามบวกหรือลบ 7 ชั่วโมงซ้ำโดยไม่มีการตรวจสอบ

## 28.2 Currency

Frontend ใช้

```js
new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
});
```

Backend ใช้ Decimal สำหรับการจัดเก็บราคา

Frontend สามารถใช้ Number สำหรับแสดงผลตาม Contract เดิม

ยอดเงินที่เรียกเก็บต้องอ้างอิงข้อมูลที่ Backend ตรวจสอบแล้ว

ห้ามใช้ราคาที่ผู้ใช้ส่งจาก Browser เป็นยอดเงินสุดท้าย

---

# 29. Automated Testing

## 29.1 Existing Testing Framework

Backend ใช้ Vitest

คำสั่ง

```bash
cd backend
npm test
npm run lint
```

Frontend ใช้ Vite Build และ ESLint

```bash
cd frontend
npm run build
npm run lint
```

Frontend `npm test` ในบางช่วงยังเป็น Placeholder

Agent ต้องตรวจ `package.json` ล่าสุดก่อนสรุปว่ามี Frontend Automated Tests แล้ว

## 29.2 Historical Verified Backend Tests

ผลที่เคยได้รับจากการรันในเครื่องผู้พัฒนา

```text
Test Files 20 passed (20)
Tests      241 passed (241)
```

รายการ Suite ที่เคยตรวจพบ

| Test File | จำนวนเคสเดิม |
|---|---:|
| `auth-register-vendor.test.js` | 11 |
| `authorization-http.test.js` | 7 |
| `app.test.js` | 4 |
| `ticket-orders.http.test.js` | 12 |
| `favorites.http.test.js` | 24 |
| `auth-http.test.js` | 13 |
| `auth-login.test.js` | 9 |
| `organizer-events.http.test.js` | 28 |
| `auth-access-token.test.js` | 16 |
| `auth-reset-password.test.js` | 12 |
| `auth-refresh.test.js` | 20 |
| `tickets.service.test.js` | 15 |
| `auth-logout.test.js` | 10 |
| `favorites.service.test.js` | 8 |
| `organizer-events.service.test.js` | 6 |
| `public-ticket-types.test.js` | 10 |
| `idempotency.service.test.js` | 11 |
| `idempotency.middleware.test.js` | 4 |
| `require-role.test.js` | 15 |
| `ticket-order.utils.test.js` | 6 |
| **รวม** | **241** |

จำนวนดังกล่าวเป็นผลในอดีต

หลัง Merge จำนวน Test Files และ Test Cases อาจเพิ่มหรือลดได้

## 29.3 Additional Tests Prepared Later

### Ticket Order Read Tests

```text
backend/tests/ticket-orders.read.test.js
```

เตรียมไว้ 19 Tests

ครอบคลุม

- Authentication
- Authorization
- Ownership
- Pagination
- Status Filter
- Event Filter
- Invalid ID
- Empty Result
- Payment Selection
- Expired Order
- QR Token Privacy
- Cache-Control

สถานะ

```text
Prepared / Verify current repository and test results
```

### Ticket Order Cancellation Tests

```text
backend/tests/ticket-orders.cancel.test.js
```

เตรียมไว้ 20 Tests

ครอบคลุม

- Cancel Success
- Pending Payment Cancellation
- Idempotency Replay
- Cancellation ด้วย Key ใหม่
- Invalid State
- Expired Order
- Paid Payment
- Unauthorized Access
- Wrong Role
- Wrong Owner
- Invalid ID
- Invalid Request Body
- Missing or Invalid Idempotency-Key
- Guarded Update Failure

ชุดนี้เคยผ่านการทดลองกับ Backend จำลองที่สร้างจาก Implementation ในแชต

ยังไม่ถือเป็นผลยืนยันว่าผ่านบน Repository จริงหรือบน PostgreSQL จริง

หากทุก Suite เดิมยังอยู่และติดตั้งทั้งสองชุดครบ จำนวนที่คาดไว้คือ

```text
Test Files 22
Tests      280
```

ห้ามรายงานว่า 280 Tests ผ่านจนกว่าจะรันจริง

## 29.4 Historical Frontend Build

เคยมีผลสำเร็จ

```text
vite build
71 modules transformed
built in 130ms
```

เป็นผลก่อนยืนยันการติดตั้งชุด Orders ล่าสุด

Build Success ไม่ได้ยืนยันว่า Authentication, Routing, API Integration และ Business Flow ทำงานครบถ้วน

## 29.5 Missing Test Coverage

Agent ควรประเมินและเพิ่ม Tests ตามความจำเป็น

- Create Ticket Order Service
- Free Ticket Issuance
- Paid Ticket Issuance
- Duplicate Ticket Prevention
- Concurrent Ticket Booking
- Maximum Event Capacity
- Ticket Type Capacity
- Manual SOLD_OUT
- Expired Reservation
- Payment and Cancellation Race Condition
- Payment Webhook Replay
- Cancellation Transaction Rollback
- Order Ownership
- Ticket Ownership
- QR Check-in Replay
- Role-based Routing
- Navbar และ Footer หลัง Refresh
- Frontend Authentication Refresh
- Frontend Loading และ Error States
- Frontend Retry ด้วย Idempotency-Key เดิม
- End-to-End Booking Flow

กรณีที่เกี่ยวข้องกับ Row Lock, Transaction Isolation และ Concurrency ต้องมี Integration Test กับ PostgreSQL ที่แยกจากฐานข้อมูลร่วม

Mock Prisma อย่างเดียวไม่สามารถยืนยันพฤติกรรมการล็อกจริงได้

---

# 30. Confirmed Development Results

สิ่งที่ผู้พัฒนารายงานหรือแสดงผลสำเร็จแล้วระหว่างการพัฒนา

| Feature | Historical Status |
|---|---|
| Backend เชื่อม Neon | Implemented & Tested |
| Authentication พื้นฐาน | Implemented & Tested |
| Login, OTP, Refresh และ Logout | Implemented & Tested |
| Register Visitor | Implemented & Tested |
| Register Vendor Backend | Implemented & Tested |
| Public Events API | Implemented & Tested |
| ข้อมูล Event จาก Neon | Implemented & Tested |
| Event Categories ภาษาไทย 16 หมวด | Verified in Database |
| Organizer Account และ Organizer Profile | Verified in Database |
| Favorites Backend Tests | Passed |
| Public Ticket Types API | Implemented & Tested |
| Idempotency Migration | Applied |
| Idempotency Automated Tests | Passed |
| Ticket Order Creation | Implemented & Tested |
| การกันจำนวนตั๋วระหว่างรอชำระ | Observed in API |
| Free Ticket Issuance | Verified in Database |
| My Tickets API | Implemented & Tested |
| Ticket Detail API และ QR Token | Implemented & Tested |
| หน้า My Tickets และ QR | ผู้พัฒนารายงานว่าใช้งานได้ |
| Create Order ผ่าน Frontend | ผู้พัฒนารายงานว่าใช้งานได้ |
| Order History API | ผู้พัฒนารายงานว่า Postman ผ่าน |
| Order Detail API | ผู้พัฒนารายงานว่า Postman ผ่าน |
| Cancel Order ที่ CONFIRMED | Verified 409 INVALID_STATE |
| Frontend Build ก่อนชุด Orders ล่าสุด | Passed |
| Backend Automated Tests 241 เคส | Passed |

ผลทั้งหมดต้องตรวจ Regression หลัง Merge อีกครั้ง

---

# 31. Unverified or Incomplete Work

รายการต่อไปนี้ยังต้องตรวจสอบจาก Repository ล่าสุด

## 31.1 Frontend

- หน้า Orders เชื่อม API จริงครบหรือยัง
- หน้า Order Detail เชื่อม API จริงครบหรือยัง
- ปุ่มยกเลิก Order ทำงานครบหรือยัง
- Countdown และการ Refresh สถานะ
- Redirect หลังสร้าง Paid Order
- Login Redirect ของ Organizer
- Navbar และ Footer ครบทุก Role
- Vendor Route Protection ครบทุกหน้า
- Profile เชื่อมข้อมูลจริงและแก้ไขได้หรือยัง
- Favorites หลัง Merge
- Forgot Password และ Reset Password Frontend
- Contact Us
- Notifications
- Loading, Empty และ Error State ของทุกหน้า
- Mobile Responsive
- การนำ Design System ไปใช้จริง
- การนำ Mock และ Demo Component ออกจากหน้าหลัก

## 31.2 Backend

- Cancellation Success Integration Test
- Ticket Order Read Tests ใน Repository จริง
- Cancellation Automated Tests ใน Repository จริง
- การคืนโควตาเมื่อ Cancel บน Database จริง
- การเปลี่ยน Expired Status ถาวร
- Ticket Type SOLD_OUT Logic
- การป้องกัน Overselling ภายใต้ Concurrent Requests
- Payment และ Ticket Issuance Integration
- Payment Callback Idempotency
- Late Payment และ Refund
- QR Check-in และการป้องกัน Check-in ซ้ำ
- Organizer Ownership
- Vendor Ownership
- Notification Integration

## 31.3 Shared Work After Merge

- ตรวจ API Contract กับ Implementation
- ตรวจ Prisma Schema และ Migration History
- ตรวจ Frontend Route ที่ซ้ำกัน
- ตรวจ Shared Layout ที่ซ้ำกัน
- ตรวจ AuthProvider ที่ Gemini Agent อาจแก้ไข
- ตรวจ API Client ที่ถูกสร้างซ้ำ
- ตรวจ Payment Service ที่นิหน่อยพัฒนา
- ตรวจการใช้งาน Idempotency ส่วนกลาง
- ตรวจ CSS ที่อาจกระทบข้าม Role
- ตรวจ Dependency และ Lockfile
- ตรวจ Seed Data
- ตรวจ Build และ Tests ทั้งระบบ

---

# 32. Known Bugs and Previous Development Mistakes

ส่วนนี้สำคัญสำหรับป้องกันการทำผิดซ้ำ

## 32.1 Wrong Navbar After Clicking Logo

ปัญหาที่เคยเกิด

Visitor หรือ Vendor Login แล้วกดโลโก้กลับหน้า Home แต่กลับเห็น Navbar ของ Guest

สาเหตุที่เคยพบ

หน้า Home เลือก Navbar จากเงื่อนไขที่รองรับ Visitor และ Guest เท่านั้น ทำให้ Vendor ตกไปใช้ Public Navbar

Requirement

- ใช้ Role จาก AuthProvider
- ตรวจทุก Role ที่รองรับ
- ป้องกัน Guest Navbar Flash ระหว่าง Restore Session

## 32.2 Visitor Could Access Vendor Page

ปัญหาที่เคยเกิด

Visitor สามารถเปิด `/vendor-search-event` ได้โดยตรง

มีการเพิ่ม `ProtectedRoute` พร้อม Role VENDOR ในช่วงพัฒนา

Agent ต้องตรวจ Route อื่นทั้งหมดด้วย

การซ่อนเมนูอย่างเดียวไม่เพียงพอ

## 32.3 Contact Us Visible After Login

ปัญหาที่เคยเกิด

เมื่อผู้ใช้กดโลโก้กลับ Home ส่วน Contact Us แสดงอีกครั้งทั้งที่ยัง Login อยู่

ต้องกำหนดการแสดงผลจาก Auth State และรักษา Requirement ของ Footer ทุก Layout

## 32.4 Mock Data Remained After API Implementation

Frontend เคย Import Mock จาก Backend โดยตรง

```js
import {
    mockEvents,
} from '../../../backend/src/mocks/vendorMock.js';
```

เมื่อ Backend พร้อมใช้งานแล้ว หน้าจริงต้องเปลี่ยนไปใช้ API

อย่าลบ Mock File ทั้งหมดโดยไม่ตรวจว่า Vendor หรือ Organizer ยังใช้งานอยู่หรือไม่

ให้แยก Development Mock ออกจาก Production Flow

## 32.5 Frontend Folder Nested Incorrectly

เคยเกิด Error

```text
ENOENT frontend/frontend/package.json
```

สาเหตุคือรันคำสั่งจากโฟลเดอร์ `frontend` แล้วสั่งเข้า `frontend` อีกครั้ง

ตรวจ Working Directory ด้วย

```bash
pwd
ls
```

ก่อนรัน npm Commands

## 32.6 Unsaved Files

เคยเกิดกรณีเพิ่ม npm Script ใน VS Code แล้วลืม Save ทำให้ npm รายงาน

```text
Missing script: seed:organizer
```

ต้องตรวจไฟล์บน Disk จริง

อย่าสรุปว่า npm หรือ Dependency เสียก่อนตรวจว่าไฟล์ถูกบันทึกแล้ว

## 32.7 Empty Seed File

เคยมี `tickets.js` เป็นไฟล์ว่าง

เมื่อรัน

```bash
npm run seed:tickets
```

Terminal แสดงเพียงชื่อคำสั่งและจบโดยไม่มีข้อมูลใหม่

ต้องตรวจว่า Seed Script มี Implementation และมีการเรียกฟังก์ชันจริง

## 32.8 Backend Port Conflict

เคยเกิด Error

```text
EADDRINUSE: address already in use ::1:3000
```

ตรวจ Process ก่อน

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
```

ตรวจว่าเป็น Backend ของโปรเจกต์นี้หรือไม่ก่อนหยุด Process

ห้ามหยุดทุก Node Process โดยไม่ตรวจสอบ

## 32.9 Backend Not Listening

เคยพบข้อความ

```text
Completed running 'src/server.js'.
Waiting for file changes before restarting...
```

และ `curl` เชื่อมต่อไม่ได้

ต้องตรวจ Startup Logic, `app.listen()`, Startup Errors และ Process ที่กำลังฟัง Port

ใช้ Health Endpoint ยืนยันว่า Backend พร้อมใช้งานจริง

```http
GET /api/health
```

## 32.10 Terminal Running Dev Server

เคยมีกรณีพิมพ์คำสั่ง `cat`, `ls` หรือ Git แล้วไม่มี Output เพราะ Terminal กำลังรัน Development Server

ควรแยก Terminal สำหรับ

- Backend Server
- Frontend Server
- Commands และ Tests

## 32.11 Wrong Database or Empty Tables

Public Events API เคยคืนผล

```json
{
    "data": [],
    "meta": {
        "page": 1,
        "pageSize": 20,
        "totalItems": 0,
        "totalPages": 0
    }
}
```

สาเหตุหนึ่งคือยังไม่มี Event Data หรือกำลังดู Database คนละตัว

ตรวจด้วย

```sql
SELECT current_database(), current_schema();
```

ต้องตรวจ Host และ Neon Branch ประกอบด้วย เพราะหลาย Branch สามารถใช้ชื่อ Database เหมือนกันได้

Empty Result สามารถเป็นผลลัพธ์ที่ถูกต้องของ API

## 32.12 Prisma Migration Not Applied

เคยสร้าง SQL Migration ด้วย `prisma migrate diff` แล้วบันทึกไว้ที่ `/tmp`

จากนั้นรัน

```bash
npx prisma migrate deploy
```

แต่พบ

```text
No pending migrations to apply
```

สาเหตุคือ SQL ยังไม่ได้ถูกนำเข้าโฟลเดอร์ Migration ของ Prisma

Migration ต้องอยู่ในโครงสร้าง

```text
backend/prisma/migrations/<migration_name>/migration.sql
```

จึงจะถูกตรวจพบโดย `migrate deploy`

`prisma generate` สร้าง Prisma Client และไม่ได้ Apply Database Migration

## 32.13 Prisma Migration Safety

ระบบใช้ Shared Neon Database

ห้ามรันคำสั่งที่อาจล้างหรือเปลี่ยนข้อมูลจำนวนมากโดยไม่มีการตรวจสอบ เช่น

```text
prisma migrate reset
prisma db push --force-reset
DROP TABLE
TRUNCATE
```

ห้ามแก้ Migration ที่ Deploy แล้วโดยพลการ

ให้สร้าง Migration ใหม่เมื่อจำเป็น และตรวจ SQL ก่อน Deploy

## 32.14 Event Category IDs and Vendor Category IDs

เคยมี Event Categories ภาษาอังกฤษ 12 หมวด ก่อนทีมตกลงให้ใช้ภาษาไทย 16 หมวด

หลังปรับข้อมูล ID ของ `event_categories` เริ่มที่ 13 ขณะที่ Vendor Categories เริ่มที่ 1

ห้าม Hardcode ID หรือ Reset Sequence เพียงเพื่อให้ ID เหมือนกัน

## 32.15 Organizer Role Without Profile

เคยเปลี่ยนเฉพาะ Role ใน `users` แล้วไม่มี `organizer_profiles`

ทำให้ข้อมูลไม่ครบสำหรับการสร้างอีเวนต์

ต้องตรวจ Profile และความสัมพันธ์ประกอบ

## 32.16 Duplicate Sample Events

ทีมเคยมีข้อมูล Event หลายชุดที่ชื่อคล้ายกัน

ตัวอย่าง

```text
Craft & Coffee Fest
Craft & Coffee Fest 2026
```

บางงานมี Ticket Types และบางงานไม่มี

ต้องตรวจ Event ID และ Slug ก่อนวิเคราะห์ว่า Ticket API เสีย

## 32.17 SOLD_OUT Validation Inconsistency

เคยพบใน Create Order Service ว่าการตรวจสถานะอนุญาตทั้ง

```text
ON_SALE
SOLD_OUT
```

ในขณะที่ Public Ticket Types API สามารถคืน `canBook: false` สำหรับ SOLD_OUT

มีการเสนอให้แก้ Backend เพื่อปฏิเสธ SOLD_OUT

Agent ต้องตรวจว่าส่วนนี้ถูกแก้และทดสอบแล้วหรือยัง

หาก Organizer สามารถปิดขายเอง ต้องไม่เปิดขายกลับโดยอัตโนมัติโดยไม่มี Business Rule รองรับ

## 32.18 Inconsistent Expired Order Handling

เคยมีความแตกต่างในการจัดการ `payment_due_at = null`

- Booking Logic นับ Pending เฉพาะรายการที่ Deadline มากกว่าเวลาปัจจุบัน
- Read Logic บางส่วนยังอาจแสดง Pending ที่ไม่มี Deadline
- Cancellation Logic บางส่วนถือว่าไม่มี Deadline เป็นหมดเวลา

Agent ต้องตรวจสอบและกำหนดพฤติกรรมที่สอดคล้องกัน

ปกติ Paid Order ที่รอจ่ายควรมี Deadline ที่ชัดเจน

## 32.19 Missing API vs Existing Frontend

เคยมีหน้า Frontend พร้อมแล้วแต่ Backend Endpoint ยังไม่มี ทำให้เกิด HTTP 404

ตัวอย่างในช่วงพัฒนาเดิม

```http
GET /api/vendor-categories
```

ต้องตรวจการลงทะเบียน Router ใน `app.js` และ Service ใน `server.js`

ห้ามแก้ด้วยการแสดง Mock Success เพื่อซ่อนปัญหา

## 32.20 Git Diff Missing Untracked Files

คำสั่ง

```bash
git diff --stat
```

ไม่แสดงไฟล์ Untracked ทั้งหมด

ก่อน Commit ต้องตรวจ

```bash
git status -sb -uall
git diff
git diff --cached
git diff --cached --check
```

เคยพบว่าไฟล์ API ใหม่และ Tests ไม่ปรากฏใน `git diff --stat` จนกว่าจะ Stage

## 32.21 Git Merge Conflict

เคยเกิดปัญหา Merge ค้างและพยายามสลับ Branch ก่อนจบ Merge

ตัวอย่าง Error

```text
fatal: You have not concluded your merge
```

ต้องตรวจ

```bash
git status
```

ก่อนดำเนินการ Git เพิ่ม

ห้ามก๊อปวางทับไฟล์ส่วนกลางทั้งไฟล์เพื่อแก้ Conflict โดยไม่ตรวจงานของทั้งสองฝั่ง

---

# 33. Shared Files With High Merge Risk

ไฟล์ที่มีโอกาสถูกแก้โดยสมาชิกหลายคนหรือ AI Agent หลายตัว

```text
frontend/index.js
frontend/style.css
frontend/package.json
frontend/package-lock.json
frontend/src/api/AuthProvider.jsx
frontend/src/components/SiteNavbar.jsx
frontend/src/components/RoleNavbar.jsx
frontend/src/components/SiteFooter.jsx

backend/package.json
backend/package-lock.json
backend/src/app.js
backend/src/server.js
backend/src/middleware/error-handler.js
backend/prisma/schema.prisma
backend/prisma/migrations/

docs/api-contract.md
```

เมื่อแก้ Conflict ต้องตรวจให้ครอบคลุม

- Import ของทั้งสองฝั่ง
- Router Registration
- Service Initialization
- Provider Hierarchy
- Protected Routes
- Middleware Order
- Error Handler
- Environment Variables
- Dependency Changes
- Migration History

ห้ามเลือก Accept Current หรือ Accept Incoming ทั้งไฟล์โดยไม่ตรวจเนื้อหา

---

# 34. Git Workflow

ประวัติ Branch ที่เคยเกี่ยวข้อง

```text
main
mainAndorganizerMangement
amy/api-contract
chore/environment-setup
chore/prisma-setup
feat/frontend-auth
```

ชื่อ Branch `mainAndorganizerMangement` เป็นชื่อที่ผู้พัฒนาเคยระบุไว้ ให้ตรวจชื่อจริงจาก Git ก่อนใช้งาน

Agent ต้องตรวจสถานะล่าสุดด้วย

```bash
git status -sb -uall
git branch -a
git log --oneline --decorate -15
```

หากต้องการตรวจ Remote Changes

```bash
git fetch origin
```

ตรวจ Diff ของ Branch เป้าหมายเมื่อยืนยันชื่อ Branch แล้ว

```bash
git diff --stat HEAD...origin/mainAndorganizerMangement
```

ข้อกำหนด

- รักษางานที่ยังไม่ได้ Commit ของผู้ใช้
- ห้ามใช้ `git reset --hard` เพื่อล้างงานโดยพลการ
- ห้ามใช้ `git push --force` กับ Shared Branch โดยพลการ
- ห้ามลบ Branch ของสมาชิกคนอื่นโดยไม่มีเหตุผลและการอนุญาต
- ตรวจไฟล์ก่อน Stage
- ไม่ Commit Credentials
- ไม่ Commit `.env`
- ไม่ Commit `node_modules`
- ตรวจ `.gitignore` สำหรับ Generated Files และ Build Output
- ตรวจ Tests และ Build ก่อนรายงานว่า Merge พร้อมใช้งาน

ทีมเคยเลือกทำงานและ Push เข้า `main` โดยตรงในบางช่วง

Agent ต้องปรับ Workflow ให้ตรงกับ Branch และข้อตกลงล่าสุดของทีม

เอกสารนี้ไม่ได้เป็นคำสั่งให้ Push หรือ Merge Repository โดยอัตโนมัติ

---

# 35. Environment Variables and Secrets

Frontend Environment Variable สำคัญ

```text
VITE_API_URL
```

Backend Environment Variables ที่เกี่ยวข้องในระบบเดิม

```text
DATABASE_URL
SHADOW_DATABASE_URL
FRONTEND_URL
PORT
NODE_ENV
```

รวมถึงค่าเกี่ยวกับ

- JWT
- Refresh Token
- Cookie
- SMTP
- OTP
- Payment Provider
- Seed Scripts

ให้ตรวจชื่อจริงจากไฟล์ Configuration และ `.env.example`

ข้อห้าม

- ไม่เปิดเผยค่า Secret ในเอกสาร
- ไม่ส่ง Database URL ที่มีรหัสผ่านไปยัง Frontend
- ไม่ Log Access Token หรือ Refresh Token
- ไม่ Log Password หรือ OTP
- ไม่ Log QR Token
- ไม่ใส่ Payment Secret ใน `VITE_*`
- ไม่ Commit Credential ของ Neon, Ethereal หรือ Payment Provider
- หากพบ Secret ที่เคยถูกเผยแพร่ ให้แจ้งผู้ดูแลและพิจารณาหมุนเวียน Secret ตามความเหมาะสม

---

# 36. API Integration Checklist

Agent ต้องสร้างรายการตรวจสอบจาก API ที่มีจริงใน Repository

## Authentication

- [ ] Register Visitor
- [ ] Register Vendor
- [ ] Verify Email OTP
- [ ] Resend OTP
- [ ] Login
- [ ] Restore Session
- [ ] Refresh Token
- [ ] Logout
- [ ] Role Redirect
- [ ] Forgot / Reset Password ตามขอบเขตล่าสุด

## Public

- [ ] Home โหลดข้อมูลจริง
- [ ] Upcoming Events ถูกต้องตามวันและสถานะ
- [ ] Search
- [ ] Category Filter
- [ ] Province Filter
- [ ] Pagination
- [ ] Event Detail
- [ ] Public Visibility
- [ ] Role-aware Navbar
- [ ] Guest-only Contact Us
- [ ] Favorites

## Visitor

- [ ] Profile
- [ ] Ticket Selection
- [ ] Ticket Availability
- [ ] Create Free Order
- [ ] Create Paid Order
- [ ] Duplicate Booking Prevention
- [ ] Idempotency-Key
- [ ] Order History
- [ ] Order Detail
- [ ] Payment Countdown
- [ ] Cancellation
- [ ] Reservation Expiry
- [ ] My Tickets
- [ ] Ticket Detail
- [ ] Entrance QR
- [ ] Ticket Ownership

## Payment

- [ ] ตรวจ Implementation ล่าสุดของนิหน่อย
- [ ] ตรวจ Payment API Contract
- [ ] ตรวจ Sandbox และ Credentials
- [ ] สร้าง Payment จาก Ticket Order
- [ ] สร้าง Payment จาก Vendor Application
- [ ] แสดง PromptPay QR
- [ ] ตรวจ Payment Status
- [ ] ยืนยัน Payment
- [ ] ยืนยัน Ticket Order
- [ ] ออก Ticket เพียงครั้งเดียว
- [ ] จัดการ Payment Expiry
- [ ] จัดการ Payment Cancellation
- [ ] จัดการ Late Payment
- [ ] ตรวจ Refund Flow

## Organizer and Vendor

- [ ] ตรวจงานที่ Merge จากนิหน่อย
- [ ] ตรวจงานที่ Gemini Agent เพิ่ม
- [ ] ตรวจ Protected Routes
- [ ] ตรวจ Organizer Ownership
- [ ] ตรวจ Vendor Ownership
- [ ] ตรวจ Event Management API
- [ ] ตรวจ Ticket Type Management
- [ ] ตรวจ Booth Booking
- [ ] ตรวจ Vendor Application
- [ ] ตรวจ Organizer Approval และ Rejection
- [ ] ตรวจ QR Check-in
- [ ] ตรวจ Notification Flow

Checklist นี้ใช้สำหรับตรวจสอบสถานะจริงหลัง Merge

ช่องที่ยังไม่ถูกเลือกไม่ได้หมายความว่างานนั้นยังไม่ได้พัฒนา

---

# 37. Recommended Development Priorities

## Priority 0 — Repository Audit

ก่อนเขียนโค้ดเพิ่มเติม

1. ตรวจ Git Status
2. ตรวจ Branch และประวัติ Merge
3. อ่าน API Contract และ Auth Handoff
4. อ่าน Prisma Schema
5. ตรวจ Migration History
6. ตรวจ Frontend Routing
7. ตรวจ API Clients
8. ตรวจ Backend Services
9. ตรวจ Payment Implementation
10. รัน Tests และ Build Baseline
11. ระบุ Mock Data และส่วนที่ยังไม่เชื่อม API จริง
12. สรุปช่องว่างระหว่าง Requirement และ Implementation

## Priority 1 — Complete Visitor Functional Flow

ดำเนินการเฉพาะส่วนที่ยังไม่เสร็จจริง

- Order History
- Order Detail
- Cancellation
- Countdown
- Reservation Expiry
- Ticket Issuance
- My Tickets
- QR
- Role Protection
- Profile

## Priority 2 — Payment Integration

- เชื่อมกับระบบ Payment ล่าสุด
- ตรวจ Shared Payment Architecture
- รองรับ Visitor และ Vendor
- ตรวจ Idempotency
- ตรวจ Concurrency
- ตรวจการยืนยันยอด
- ตรวจการออกตั๋วหลังจ่าย
- ตรวจ Payment Failure และ Expiry
- ตรวจ Cancellation Race Condition
- ทดสอบใน Sandbox ตามที่ทีมกำหนด

## Priority 3 — End-to-End Integration

ทดสอบ Flow สำคัญครบทุก Role

- Guest ค้นหาและดูรายละเอียดงาน
- Visitor สมัครและยืนยัน OTP
- Visitor Login และ Refresh Session
- Visitor บันทึกรายการโปรด
- Visitor จองตั๋วฟรี
- Visitor จองตั๋วเสียเงิน
- Visitor ยกเลิกก่อนจ่าย
- Visitor ชำระเงินสำเร็จ
- Visitor เปิดตั๋วและ QR
- Organizer ตรวจตั๋ว
- Vendor เลือกและจองบูธ
- Vendor ชำระค่าบูธ
- Organizer อนุมัติหรือปฏิเสธร้านค้า

## Priority 4 — UI and Design

เมื่อ Functional Flow ผ่านแล้วจึงดำเนินการ

- ปรับ Design System
- รวม Shared Components
- ปรับ Public Home
- ปรับ Event Card
- ปรับ Hero Banner
- ปรับ Search และ Filter
- ปรับ Authentication Pages
- ปรับ Visitor Pages
- ตรวจความสอดคล้องกับ Vendor และ Organizer
- Responsive Design
- Accessibility
- Empty, Loading และ Error States

## Priority 5 — Final Quality Assurance

- Regression Tests
- Integration Tests
- Security Review
- API Contract Update
- Database Migration Review
- Deployment Readiness
- Environment Documentation
- README และ Handoff Update

---

# 38. Development Commands

## 38.1 Install Dependencies

จาก Project Root

```bash
cd backend
npm ci
```

```bash
cd ../frontend
npm ci
```

ใช้เมื่อ Repository มี Lockfile ที่ถูกต้องและสอดคล้องกับ `package.json`

## 38.2 Start Backend

```bash
cd backend
npm run dev
```

## 38.3 Start Frontend

เปิด Terminal เพิ่มอีกหน้าหนึ่ง

```bash
cd frontend
npm run dev
```

## 38.4 Backend Verification

```bash
cd backend
npm run lint
npm test
```

## 38.5 Frontend Verification

```bash
cd frontend
npm run lint
npm run build
```

## 38.6 Prisma Verification

```bash
cd backend
npx prisma validate
npx prisma migrate status
```

เมื่อต้องสร้าง Prisma Client ให้ตรงกับ Schema ปัจจุบัน

```bash
npx prisma generate
```

ตรวจ Target Database และการเปลี่ยนแปลง Schema ก่อนดำเนินการ Migration

## 38.7 Health Check

```bash
curl http://localhost:3000/api/health
```

## 38.8 Public Events Check

```bash
curl http://localhost:3000/api/events
```

## 38.9 Check Local Changes

```bash
git status -sb -uall
git diff --stat
git diff --check
git diff --cached --stat
git diff --cached --check
```

---

# 39. Non-negotiable Requirements

AI Coding Agent ต้องรักษา Requirement ต่อไปนี้ เว้นแต่ผู้พัฒนาจะยืนยันการเปลี่ยนแปลง

## Authentication and Authorization

1. ใช้ระบบ Authentication เดิมเป็นพื้นฐาน
2. Protected API ต้องตรวจ Authentication ที่ Backend
3. ตรวจ Role และ Ownership ทุกครั้งที่จำเป็น
4. ป้องกันการเข้าถึงข้อมูลของบัญชีอื่น
5. รักษา Session หลัง Refresh ตามกลไกเดิม
6. ไม่เปิดเผย Token และ Credentials
7. ห้ามสร้าง Login หรือ AuthProvider ซ้ำโดยไม่จำเป็น

## Public and Layout

8. Guest สามารถดูอีเวนต์สาธารณะได้
9. ห้ามเปิดเผย Event Draft ผ่าน Public API
10. Navbar ต้องคง Role หลังกลับหน้า Home
11. Contact Us แสดงสำหรับ Guest ตาม Requirement เดิม
12. ป้องกันการแสดงข้อมูลข้ามบัญชี
13. รักษา Route เดิมหรือจัด Redirect หากต้องเปลี่ยน URL

## Ticket Booking

14. หนึ่งบัญชีจองตั๋วได้หนึ่งใบต่อหนึ่งอีเวนต์ตามกติกาเดิม
15. Backend เป็นผู้กำหนดราคาและจำนวน
16. Backend ตรวจโควตาและช่วงเปิดขาย
17. ตั๋วฟรียืนยันและออกตั๋วได้ทันที
18. ตั๋วเสียเงินต้องรอการยืนยันการชำระ
19. ห้ามออกตั๋วซ้ำ
20. ห้ามจองเกินจำนวนของ Ticket Type หรือ Event
21. ห้ามใช้จำนวนบูธแทนจำนวนตั๋ว
22. รักษา Transaction และ Concurrency Control
23. ใช้ Idempotency Service ส่วนกลาง

## Orders and Payments

24. ผู้ใช้ดูและยกเลิกเฉพาะ Order ที่ตัวเองเป็นเจ้าของ
25. ยกเลิกได้เฉพาะ Order ที่ผ่านเงื่อนไข
26. ห้ามยกเลิก Order ที่ชำระหรือยืนยันแล้วผ่าน Cancel Endpoint
27. ต้องคืนโควตาเมื่อ Order ถูกยกเลิกหรือหมดเวลา
28. Countdown ต้องอ้างอิง Deadline จาก Backend
29. Payment ต้องตรวจยอดและสถานะจากแหล่งที่เชื่อถือได้
30. ห้ามสร้าง Payment และ Ticket Issuance Logic ซ้ำ
31. ตรวจสอบการทำรายการพร้อมกันและ Callback ซ้ำ
32. รักษาความแตกต่างระหว่าง Ticket QR กับ Payment QR

## Database and Repository

33. ใช้ Prisma Schema และ Migration History ล่าสุด
34. ห้าม Reset Shared Neon โดยพลการ
35. ห้าม Hardcode Database ID
36. ห้ามลบข้อมูลของสมาชิกคนอื่นโดยไม่มีการอนุญาต
37. ห้าม Commit Secrets
38. ห้ามทับงานที่สมาชิกหรือ Gemini Agent พัฒนาแล้วโดยไม่ตรวจสอบ
39. ห้ามรายงานว่าทดสอบสำเร็จโดยไม่มีผลทดสอบจริง
40. ให้ความสำคัญกับ Functional Completion ก่อน Redesign

---

# 40. Definition of Done

งานแต่ละ Feature จะถือว่าเสร็จเมื่อผ่านเงื่อนไขที่เกี่ยวข้อง

- Source Code อยู่ใน Repository และ Import ถูกต้อง
- Frontend เชื่อม Backend API จริง
- Database Read และ Mutation ถูกต้อง
- Authentication และ Authorization ถูกต้อง
- ผู้ใช้ไม่สามารถเข้าถึงข้อมูลของคนอื่นได้
- มี Loading, Error, Empty และ Success State ที่เหมาะสม
- รองรับ Refresh และ Direct URL
- ไม่มี Duplicate Submission ที่ก่อให้เกิดข้อมูลซ้ำ
- Business Rules ถูกบังคับใช้ที่ Backend
- Automated Tests ที่เกี่ยวข้องผ่าน
- Frontend Build ผ่าน
- ไม่มี Lint Error ใหม่จากงานที่เพิ่ม
- API Contract สอดคล้องกับ Implementation
- ตรวจ Regression ของระบบเดิม
- ไม่มี Secrets หรือข้อมูลอ่อนไหวรั่วไหล
- ระบุข้อจำกัดและกรณีที่ยังไม่ได้ทดสอบอย่างชัดเจน

การแสดงหน้าเว็บได้เพียงอย่างเดียวยังไม่เพียงพอที่จะยืนยันว่า Flow สมบูรณ์

ต้องตรวจตั้งแต่ Frontend ไปจนถึง Backend และ Database ตามขอบเขตของ Feature นั้น

---

# 41. Instructions for the Next AI Coding Agent

คุณกำลังรับช่วงพัฒนา EventHub ต่อจากทีมเดิม ซึ่งมี Source Code หลายส่วนที่พัฒนาและทดสอบจริงแล้ว

ให้เริ่มจาก Repository Audit และวิเคราะห์งานล่าสุดหลัง Merge โดยเฉพาะงานของนิหน่อยและ Gemini Agent

แนวทางการทำงาน

1. อ่านเอกสารนี้และ `docs/api-contract.md`
2. อ่าน `docs/auth-handoff.md` หากมี
3. ตรวจ Source Code และ Prisma Schema ปัจจุบัน
4. ตรวจ Branch, Commit และ Uncommitted Changes
5. รัน Tests, Lint และ Build เพื่อสร้าง Baseline
6. แยก Feature ที่เสร็จแล้วออกจาก Placeholder และ Mock
7. ตรวจระบบที่มีการพัฒนาซ้ำหรือขัดแย้งกันหลัง Merge
8. วางลำดับแก้ไขตามผลกระทบต่อ Functional Flow
9. ใช้ Implementation เดิมที่ถูกต้องและผ่านการทดสอบเป็นพื้นฐาน
10. เพิ่มเฉพาะสิ่งที่จำเป็นต่อการปิดงาน
11. เพิ่ม Tests สำหรับ Business Rules และกรณีที่มีความเสี่ยง
12. ตรวจผลจริงก่อนประกาศว่างานเสร็จ
13. อัปเดต Documentation ให้ตรงกับระบบล่าสุด

เมื่อแก้ไขงานเสร็จ ให้สรุปแก่ผู้พัฒนาเป็นภาษาไทย โดยระบุ

- งานที่พบว่าพัฒนาเสร็จอยู่แล้ว
- งานที่แก้ไขเพิ่มเติม
- ไฟล์ที่แก้ไข
- API ที่เพิ่มหรือเปลี่ยน
- การเปลี่ยนแปลง Database หากมี
- ผล Tests, Lint และ Build
- สิ่งที่ยังไม่ได้ทดสอบ
- ความเสี่ยงที่ยังเหลือ
- งานที่ต้องประสานกับสมาชิกทีม
- ขั้นตอนที่ต้องดำเนินการต่อ

ให้รักษา Architecture และ Business Rules ของ EventHub พร้อมปรับปรุงระบบอย่างค่อยเป็นค่อยไป

เป้าหมายหลักคือให้ Guest, Visitor, Vendor และ Organizer สามารถใช้งานระบบร่วมกันได้ครบทุกขั้นตอนผ่านข้อมูลจริง มีการควบคุมสิทธิ์ที่ถูกต้อง และพร้อมสำหรับการทดสอบระบบทั้งหมดก่อนส่งโปรเจกต์

---

**Document:** `docs/frontend-handoff.md`

**Project:** EventHub — Event Management Website

**Original Frontend and Visitor Developer:** Ammie

**Original Organizer, Vendor and Payment Developer:** นิหน่อย

**Handoff Baseline:** 5 December 2026

**Verification Requirement:** Re-audit the latest merged repository before implementation.