EVENT-MANAGEMENT-WEBASITE API Contract
Description
version 1.0

<!--
Stack: HTML + JavaScript + Tailwind + Vite → Node.js + Express → Prisma → PostgreSQL
ไม่มี ADMIN role/API ในเว็บหลัก; Organizer และ Event ถูก provision จาก back-office
Organizer ที่ระบบเตรียมให้เป็น ACTIVE ใช้ Login/Recovery เดิม ตาม C04. Prisma ไม่มี must_change_password และไม่ต้องเพิ่ม field นี้
Auth: access JWT อายุประมาณ 15 นาทีอยู่ใน frontend memory; refresh token เป็น opaque token ใน HttpOnly cookie, มี rotation/session storage
API base คือ /api, JSON ใช้ camelCase, DB ใช้ snake_case, path ใช้ kebab-case
ID แบบ bigint ส่งผ่าน API เป็น decimal string
Vendor: เลือก Booth → จ่ายก่อน → PAID_PENDING_REVIEW → Organizer Approve = CONFIRMED; Reject → REFUND_HOLD → Refund
Reject Vendor ต้องสร้าง refund + notification แบบ atomic และ Booth จะกลับ AVAILABLE ก็ต่อเมื่อ refund COMPLETED จริง
Ticket ฟรี: confirm/ออกบัตรได้เลย ไม่ต้องมี payment row
Ticket เสียเงิน: reserve จำนวนไว้ระหว่าง PENDING_PAYMENT; ออก ticket หลัง payment confirmed
จำนวน ticket ที่เหลือต้องหักทั้ง confirmed และ pending unpaid ที่ยังไม่หมดอายุ เพื่อกันขายเกิน
Payment / Refund / Payout แยก responsibility กันชัดเจน
Payout: gross - refunds - platform fee; MVP กำหนด platform fee = 0 ได้
Notification ให้ Backend เป็นคนสร้างและ deduplicate
Socket.IO optional — REST API ต้องใช้งานได้ครบโดยไม่มี Socket.IO
OpenAPI/API Contract ต้องเป็นข้อตกลงเดียวกัน ไม่ปล่อยให้เอกสารสองชุดขัดกัน -->

## base URL: /api
- Frontend: HTML, JavaScript, Tailwind CSS, Vite
- Backend: Express → Service → Prisma ORM → PostgreSQL; migrations ด้วย Prisma Migrate
- ไฟล์นี้กำหนดว่าหน้าเว็บเรียก API อะไร ส่งอะไร และ Backend ตอบอะไรกลับมา
- ชื่อ field ใน API ไม่จำเป็นต้องเหมือนชื่อ column ใน Database ให้ Backend แปลงชื่อให้ตรงตามไฟล์นี้
- รายละเอียดที่เติม เช่น อายุ OTP, pagination และ response เป็นข้อกำหนดสำหรับทำ v1.0 นี้ ไม่ได้หมายความว่า Backend หรือ Database ทำรองรับแล้ว
- ส่วนที่ต้องรองรับเพิ่มตอน implement: ที่เก็บ session/refresh token, ผล Idempotency-Key, ประวัติ gateway event ที่ประมวลผลแล้ว และงานส่งอีเมล/แจ้งเตือน/คืนเงินที่ retry ได้ จะใช้ตารางหรือที่เก็บข้อมูลถาวรอื่นก็ได้ ไม่ได้บังคับให้เพิ่ม field เหล่านี้ในทุกตาราง
- ต้องมี constraint/transaction ป้องกันจองตั๋วเกินหนึ่งใบต่อบัญชีต่ออีเวนต์, ออกตั๋วซ้ำต่อ order item, payment อ้างอิง application หรือ order เพียงอย่างเดียว และคืนเงินซ้ำ ข้อความใน Contract อย่างเดียวไม่ทำให้ Database บังคับกติกาเหล่านี้
- ไฟล์นี้แก้เฉพาะ API Contract ไม่ได้แก้ไฟล์ DBML; ก่อนสร้าง migration ต้องแก้ syntax ของ DBML และตั้ง max_per_order ให้เป็น 1 ตามกติกานี้
- Payment Gateway ยังไม่ได้ระบุผู้ให้บริการในข้อมูลที่ส่งมา ส่วน API ที่หน้าเว็บเรียกกำหนดไว้แล้ว แต่ต้องทำ adapter และตรวจ webhook ตามเอกสารของ gateway ที่เลือกก่อนเปิดรับเงินจริง
Context
ทีม EventHub ผ่านกระบวนการนอกระบบ → no API ในเว็บหลัก
- เตรียมบัญชี Organizer ให้ใช้งานได้เลย ตั้ง accountStatus = ACTIVE และไม่บังคับเปลี่ยนรหัสผ่านครั้งแรก
- Organizer ไม่ต้องยืนยัน OTP ตอนที่ทีมเตรียมบัญชีให้ และไม่มี Public Register สำหรับ Organizer
- เตรียม Event, Category mappings, Images, Booth zones/types/booths, Ticket types แล้วผูก events.organizer_profile_id ให้ Organizer
- ไม่มี role ADMIN ในเว็บหลัก คำว่า “ทีม EventHub” หมายถึงทีมที่จัดเตรียมข้อมูลนอกเว็บหลัก
Organizer เจ้าของอีเวนต์ → have API
- ดูอีเวนต์ที่ได้รับมอบหมาย
- ดูบูธและสถานะการจอง
- อนุมัติ/ปฏิเสธใบสมัครร้านค้าและ check-in ผู้เข้างาน
- ดูข้อมูล/สถิติ/การเงินของงานตัวเอง
- ไม่มี API สร้างหรือแก้โครงสร้างอีเวนต์ในเว็บหลัก

กติกาการจอง
- Vendor จองบูธและจ่ายก่อน Organizer พิจารณา
- เมื่อปฏิเสธต้องคืนเงินให้สำเร็จก่อนปล่อยบูธ
- Vendor เดียวจองหลายบูธในงานเดียวกันได้ แต่หนึ่ง application อ้างถึงหนึ่งบูธ
- ราคาของพื้นที่บูธและตั๋วของ Visitor ไม่สามารถแก้ไขได้ภายหลังเริ่มเปิดรับจอง แม้ทีมเตรียมข้อมูลก็ต้องรักษากติกานี้
- 1 บัญชีจองตั๋วได้ 1 ใบต่ออีเวนต์ แม้เลือกตั๋วคนละประเภท ถ้ามีรายการรอจ่ายอยู่ ต้องให้รายการเดิมหมดเวลาหรือยกเลิกก่อนจ่ายจึงจะเริ่มจองใหม่ได้
- ถ้าเคยยืนยันตั๋วของงานนั้นแล้ว ไม่ให้จองใบใหม่อีก รวมถึงตั๋วที่ใช้เข้างานแล้ว และรายการที่คืนเงินภายหลัง
- เงินเข้าแพลตฟอร์มผ่าน gateway ก่อน แล้วจึง settlement ให้ Organizer
- สินค้าร้านค้าเป็นข้อมูลแสดงประกอบร้าน ไม่ใช่ระบบซื้อขายสินค้า
- Socket.IO เป็น optional; REST ต้องทำงานได้โดยไม่พึ่ง real-time
นโยบายที่กำหนดเพิ่มในฉบับนี้
- ID bigint ส่งเป็น decimal string; เงินส่งเป็น JSON number หน่วย THB ไม่เกินสองตำแหน่ง
- Access JWT อายุ 15 นาที เก็บใน memory ของ frontend; refresh token เป็นค่าสุ่ม อายุสูงสุด 7 วัน อยู่ใน HttpOnly cookie มีการเปลี่ยน refresh token ทุกครั้งที่ refresh และเก็บข้อมูล session ฝั่ง Backend
- เวลากันบูธ/ตั๋ว 15 นาที แต่ไม่เลยเวลาปิดรับจอง/ปิดขายและเวลาเริ่มงาน; QR ต้องไม่หมดอายุช้ากว่ารายการจอง
- จองบูธที่ราคา > 0 เท่านั้น บูธฟรีอยู่นอกขอบเขต
- ตั๋วราคา 0 รองรับ
- Category eligibility เทียบ ID ที่ตรงกันโดยตรง ไม่ขยาย parent-child โดยอัตโนมัติ ทีมจัดงานต้องใส่ category ย่อยที่ยอมรับด้วย
- ยกเลิกบูธ/ตั๋วเองได้เฉพาะก่อนจ่าย หลังจ่ายไม่มี API ให้ผู้จองยกเลิกเอง
- คืนเงินเต็มจำนวนต่อ payment เท่านั้น
- ซื้อบัตรได้เฉพาะ VISITOR
- Favorites ใช้ในVISITOR ที่ ACTIVE
- Check-in ใช้บัญชี Organizer เจ้าของงาน
- Platform fee ของ MVP = 0; payout เป็นกระบวนการของทีม EventHub หน้าเว็บ Organizer อ่านผลได้
- หน้าแผนผังใช้รูปที่ทีมเตรียมและรายการ boothCode; ยังไม่มีพิกัดหรือให้คลิกเลือกบูธบนรูป
- v1.0 รับ URL รูปที่เตรียมไว้แล้ว ยังไม่มี API อัปโหลดไฟล์ รูปต้องเป็น HTTPS URL ที่เข้าถึงได้ และ Backend ไม่ดาวน์โหลด URL ที่ผู้ใช้ส่งมาเอง

## General Rules
1.1 Data Format และ naming
- JSON UTF-8; request ที่มี body ใช้ Content-Type: application/json ยกเว้น webhook ตาม gateway
- Request และ Response ใช้ camelCase เช่น firstName, floorPlanImageUrl
- Database ใช้ snake_case เช่น first_name, floor_plan_image_url
- path ใช้ kebab-case เช่น /vendor-applications, /ticket-orders
- ทุก endpoint ในไฟล์นี้เขียน /api ไว้แล้ว ไม่ต้องเติมซ้ำ
- {id} หรือ {eventId} คือค่าที่ต้องแทนจริง เช่น /api/events/101
- ID ทุกชนิดเป็น string ตรง pattern ^[1-9][0-9]*$ และไม่เกิน signed bigint ของ PostgreSQL เช่น "101"
- Unknown request fields, duplicate query keys, enum ที่ไม่รู้จัก และ PATCH body ว่าง → 422 VALIDATION_ERROR
- GET/DELETE ไม่มี body; ห้ามส่ง password, access token, refresh token หรือ QR token ใน query string
- Body JSON สูงสุด 64 KiB → เกินแล้ว 413 PAYLOAD_TOO_LARGE; Content-Type ผิด → 415 UNSUPPORTED_MEDIA_TYPE
- PATCH: ไม่ส่ง field = ไม่แก้; null = ล้างค่าเฉพาะ field ที่อนุญาตให้ว่าง; ห้ามส่ง null ให้ required field
- ไม่ส่ง passwordHash, otpHash, tokenHash, refresh token, provider secrets, เลขบัญชีเต็ม หรือ organizerNote ไปยัง public API
- ตัวอย่าง Response แสดงชื่อ field ที่ต้องส่ง ถ้ายังไม่มีค่าให้ใช้ null เฉพาะ field ที่ระบุว่า nullable; array ที่ไม่มีรายการใช้ []
- field ใน Request ที่ไม่ได้ระบุว่า optional ต้องส่งมา; field แบบ optional ถ้าไม่ได้กำหนด default ให้ถือว่า null ตอนสร้าง
- String ตัดช่องว่างหัวท้ายก่อนตรวจ ยกเว้น password/token/OTP; ค่าที่ต้องมีข้อความห้ามเป็น string ว่าง
- Email สูงสุด 255 ตัวอักษร ตรวจรูปแบบและแปลงเป็นตัวพิมพ์เล็กก่อนตรวจซ้ำ; phone เป็น string สูงสุด 30 ตัวอักษร
- URL ยาวไม่เกิน 2,048 ตัวอักษร; ข้อความยาวประเภท description/message/note ไม่เกิน 5,000 ตัวอักษร เว้นแต่กำหนดไว้ต่างหาก
- ข้อความจากผู้ใช้เป็น plain text หน้าเว็บต้องแสดงเป็นข้อความ ไม่เอาไป render เป็น HTML โดยตรง

1.2 Authentication และ User Roles
- VISITOR
- VENDOR
- ORGANIZER
- Guest คือผู้ที่ยังไม่ได้เข้าสู่ระบบ อาจยังไม่มีบัญชี หรือมีบัญชีแล้วแต่ยังไม่ Log in ก็ได้
- Public = ไม่ต้อง Log in
- API ที่ต้อง Log in ส่ง Authorization: Bearer <accessToken> และบัญชีต้อง ACTIVE
- Backend หา userId จาก token ไม่รับ userId ของเจ้าของรายการจาก body
- ตรวจ role และความเป็นเจ้าของทุกครั้ง ห้ามเปลี่ยน ID เพื่ออ่านหรือแก้รายการของคนอื่น
- role ไม่ตรง → 403 FORBIDDEN; resource ไม่มีหรือไม่ใช่ของผู้เรียก → 404 ..._NOT_FOUND
- Refresh token ส่งผ่าน cookie เท่านั้น ไม่ส่งซ้ำใน JSON, localStorage หรือ sessionStorage
- เก็บ hash ของ refresh token แต่ละรุ่นพร้อมเวลาที่ใช้แล้ว โดยเก็บประวัติจน session หมดอายุ เพื่อให้ตรวจการใช้ token เก่าซ้ำได้ การใช้ token เดิมและออก token ใหม่ต้องทำแบบ atomic หมายถึงคำขอที่เข้ามาพร้อมกันต้องไม่สามารถใช้ token เดียวกันออก token ใหม่สำเร็จได้ทั้งคู่
- Frontend กับ API ใช้ same-site deployment ใน v1.0; production ใช้ HTTPS
- Cookie ชื่อ eventhub_refresh; HttpOnly; Secure; SameSite=Lax; Path=/api/auth; ไม่กำหนด Domain; อายุไม่เกิน session ที่เหลืออยู่
- เฉพาะ localhost HTTP ตอนพัฒนาให้ปิด Secure ได้; ถ้าเปลี่ยนไป deploy แบบ cross-site ต้องปรับ cookie และ CSRF policy ก่อน
- Login, refresh และ logout ตรวจ Origin ให้ตรง frontend ที่อนุญาต และ frontend ใช้ credentials: "include"; Origin ผิดตอบ 403 INVALID_ORIGIN
- CORS อนุญาตเฉพาะ frontend origin ที่ตั้งค่าไว้ ไม่ใช้ * กับ credentials
1.3 Date Format / Time
- ใช้ ISO 8601 พร้อม timezone; Response ส่ง UTC ลงท้าย Z
- ตัวอย่าง Response: 2027-03-12T03:00:00Z = 10:00 น. ประเทศไทย
- Frontend แสดงเวลา Asia/Bangkok
- เวลาเงินเข้า/check-in/สร้างข้อมูลมาจาก server หรือข้อมูล gateway ที่ตรวจแล้ว ไม่รับจาก browser
- ช่วงเวลาเปิดรับใช้ startAt <= now < endAt; เมื่อถึงเวลาหมดอายุถือว่าหมดสิทธิ์ทันที แม้งานล้างรายการหมดอายุจะยังไม่ทำงาน
1.4 Money Format
จำนวนเงินใช้ Number หน่วยเป็นบาท
{
  "price": 5000.00
}
- 5000 และ 5000.00 มีความหมายเท่ากัน; UI format สองตำแหน่ง
- ใช้ decimal/integer satang ฝั่ง Backend ห้ามใช้ floating point คำนวณบัญชี; gateway แปลงหน่วยตาม adapter
- ยอด order/application/payment คำนวณจาก server ไม่รับยอดหรือสถานะการจ่ายจาก browser
- จำนวนเงินไม่ติดลบและไม่เกินขนาด column ใน Database
1.5 การดึงหลายรายการ
- API แบบรายการใช้ page เริ่มที่ 1, default 1 และ pageSize default 20, สูงสุด 100
- ส่งเป็นจำนวนเต็มบวก ถ้าผิดตอบ 422 VALIDATION_ERROR
- ใช้ filter ได้เฉพาะที่ endpoint นั้นระบุ; ทุก list รับ page/pageSize โดยไม่ต้องเขียนซ้ำ
- เรียง default createdAt ใหม่ก่อน แล้ว id มากก่อน เว้นแต่ระบุอย่างอื่น
- ไม่พบรายการหรือหน้าที่ขอเกินจำนวนหน้า → 200 พร้อม data: []
1.6 การกดซ้ำและการจองพร้อมกัน
- API สร้างใบสมัคร สร้าง order สร้าง payment และ approve/reject/cancel ใช้ header Idempotency-Key เป็น UUID ที่ frontend สร้างต่อหนึ่งการกดทำรายการ
- ถ้าขอซ้ำเพราะเน็ตหลุด ให้ส่ง key เดิมและ body เดิม Backend คืนผลเดิม ไม่สร้างรายการใหม่
- ขอบเขต key คือ user + method + path; key เดิมแต่ body ไม่เหมือนเดิม → 409 IDEMPOTENCY_KEY_REUSED
- ไม่ส่ง Idempotency-Key หรือรูปแบบไม่ใช่ UUID ใน endpoint ที่กำหนด → 422 VALIDATION_ERROR
- เก็บผลที่ทำรายการสำเร็จอย่างน้อย 24 ชั่วโมง; ถ้าคำขอแรกยังทำอยู่ตอบ 409 REQUEST_IN_PROGRESS พร้อม Retry-After: 1
- Request ที่ validation ไม่ผ่านยังไม่ถือว่าทำรายการสำเร็จ; การ retry หลัง error ต้องไม่ทำผลข้างเคียงซ้ำ
- Backend ต้องตรวจจำนวนตั๋ว/บูธและเปลี่ยนข้อมูลที่เกี่ยวข้องใน transaction พร้อมป้องกันการแย่งกันจอง ห้ามตรวจว่าว่างแล้วบันทึกแยกกันแบบไม่มีการป้องกัน
- ต่อให้ key หมดอายุ กติกาหนึ่งตั๋วต่อบัญชีต่ออีเวนต์, หนึ่งเจ้าของบูธในเวลาเดียวกัน, จ่าย/คืนเงิน/ออกตั๋วไม่ซ้ำยังต้องทำงาน
- การเรียก gateway หรือส่งอีเมลทำหลังบันทึกงานที่ต้องทำไว้อย่างทนทาน ถ้าระบบล่มต้องลองทำต่อได้ ไม่สูญหายและไม่ทำซ้ำ
Standard Success Response
- 200: อ่าน/แก้ไข/ทำ action สำเร็จ
- 201: resource ใหม่; มี Location ของ resource
- 202: รับงาน async แล้ว ยังไม่ยืนยันว่าจ่าย/คืนเงินสำเร็จ
- 204: ไม่มี body และไม่มี JSON envelope
- Action ที่เขียนว่า body {} ให้ส่ง JSON object ว่าง
- ถ้าเขียนว่า data: Application หมายถึงห่อ object ตามรูปแบบ Application ในหัวข้อนั้นด้วย { "data": ... }; ถ้า data: Application[] ใช้ envelope แบบหลายรายการ

API ที่ดึงข้อมูลเดี่ยว:
{
  "data": {
    "id": "101",
    "title": "Bangkok Coffee Market 2027"
  }
}

API ที่ดึงหลายรายการ:
{
  "data": [
    { "id": "101", "title": "Bangkok Coffee Market 2027" }
  ],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "totalItems": 1,
    "totalPages": 1
  }
}
- totalItems นับหลัง filter; totalPages = ceil(totalItems / pageSize) ถ้าไม่มีรายการให้เป็น 0
- ตัวอย่างข้างบนใช้สาธิต envelope; field จริงของแต่ละ resource ให้ใช้ตามหัวข้อด้านล่าง
- Action ที่ตอบข้อความใช้ { "data": { "message": "..." } }
Standard Error Response
ทุก Error จาก API ของเราใช้รูปแบบเดียวกัน
{
  "timestamp": "2026-11-09T06:00:00Z",
  "status": 422,
  "error": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "path": "/api/auth/register/visitor",
  "requestId": "c987a72e-96df-4c4b-925a-67542bb83214",
  "details": [
    { "field": "email", "code": "INVALID_EMAIL", "message": "Invalid email format" }
  ]
}
- requestId สร้างจาก Backend และคืนใน header X-Request-Id ทั้ง success/error
- details ใช้ [] เมื่อไม่มีรายละเอียด field; ไม่ส่ง stack trace, SQL, password หรือ token ใน error/log
- Frontend ใช้ error ตัดสินกรณี ไม่ใช้ข้อความ message เป็นเงื่อนไข
- ทุก endpoint ใช้ error กลางตามบริบท ส่วนด้านล่างจะระบุ error ธุรกิจที่เกี่ยวข้องเพิ่ม

Status	ความหมาย / ตัวอย่าง error
400	Request อ่านไม่ได้ เช่น INVALID_JSON
401	ยังไม่ได้ Login หรือ token ใช้ไม่ได้: AUTH_REQUIRED, INVALID_TOKEN, TOKEN_EXPIRED, SESSION_EXPIRED
403	Login แล้วแต่ไม่มีสิทธิ์ หรือบัญชีใช้ไม่ได้: FORBIDDEN, ACCOUNT_NOT_ACTIVE, INVALID_ORIGIN
404	หา Resource ไม่เจอ เช่น EVENT_NOT_FOUND
409	ข้อมูลชนกันหรือทำในสถานะนี้ไม่ได้ เช่น BOOTH_UNAVAILABLE, INVALID_STATE
413	Body ใหญ่เกิน: PAYLOAD_TOO_LARGE
415	Content-Type ผิด: UNSUPPORTED_MEDIA_TYPE
422	ข้อมูลข้างในผิดเงื่อนไข: VALIDATION_ERROR
429	เรียกบ่อยเกินไป: RATE_LIMITED; มี Retry-After หน่วยวินาที
500	Backend เกิดข้อผิดพลาด: INTERNAL_SERVER_ERROR
503	ระบบที่เรียกต่อใช้งานไม่ได้: PAYMENT_PROVIDER_UNAVAILABLE, SERVICE_UNAVAILABLE


## Authentication
# Register
Public: Visitor และ Vendor เท่านั้น
กติกาข้อมูลสมัคร:
- email ถูกต้อง ไม่ซ้ำใน users ทุก role
- password อย่างน้อย 12 ตัวอักษร และขนาด UTF-8 ไม่เกิน 72 bytes มีตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก และตัวเลข; อนุญาตอักขระพิเศษ ไม่ตัดช่องว่างของ password
- firstName/lastName อย่างละ 1–100 ตัวอักษร
- phone optional และ nullable
- ห้ามส่ง role/accountStatus เอง ใช้ role ตาม endpoint
- สร้าง user เป็น PENDING_EMAIL และจัดคิวส่ง OTP หลังบันทึกสำเร็จ; บันทึก password แบบ hash เท่านั้น ถ้าส่งอีเมลล้มเหลวให้ retry หรือขอ OTP ใหม่ ไม่ย้อนลบบัญชีที่สร้างแล้ว
- จำกัดสมัคร 5 ครั้ง/ชั่วโมง/IP; การส่ง OTP ใช้ข้อจำกัดในหัวข้อ Resend

Visitor: POST /api/auth/register/visitor
Authentication: Not required
Request:
{
  "email": "amy@example.com",
  "password": "StrongPassword123!",
  "firstName": "Sasikan",
  "lastName": "Annnaua",
  "phone": "0812345678"
}
Success: 201 Created; Location: /api/auth/me (ใช้หลังยืนยันอีเมลและ Login)
{
  "data": {
    "userId": "101",
    "email": "amy@example.com",
    "role": "VISITOR",
    "accountStatus": "PENDING_EMAIL"
  }
}
Errors: 422 VALIDATION_ERROR, 409 EMAIL_ALREADY_EXISTS, 429 RATE_LIMITED

Vendor: POST /api/auth/register/vendor
Authentication: Not required
Request ใช้ข้อมูลบัญชีเหมือน Visitor และเพิ่ม shopName กับ categoryIds:
{
  "email": "shop@example.com",
  "password": "StrongPassword123!",
  "firstName": "Sasikan",
  "lastName": "Annnaua",
  "phone": "0812345678",
  "shopName": "Amy Coffee",
  "categoryIds": ["5", "6"]
}
- shopName 1–200 ตัวอักษร; categoryIds ต้องมี 1–20 ID ไม่ซ้ำ และเป็น category ที่ active
- Backend สร้าง users, vendor_profiles และ vendor_profile_categories ใน transaction เดียวกัน; จัดคิวส่ง OTP หลังบันทึกสำเร็จ ถ้าส่งอีเมลไม่สำเร็จให้ retry โดยไม่สร้างบัญชีซ้ำ
- Success: 201 รูปแบบเหมือน Visitor แต่ role เป็น VENDOR; Location /api/auth/me
- Errors เหมือน Visitor; category ใช้ไม่ได้ → 422 VALIDATION_ERROR ระบุ field categoryIds

Organizer: ทีม EventHub เตรียมให้
- ไม่มี POST /api/admin/organizers ในเว็บหลัก
- ทีมเตรียม users role ORGANIZER, accountStatus ACTIVE และ organizer_profiles
- บัญชี Organizer ที่ provision ใช้รหัสผ่านจาก back-office และเข้าสู่ระบบได้โดยไม่ผ่าน OTP registration หรือขั้นเปลี่ยนรหัสผ่านครั้งแรก (C04)
- Organizer ใช้ Login/Logout/Forgot Password เหมือนบัญชีอื่นได้

# Verify email
POST /api/auth/verify-email
Authentication: Not required
{ "email": "amy@example.com", "otp": "123456" }
- OTP เป็น string ตัวเลข 6 หลัก อายุ 5 นาที ใช้ได้ครั้งเดียว ผูกกับ email และ purpose สมัคร/ยืนยันอีเมล
- ใช้ได้เฉพาะ OTP ล่าสุด; เก็บ hash; ผิดได้ไม่เกิน 5 ครั้งต่อ OTP แล้วต้องขอใหม่
- ยืนยันสำเร็จเปลี่ยน PENDING_EMAIL → ACTIVE และบันทึก emailVerifiedAt โดยไม่ออก token อัตโนมัติ
- Success 200: data: { userId, email, role, accountStatus: "ACTIVE" }
- Errors: 422 OTP_INVALID, 409 OTP_EXPIRED, 409 OTP_ATTEMPTS_EXCEEDED, 409 EMAIL_ALREADY_VERIFIED, 403 ACCOUNT_NOT_ACTIVE
- ไม่พบ email ใช้ 422 OTP_INVALID; บัญชี SUSPENDED/DISABLED ห้ามเปิดใช้งานผ่าน OTP

# Resend OTP
POST /api/auth/resend-verification-otp
Authentication: Not required
{ "email": "amy@example.com" }
- ส่งใหม่ได้หลัง 60 วินาที ไม่เกิน 5 ครั้ง/ชั่วโมง/email และ 20 ครั้ง/ชั่วโมง/IP
- OTP เก่าของ purpose นี้ใช้ไม่ได้เมื่อออก OTP ใหม่
- Success 202: data: { message: "If verification is needed, an OTP will be sent." }
- ตอบเหมือนกันกรณีไม่มีบัญชีหรือยืนยันแล้ว; ส่งจริงเฉพาะ PENDING_EMAIL
- Errors: 422 VALIDATION_ERROR, 429 RATE_LIMITED

# Login
POST /api/auth/login
Authentication: Not required; ตรวจ Origin
Request:
{ "email": "amy@example.com", "password": "StrongPassword123!" }
Success 200:
{
  "data": {
    "accessToken": "ACCESS_TOKEN",
    "tokenType": "Bearer",
    "expiresIn": 900,
    "user": {
      "id": "101",
      "email": "amy@example.com",
      "firstName": "Sasikan",
      "lastName": "Annnaua",
      "phone": "0812345678",
      "role": "VISITOR",
      "accountStatus": "ACTIVE"
    }
  }
}
- ตั้ง refresh token ใน Set-Cookie ตาม General Rules; ไม่ใส่ refreshToken ใน JSON
- user ในตัวอย่างคือรูปแบบ User ที่ใช้ร่วมกับ Get Current User และ Refresh; phone nullable
- ตรวจ JWT signature, algorithm ที่อนุญาต, issuer, audience, exp และ session ที่ยังไม่ถูกยกเลิกทุกครั้ง
- access JWT มี sub เป็น user ID แบบ string และ sid เป็น session ID แบบ string
- sub ใช้ระบุว่าเป็นใคร ส่วน sid ใช้ตรวจว่า Login ครั้งนี้ถูก Logout หรือเพิกถอนไปหรือยัง
- Session เก็บ userId, hash ของ refresh token, วันหมดอายุ และข้อมูลเพิกถอนฝั่ง Backend ไม่เก็บ token จริง
- จำกัด Login ล้มเหลว 5 ครั้ง/15 นาทีต่อ email และ 30 ครั้ง/15 นาที/IP
- Errors: 401 INVALID_EMAIL_OR_PASSWORD, 403 ACCOUNT_NOT_ACTIVE, 429 RATE_LIMITED

# Get Current User
GET /api/auth/me
- Visitor Profile M2 ใช้ข้อมูลบัญชีจาก endpoint นี้แบบอ่านอย่างเดียว; contract ยังไม่มี approved Visitor profile mutation
Authentication: ต้อง Login ทุก role ที่ ACTIVE
- Success 200: data: User ตาม Login
- Errors: error กลาง Authentication

# Refresh token
POST /api/auth/refresh
Authentication: ใช้ refresh cookie และตรวจ Origin; ไม่ต้องมี access token
Body: {}
- ตรวจ refresh token และ session แล้วออก access token ใหม่พร้อมหมุน refresh cookie ใหม่
- Success 200: รูปแบบเหมือน Login รวม user
- อายุ session รวมไม่เกิน 7 วันนับจาก Login ไม่ต่อไปไม่สิ้นสุดเมื่อ refresh
- ถ้าใช้ refresh token เก่าที่ถูกหมุนไปแล้ว ให้ยกเลิก session ชุดนั้นและล้าง cookie; frontend ต้องส่ง refresh ทีละ request ไม่ส่งพร้อมกัน
- Errors: 401 SESSION_EXPIRED, 403 ACCOUNT_NOT_ACTIVE, 403 INVALID_ORIGIN
- Response ของ Login/Refresh/Me และข้อมูลส่วนตัวใช้ Cache-Control: no-store

# Logout
POST /api/auth/logout
Authentication: ใช้ refresh cookie และตรวจ Origin; ไม่ต้องมี access token ที่ยังไม่หมดอายุ
Body: {}
- ยกเลิก session ปัจจุบันและล้าง cookie ด้วย Path/SameSite เดิม
- Frontend ล้าง access token ใน memory
- Success: 204 No Content; ไม่มี cookie หรือออกจากระบบไปแล้วก็ตอบ 204

# Forgot password
POST /api/auth/forgot-password
Authentication: Not required
{ "email": "amy@example.com" }
- ส่งลิงก์ตั้งรหัสผ่านใหม่ทางอีเมล token เป็นค่าสุ่ม อายุ 15 นาที ใช้ได้ครั้งเดียว เก็บ hash ใน password_reset_tokens
- ลิงก์หน้า frontend ใส่ token ใน URL fragment แล้ว frontend อ่านส่งผ่าน body ของ reset-password; ไม่ log token และล้างจาก address bar หลังอ่าน
- ออก token ใหม่ให้ยกเลิก token เก่าของบัญชีนั้น
- Success 200: { "data": { "message": "If the account is eligible, a password reset email will be sent." } }
- ไม่พบ email/บัญชีใช้ไม่ได้ก็ตอบข้อความเดียวกัน; ไม่เปิดใช้งานบัญชีที่ถูกระงับ
- จำกัดการออกลิงก์ต่อบัญชีที่ 1 ชุดต่อนาทีและ 5 ชุดต่อชั่วโมง โดยตอบข้อความเดิมเมื่อถึงเพดาน. Route จำกัด 30 คำขอต่อชั่วโมงต่อ IP. ข้อผิดพลาด 403 INVALID_ORIGIN, 422 VALIDATION_ERROR, 429 RATE_LIMITED.

# Reset password
POST /api/auth/reset-password
Authentication: ใช้ reset token ใน body
{ "token": "RESET_TOKEN", "newPassword": "NewStrongPassword123!" }
- password ใช้กติกาเดียวกับ Register
- สำเร็จแล้วทำ token เป็น used และยกเลิก session ทั้งหมดของบัญชี ต้อง Login ใหม่
- ไม่เปลี่ยน accountStatus และไม่ถือว่าได้ยืนยัน OTP สมัคร
- Success 200: { "data": { "message": "Password has been reset. Please log in again." } }
- Errors: 400 RESET_TOKEN_INVALID สำหรับ token ที่มีรูปแบบถูกต้องแต่ไม่พบ หมดอายุ ใช้แล้ว หรือถูกยกเลิก. 403 INVALID_ORIGIN, 422 VALIDATION_ERROR สำหรับ body ผิดรูปแบบ, 429 RATE_LIMITED (30 ครั้งต่อ 15 นาทีต่อ IP).

## Notifications
ใช้กับทุก role ที่ ACTIVE; Backend สร้างแจ้งเตือนจากเหตุการณ์ของระบบ ไม่มี POST /notifications ให้หน้าเว็บสร้างเอง
GET /api/me/notifications
- Query เพิ่ม: isRead=true|false optional
- Success 200: data: Notification[] พร้อม meta.page, pageSize, totalItems, totalPages และ unreadCount จากบัญชีทั้งหมด. private no-store.
- Notification มี id, type, title, message, relatedEventId, relatedVendorApplicationId, relatedTicketOrderId, relatedPaymentId, relatedRefundId, relatedPayoutId, isRead, readAt, createdAt
- related IDs และ readAt nullable; type ใช้ SYSTEM, ACCOUNT, EVENT, VENDOR_APPLICATION, PAYMENT, REFUND, TICKET, PAYOUT
PATCH /api/me/notifications/{notificationId}
{ "isRead": true }
- รองรับเฉพาะ true เพื่อทำเครื่องหมายอ่าน; readAt ใช้เวลา server ครั้งแรก
- Success 200: data: Notification; เรียกซ้ำไม่สร้างเวลาอ่านใหม่
- Errors: 404 NOTIFICATION_NOT_FOUND สำหรับ ID ที่ไม่อยู่ในบัญชีนี้ และ 422 VALIDATION_ERROR สำหรับ ID/body ผิดรูปแบบ. private no-store.

## Events
# Get events
GET /api/events
Authentication: Public; ถ้าส่ง token ต้องเป็น token ที่ใช้ได้
Query optional:
- q: ค้น title, shortDescription, description, venueName, district, province หรือชื่อหมวดหมู่อีเวนต์ ไม่เกิน 100 ตัวอักษร
- categoryId: หมวดอีเวนต์
- province: ชื่อจังหวัด
- status: VENDOR_OPEN, PUBLISHED, ONGOING, COMPLETED หรือ CANCELLED ค่าเดียว
- startFrom, startTo: ISO 8601 กรอง startAt แบบรวมขอบเขต; startFrom ต้องไม่เกิน startTo
- endFrom: ISO 8601 กรอง endAt แบบรวมขอบเขต ใช้แสดงงาน PUBLISHED ที่ยังไม่จบบน Home
- bookableForMe=true|false: default false; true ใช้ได้กับ ACTIVE VENDOR ที่มีโปรไฟล์. กรอง C03 ก่อนนับและแบ่งหน้า: VENDOR_OPEN หรือ PUBLISHED, ก่อนเริ่มงาน, bookingStartAt ≤ now < bookingEndAt (null คือไม่มีขอบนั้น), exact ID ของหมวด ACTIVE ที่อยู่ใน allowlist และมีบูธราคามากกว่าศูนย์ที่จองได้. Allowlist ว่างไม่ให้สิทธิ์
- Visibility (C02) ใช้ก่อนนับและแบ่งหน้า รวม list, detail, ticket types และ booths
  - PUBLISHED, ONGOING และ COMPLETED เป็น public
  - CANCELLED เป็น public เมื่อ published_at มีค่า
  - VENDOR_OPEN เพิ่มเฉพาะเมื่อส่ง bearer ของ ACTIVE VENDOR ที่ผ่านการยืนยัน
  - DRAFT และ CANCELLED ที่ไม่มี published_at อ่านได้จาก Organizer management ของเจ้าของงานเท่านั้น; เจ้าของใช้ management เพื่ออ่าน VENDOR_OPEN ได้ด้วย
- เมื่อส่ง bearer ที่ตรวจไม่ผ่านให้คืน error การยืนยันตัวตนหรือสิทธิ์; การมองเห็นไม่รับประกันสิทธิ์ซื้อหรือจอง
- รายการและรายละเอียดที่ใช้สิทธิ์ตาม role ตอบ Cache-Control: no-store
- Default เรียง startAt ใกล้ก่อน แล้ว id น้อยก่อน
- Success 200: data: EventSummary[] พร้อม meta
- ค้นแล้วไม่มีงาน → 200 พร้อม data: [] ไม่ใช่ 404
- Errors: 422 VALIDATION_ERROR; bookableForMe=true แต่ไม่ Login → 401, role ไม่ใช่ Vendor → 403
EventSummary:
{
  "id": "10",
  "title": "Bangkok Coffee Market 2027",
  "slug": "bangkok-coffee-market-2027",
  "shortDescription": "งานรวมร้านกาแฟ",
  "coverImageUrl": "https://example.com/images/event-cover.jpg",
  "venueName": "Bangkok Hall",
  "province": "กรุงเทพมหานคร",
  "startAt": "2027-03-12T03:00:00Z",
  "endAt": "2027-03-12T13:00:00Z",
  "status": "PUBLISHED",
  "categories": [{ "id": "1", "name": "Food & Drink", "icon": null }],
  "availableBoothCount": 12
}
- shortDescription, coverImageUrl, venueName, province และ category.icon nullable
- availableBoothCount เป็นจำนวน AVAILABLE ที่คำนวณหลังตรวจ hold หมดอายุแล้ว ไม่ใช่การรับประกันว่าจองสำเร็จ

# Get event detail
GET /api/events/{eventId}
Authentication: Public; ถ้าส่ง token ต้องเป็น token ที่ใช้ได้
- Success 200: data: EventDetail
- EventDetail มีทุก field ของ EventSummary และเพิ่ม field ด้านล่าง
Field	ชนิด / ความหมาย
description	string หรือ null
floorPlanImageUrl	string URL หรือ null; รูปแผนผังที่ดูอย่างเดียว
images	array { id, imageUrl, altText, sortOrder }; altText nullable เรียง sortOrder แล้ว id
addressLine, district, postalCode	string หรือ null
latitude, longitude	number หรือ null
maxAttendees	integer หรือ null; null = ไม่กำหนดเพดานรวมของงาน
boothBookingStartAt, boothBookingEndAt	datetime หรือ null
ticketSaleStartAt, ticketSaleEndAt	datetime หรือ null
allowedVendorCategories	array { id, name, parentId }; parentId nullable
organizer	{ id, organizationName, organizationDescription, logoUrl, websiteUrl, contactName, contactEmail, contactPhone }; ยกเว้น id/name ที่เหลือ nullable
publishedAt	datetime หรือ null
createdAt, updatedAt	datetime
- coverImageUrl = รูปปกงาน; floorPlanImageUrl = รูปแผนผัง; images = รูปบรรยากาศ/รูปเพิ่มเติมจาก event_images คนละหน้าที่กัน
- Errors: 401 เมื่อส่ง token ที่ใช้ไม่ได้; 403 เมื่อบัญชีไม่ ACTIVE; 422 VALIDATION_ERROR เมื่อ eventId ไม่ถูกต้อง; 404 EVENT_NOT_FOUND เมื่อไม่พบหรือ role ไม่มีสิทธิ์เห็นตาม C02

# Get event detail by slug
GET /api/events/by-slug/{slug}
Authentication: Public; ถ้าส่ง token ต้องเป็น token ที่ใช้ได้
- ใช้ slug สำหรับดึงรายละเอียดอีเวนต์โดยตรงจากหน้า /events/:slug
- ใช้เงื่อนไขการมองเห็นอีเวนต์เหมือน GET /api/events/{eventId}
- Success 200: data: EventDetail พร้อม field shops

shops:
[
  {
    "id": "1",
    "shopName": "Coffee Shop",
    "shopDescription": "ร้านกาแฟ",
    "logoUrl": null,
    "boothCode": "A-01",
    "products": [
      {
        "id": "1",
        "name": "Cold Brew",
        "imageUrl": null,
        "price": 120
      }
    ]
  }
]

- shops แสดงเฉพาะร้านค้าที่มี Vendor Application สถานะ CONFIRMED และบูธอยู่ภายในอีเวนต์นั้น
- products แสดงเฉพาะสินค้าของร้านค้าที่ is_active = true
- shopDescription, logoUrl, imageUrl และ price nullable
- price เป็น number (THB); null = สอบถามราคาที่ร้าน
- shops แสดงแยกตาม CONFIRMED application/booth ของร้าน ACTIVE ในงาน public. VENDOR_OPEN และงานที่ไม่มีร้านตามเงื่อนไขคืน shops: []
- ร้านค้าไม่มีสินค้าที่เปิดแสดง → products: []
- ไม่ส่งข้อมูลบัญชีผู้ใช้ ข้อมูลการชำระเงิน หรือข้อมูลภายในของร้านค้า
- Errors: 401 เมื่อส่ง token ที่ใช้ไม่ได้; 403 เมื่อบัญชีไม่ ACTIVE; 422 VALIDATION_ERROR เมื่อ slug ไม่ถูกต้อง; 404 EVENT_NOT_FOUND เมื่อไม่พบหรือ role ไม่มีสิทธิ์เห็นตาม C02

# Organizer view
GET /api/organizer/events
- Authentication: ORGANIZER
- Query optional: page, limit, status (ค่าเดียวหรือคั่นด้วย comma), q (ชื่อ/สถานที่ ≤100), upcoming=true. ปกติเรียง createdAt และ id จากใหม่ไปเก่า; upcoming เรียงตาม startAt/id จากน้อยไปมากและกรองงานที่จะเริ่มในอนาคต ยกเว้น CANCELLED/COMPLETED
- Success 200: { data, pagination: { page, limit, hasNextPage } } เฉพาะงานตนเอง รวม DRAFT
GET /api/organizer/events/{eventId}
- Authentication: ORGANIZER เจ้าของงาน
- Success 200: data: OrganizerEvent รวมงาน DRAFT, organizerProfileId, images, categories, floor plan, ช่องเวลาจอง/ขาย และ publishedAt
- Errors: 404 EVENT_NOT_FOUND

# Organizer profile
GET /api/me/organizer-profile
- ACTIVE ORGANIZER, scope จาก authenticated user. ส่งชื่อองค์กร คำอธิบาย โลโก้ เว็บไซต์ และข้อมูลติดต่อของโปรไฟล์
- 404 ORGANIZER_PROFILE_NOT_FOUND เมื่อยังไม่มีโปรไฟล์. ข้อมูลบัญชีรับเงินเป็น scope ของ M6

# Dedicated Organizer publication (C04/C18)
POST /api/organizer/events/{eventId}/publish
- ACTIVE ORGANIZER เจ้าของ event; Idempotency-Key (UUID), JSON body {} เท่านั้น
- DRAFT หรือ VENDOR_OPEN → PUBLISHED เมื่อข้อมูลบังคับ เวลา และโครงสร้าง inventory ถูกต้อง. การเผยแพร่ไม่เปลี่ยนเวลาเปิดรับ Vendor
- 200 { data: OrganizerEvent }. การส่ง key เดิม replay ผลเดิม. คำขอใหม่สำหรับ PUBLISHED ตอบ 200 พร้อม publishedAt เดิม
- 400 VALIDATION_ERROR สำหรับ event ID ผิดรูปแบบ, 404 EVENT_NOT_FOUND เมื่อไม่พบหรือไม่ใช่เจ้าของ, 409 INVALID_STATE สำหรับสถานะอื่น, 409 REQUEST_IN_PROGRESS เมื่อ key เดิมยังประมวลผล, 422 EVENT_NOT_READY สำหรับข้อมูล/เวลาไม่พร้อม. Body/key ไม่ถูกต้องตอบ 422, media type ไม่ถูกต้องตอบ 415
- การเตรียม Event/Inventory เป็นหน้าที่ back-office. Public Organizer API รองรับ read และ dedicated publication ตามมติ C18

# Get categories
GET /api/event-categories
- Authentication: Public
- Success 200: data เป็นรายการ { id, name, icon } จาก event_categories พร้อม meta { total }; id เป็น string, icon nullable; เรียง name แล้ว id; ID แยกจาก vendor_categories
GET /api/vendor-categories
- Authentication: Public
- แสดงเฉพาะ active เพื่อใช้สมัคร Vendor; เรียง name แล้ว id
- Success 200: data เป็นรายการ { id, parentId, name } พร้อม meta; parentId nullable

## Booths
# Organizer view
GET /api/organizer/events/{eventId}/booths
Authentication: ต้องเข้าสู่ระบบด้วยบัญชี ORGANIZER เจ้าของอีเวนต์
- ใช้ดูรายการบูธและสถานะการจองของงานตนเอง รวมถึงงานที่ยังเป็น DRAFT
- Query optional: status, zoneId, boothTypeId; status ใช้ enum ของบูธด้านล่าง
- Success 200: { data: OrganizerBooth[], zones, boothTypes, meta }; zone/type filter ต้องมาจากงานเดียวกัน
- Errors: 404 EVENT_NOT_FOUND; 422 VALIDATION_ERROR เมื่อ filter ผิด

# Get booths information
GET /api/events/{eventId}/booths
Authentication: Public; VENDOR_OPEN ใช้ bearer ของ ACTIVE VENDOR ตาม C02
- Event ที่ไม่พบหรือมองไม่เห็นตอบ 404 EVENT_NOT_FOUND
- ใช้แสดงรายการบูธของอีเวนต์ เพื่อให้ Vendor ดูราคาและสถานะก่อนเลือกบูธจากรายการ
- Query optional: status, zoneId, boothTypeId, page, pageSize. ACTIVE Vendor ใช้ bookableForMe=true เพื่อกรองเฉพาะบูธที่ผ่าน C03 ก่อนแบ่งหน้า; เมื่อใช้ bearer ของ Vendor ส่ง zones, vendorBooking.blockedBy และ canBook ของแต่ละบูธด้วย
- เรียง boothCode แล้ว id; pagination ใช้ meta
- Success 200: data: Booth[] พร้อม meta
- Errors: 404 EVENT_NOT_FOUND; filter ของอีกงานหรือไม่ถูกต้อง → 422 VALIDATION_ERROR
Booth:
{
  "id": "201",
  "eventId": "10",
  "boothCode": "A01",
  "boothName": null,
  "status": "AVAILABLE",
  "zone": { "id": "1", "name": "Zone A", "description": null, "sortOrder": 0 },
  "boothType": {
    "id": "2",
    "name": "Standard 2x2 m",
    "description": null,
    "widthM": 2,
    "depthM": 2,
    "price": 5000
  },
  "vendor": null
}
- zone nullable; boothName, boothType.description, widthM, depthM nullable
- vendor แสดงเฉพาะเมื่ออนุมัติ CONFIRMED แล้ว เป็น { id, shopName, logoUrl }; logoUrl nullable
- ไม่เอาชื่อร้านไปเขียนทับ boothName เจ้าของบูธดูจาก application ที่ CONFIRMED
- Public ไม่คืน heldByApplicationId, ข้อมูลผู้กำลังจอง หรือข้อมูลส่วนตัวของร้านที่ยังไม่ผ่านอนุมัติ
- OrganizerBooth เพิ่ม storedStatus, currentApplicationId และ holdExpiresAt. currentApplicationId เป็นใบสมัครที่ผูกกับบูธและงานเดียวกัน. สถานะที่ฉายจากเวลาถือสิทธิ์หมดไม่ได้บันทึกลง DB จาก GET

# Get floor plan
GET /api/events/{eventId}
หน้าเว็บใช้ data.floorPlanImageUrl จากรายละเอียดอีเวนต์เพื่อแสดงรูปแผนผัง และเลือกบูธจากรายการ ไม่คลิกเลือกจากรูป
#Booth creation and status updates
- ทีม EventHub เป็นผู้สร้าง booth_zones, booth_types และ booths ผ่านกระบวนการหลังบ้านนอกเว็บหลัก
- สร้างโซนและประเภทบูธก่อน แล้วสร้างบูธที่อ้างอิงประเภทบูธและโซนของอีเวนต์เดียวกัน; zone อาจว่างได้ตาม Schema
- หน้าเว็บ Organizer ไม่มี POST สำหรับสร้างโซน ประเภทบูธ หรือบูธ
- ไม่มี PATCH booths ให้หน้าเว็บแก้ heldByApplicationId, เจ้าของบูธ หรือ status เอง
Backend เปลี่ยนสถานะบูธตามการจอง:
เหตุการณ์	สถานะบูธ
Vendor เริ่มจองบูธว่าง	AVAILABLE → PAYMENT_HOLD
หมดเวลาหรือยกเลิกก่อนจ่าย	PAYMENT_HOLD → AVAILABLE
ระบบยืนยันการชำระเงิน	PAYMENT_HOLD → RESERVED_PENDING_REVIEW
Organizer อนุมัติใบสมัคร	RESERVED_PENDING_REVIEW → RESERVED
Organizer ปฏิเสธใบสมัคร	RESERVED_PENDING_REVIEW → REFUND_HOLD
ระบบยืนยันว่าคืนเงินสำเร็จ	REFUND_HOLD → AVAILABLE
- UNAVAILABLE คือบูธที่ทีมปิดไว้ ไม่ให้จอง
- ตอนถือบูธ Backend บันทึก heldByApplicationId และ holdExpiresAt; พอจ่ายสำเร็จ/ยกเลิก/หมดอายุให้ล้างสองค่านี้
- การปล่อยบูธต้องตรวจว่าเป็น hold/application เดิม ห้ามปล่อยบูธที่เป็นของรายการจองใหม่
- เมื่อ Organizer กดอนุมัติหรือปฏิเสธ หน้าเว็บเรียก API ในหมวด Vendor Applications แล้ว Backend อัปเดตใบสมัครและสถานะบูธพร้อมกัน

## Vendor Applications
# Vendor Apply
1. ตรวจสอบว่าบูธไหนว่างบ้าง
GET /api/events/{eventId}/booths
2. เลือกบูธที่ต้องการ และส่งคำขอการจองบูธ
POST /api/vendor-applications
Authentication: VENDOR ที่ ACTIVE; ส่ง Idempotency-Key
Request:
{
  "eventId": "10",
  "boothId": "201",
  "applicationMessage": "ร้านขายกาแฟและเครื่องดื่ม"
}
- applicationMessage optional/nullable สูงสุด 5,000 ตัวอักษร
- Backend หา vendorProfileId จากบัญชีที่ Login
- Event ต้องเป็น VENDOR_OPEN หรือ PUBLISHED และอยู่ในช่วงเปิดจอง; ถ้าขอบเวลาฝั่งใดเป็น null ให้ใช้ไม่มีข้อจำกัดฝั่งนั้น แต่ต้องก่อน startAt ของงาน
- บูธต้องเป็นของ eventId นี้, AVAILABLE จริง และราคา > 0
- Category ของ Vendor ต้องตรงอย่างน้อย 1 ID ที่งานเปิดรับ; ถ้างานไม่กำหนด category ที่รับเลยให้จองไม่ได้
- Backend สร้าง application PENDING_PAYMENT พร้อม immutable amount/deadline และจับคู่ hold ของบูธใน transaction เดียว. Vendor จองบูธอื่นได้ และจองบูธเดิมใหม่ได้หลัง release ที่ปลอดภัยตาม C11/D03
- D01 ใช้เวลา server หลังได้ locks และตั้ง deadline เป็นค่าต่ำสุดของเวลาสร้าง +15 นาที เวลาปิดจอง Vendor และเวลาเริ่มอีเวนต์. คำขอ replay คืนผลเดิม ให้ Client อ่านรายละเอียดล่าสุดผ่าน GET
- Success 201: data: Application; Location /api/vendor-applications/{id}
- Errors: 404 EVENT_NOT_FOUND, 404 BOOTH_NOT_FOUND, 403 VENDOR_CATEGORY_NOT_ALLOWED, 409 BOOKING_NOT_OPEN, 409 BOOTH_UNAVAILABLE
3. ทำการจ่ายเงินไปก่อน
เมื่อผ่าน M5 ให้ POST /api/payments พร้อม vendorApplicationId ตามหมวด Payments. ระหว่าง M4 endpoint ตอบ 503
- Backend เป็นคนสร้าง/อัปเดตข้อมูลชำระเงิน และสร้าง notifications เมื่อมีผลที่ยืนยันแล้ว
- ไม่ให้หน้าเว็บเรียก POST notifications หรือ POST payout_items
- payout_items สร้างตอนทำ settlement ไม่ใช่ทุกครั้งที่ขอ QR
Application:
{
  "id": "301",
  "eventId": "10",
  "vendorProfileId": "50",
  "boothId": "201",
  "boothCode": "A01",
  "shopName": "Amy Coffee",
  "amount": 5000,
  "status": "PENDING_PAYMENT",
  "applicationMessage": "ร้านขายกาแฟและเครื่องดื่ม",
  "rejectionReason": null,
  "paymentDueAt": "2027-03-01T03:15:00Z",
  "reservationExpiresAt": "2027-03-01T03:15:00Z",
  "storedStatus": "PENDING_PAYMENT",
  "canCancel": true,
  "paymentId": null,
  "paymentStatus": null,
  "refundId": null,
  "refundStatus": null,
  "createdAt": "2027-03-01T03:00:00Z",
  "paidAt": null,
  "reviewedAt": null,
  "approvedAt": null,
  "rejectedAt": null,
  "cancelledAt": null,
  "updatedAt": "2027-03-01T03:00:00Z"
}
- amount เป็น number (THB) จาก Decimal snapshot ที่จัดเก็บตอนจอง. Historical snapshot ที่ไม่ทราบคืน null และไม่มีการแทนด้วยราคาบูธปัจจุบัน. Request ไม่รับราคา ยอดชำระ หรือ deadline จากหน้าเว็บ
- applicationMessage, rejectionReason, paymentDueAt, paymentId, refundId และเวลาอื่นนอกจาก createdAt/updatedAt nullable
- paymentDueAt มีค่าเมื่อ hold ยังมีผลและตรงกับ application ตาม D03. reservationExpiresAt เก็บเวลาเดิมสำหรับการจองใหม่ทุกใบและยังคืนหลังยกเลิก/หมดเวลา. Legacy ที่ขาด snapshot deadline ใช้ hold ที่ตรวจยืนยันได้เท่านั้น. status แสดงผลตาม effective expiry ขณะที่ storedStatus เป็นค่าจริงใน DB. GET ไม่ทำ write
- paymentId ใช้รายการ PAID ถ้ามี มิฉะนั้นใช้รายการ PENDING หรือรายการล่าสุด; refundId ใช้รายการคืนเงินของ payment นั้น ถ้ามี
- Application เพิ่ม event summary, boothName, canCancel, paymentStatus และ refundStatus ของ attempt ที่เลือก. ระบบคืน attempt ที่ผูกกับผู้จ่ายเจ้าของใบสมัครเท่านั้น และปิดการยกเลิกเมื่อมีหลักฐานขัดแย้ง. OrganizerApplication เพิ่ม organizerNote แบบ nullable เฉพาะ Organizer เจ้าของงาน
- สถานะ: PENDING_PAYMENT, PAYMENT_EXPIRED, PAID_PENDING_REVIEW, CONFIRMED, REJECTED, CANCELLED

# Get my applications
GET /api/me/vendor-applications
- Authentication: VENDOR
- Query optional: page, pageSize, eventId, status. กรองก่อนนับและแบ่งหน้า เรียง createdAt/id จากใหม่ไปเก่า
- Success 200: data: Application[] พร้อม meta เฉพาะร้านของตัวเอง. Private response ใช้ no-store
- GET /api/vendor/applications เป็น compatibility route เจ้าของใบสมัคร พร้อม Deprecation และ Link ไป canonical list. คง raw array และ nested fields เดิม. booth.price เป็น string เมื่อทราบ snapshot และเป็น null เมื่อไม่ทราบ. Runtime React ใช้ canonical routes
GET /api/vendor-applications/{applicationId}
- Authentication: VENDOR เจ้าของใบสมัคร หรือ ORGANIZER เจ้าของอีเวนต์
- Success 200: data: Application สำหรับ Vendor หรือ data: OrganizerApplication สำหรับ Organizer
- Errors: 404 APPLICATION_NOT_FOUND

# Cancel application ก่อนจ่าย
POST /api/vendor-applications/{applicationId}/cancel
Authentication: VENDOR เจ้าของใบสมัคร; ส่ง Idempotency-Key
Body: {}
- ยกเลิกได้เฉพาะ PENDING_PAYMENT ที่ยังไม่หมดอายุและยังไม่ได้จ่าย
- Backend เปลี่ยน application และ pending Payment attempts ที่ปลอดภัยเป็น CANCELLED พร้อมคืนเฉพาะบูธ PAYMENT_HOLD ที่มี event, booth, current application และ deadline ตรงกัน. การทำซ้ำรักษา hold ใหม่
- การจ่ายกับยกเลิกที่เกิดพร้อมกันต้องตัดสินใน Backend ถ้าเงินเข้าไปแล้วห้ามคืนบูธด้วยการยกเลิกก่อนจ่าย
- Success 200: data: Application; ถ้ายกเลิกไปแล้วตอบข้อมูลเดิมได้
- Errors: 404 APPLICATION_NOT_FOUND, 409 INVALID_STATE, 409 RESERVATION_EXPIRED

# Organizer application list (M3 read, M6 review)
GET /api/organizer/events/{eventId}/vendor-applications
- Authentication: ORGANIZER เจ้าของงาน
- Query optional: status; ไม่ส่ง = ทุกสถานะ; หน้าอนุมัติใช้ status=PAID_PENDING_REVIEW
- Success 200: data: OrganizerApplication[] พร้อม meta
- Errors: 404 EVENT_NOT_FOUND

# Organizer reject
1. Organizer กด reject
POST /api/vendor-applications/{applicationId}/reject
Authentication: ORGANIZER เจ้าของงาน; ส่ง Idempotency-Key
{
  "rejectionReason": "ประเภทสินค้าที่นำมาไม่ตรงกับรายละเอียดที่งานรับ"
}
- rejectionReason ต้องมีข้อความ 1–1,000 ตัวอักษร
- ทำได้เมื่อ application เป็น PAID_PENDING_REVIEW มีหลักฐาน THB capture ที่ให้สิทธิ์จริง, payment/payer/ใบสมัครตรงกัน และบูธ RESERVED_PENDING_REVIEW ยังผูก exact application
- Backend เปลี่ยน application เป็น REJECTED บันทึก rejectionReason/reviewedAt/rejectedAt และเปลี่ยนบูธเป็น REFUND_HOLD ใน transaction เดียวกัน
2. แจ้งเตือนการ reject ที่ notifications
   - Backend สร้างแจ้งเตือนให้ Vendor พร้อมเหตุผล ไม่ต้องให้หน้าเว็บ POST notifications
3. Refund เงิน
   - Backend สร้าง refund PENDING เต็มจำนวนและบันทึกงานส่งคืนเงินไป gateway ให้ลองทำต่อได้
   - Success 202: data: { application: OrganizerApplication, refund: Refund }
   - 202 หมายถึงรับเรื่องแล้ว ยังไม่ใช่คืนเงินสำเร็จ
   - Vendor อ่านความคืบหน้าผ่าน GET /api/payments/{paymentId} หรือ GET /api/refunds/{refundId}
   - เมื่อ gateway ยืนยัน COMPLETED จึงปล่อยบูธ AVAILABLE และสร้างแจ้งเตือนคืนเงินสำเร็จ
   - ถ้าคืนเงิน FAILED ให้ยังถือบูธ REFUND_HOLD และให้ทีม EventHub ตรวจ/ลองใหม่ ไม่ปล่อยบูธเพราะแค่กด reject
   - Errors: 404 APPLICATION_NOT_FOUND, 409 INVALID_STATE
   - key เดิมคืนผลเดิม; ถ้ากด reject ซ้ำด้วย key ใหม่หลัง reject แล้วตอบ 409 ไม่สร้าง refund ใหม่

# Organizer approve
1. Organizer กด approve
POST /api/vendor-applications/{applicationId}/approve
Authentication: ORGANIZER เจ้าของงาน; ส่ง Idempotency-Key
Body: {}
2. Backend อัปเดตใบสมัครและเจ้าของบูธ
   - ทำได้เมื่อ application เป็น PAID_PENDING_REVIEW มีหลักฐาน THB capture ที่ให้สิทธิ์จริง, payment/payer/ใบสมัครตรงกัน และบูธ RESERVED_PENDING_REVIEW ยังผูก exact application
   - เปลี่ยน application เป็น CONFIRMED บันทึก reviewedAt/approvedAt และบูธเป็น RESERVED ใน transaction เดียวกัน
   - เจ้าของบูธอ้างจาก application ที่ CONFIRMED ไม่ให้หน้าเว็บ PATCH booths เอง
3. Backend สร้างแจ้งเตือนว่า approve ให้ Vendor
   - Success 200: data: OrganizerApplication
   - Errors: 404 APPLICATION_NOT_FOUND, 409 INVALID_STATE
   - key เดิมคืนผลเดิม; เรียกซ้ำหลัง CONFIRMED ด้วย key ใหม่ตอบ 409 ไม่สร้างแจ้งเตือนซ้ำ
   - approve/reject ทำได้ก่อนงานเริ่ม และ event ยังเป็น VENDOR_OPEN/PUBLISHED เท่านั้น; งานปิด/ยกเลิกแล้วตอบ 409 EVENT_NOT_REVIEWABLE และทีม EventHub จัดการใบสมัครค้างผ่านกระบวนการหลังบ้าน

## Vendor / Products
# Vendor profile โหลดแสดง profile ของ Vendor
GET /api/vendors/{vendorProfileId}
Authentication: Public
- Public แสดงได้เมื่อบัญชี Vendor ACTIVE และมี application CONFIRMED ในอีเวนต์ที่ Public มองเห็นอย่างน้อยหนึ่งงาน
- Success 200: data: PublicVendor
- Errors: 404 VENDOR_NOT_FOUND
PublicVendor:
{
  "id": "50",
  "shopName": "Amy Coffee",
  "shopDescription": "ร้านกาแฟและเครื่องดื่ม",
  "logoUrl": null,
  "coverImageUrl": null,
  "contactEmail": "shop@example.com",
  "contactPhone": "0812345678",
  "province": "กรุงเทพมหานคร",
  "categories": [{ "id": "5", "name": "Coffee", "parentId": null }]
}
- shopDescription, logoUrl, coverImageUrl, contactEmail, contactPhone, province nullable
- contactEmail/contactPhone เป็นข้อมูลติดต่อร้านที่เจ้าของยอมให้แสดงสาธารณะ ไม่เอา email/phone บัญชีมาแทนเอง
- categories เป็น array; parentId nullable

# Get my vendor profile
GET /api/me/vendor-profile
- Authentication: VENDOR
- Success 200: data: VendorProfile
- VendorProfile มี field ของ PublicVendor และเพิ่ม businessRegistrationNo, taxId, addressLine แบบ string/null, createdAt และ updatedAt แบบ datetime

# Update my vendor profile
PATCH /api/me/vendor-profile
Authentication: VENDOR
ตัวอย่าง Request:
{
  "shopName": "Amy Coffee",
  "shopDescription": "กาแฟและเครื่องดื่ม",
  "contactPhone": "0812345678"
}
- แก้ได้เฉพาะ shopName, shopDescription, logoUrl, coverImageUrl, contactEmail, contactPhone, addressLine, province, businessRegistrationNo, taxId, categoryIds
- shopName 1–200 ตัวอักษร; businessRegistrationNo ≤100, taxId ≤30, province ≤100; description/addressLine ≤5,000
- field อื่นใช้กติกา General Rules; ล้างค่าได้ยกเว้น shopName และ categoryIds
- categoryIds เมื่อส่งจะเปลี่ยนชุดพร้อมกันใน transaction ใช้ 1–20 ID ที่ active และไม่ซ้ำ. เลือก top-level ใหม่ได้ตาม Register, หมวดย่อยที่ผูกไว้ก่อนแล้วเก็บต่อได้ขณะที่หมวดยัง active
- Backend ตรวจ category eligibility ใหม่ทุกครั้งที่สร้างใบสมัคร; การแก้ profile ไม่แก้ eventId/boothId/status ของใบสมัครเดิม และไม่ทำให้ใบสมัครเดิมได้รับอนุมัติอัตโนมัติ
- Success 200: data: VendorProfile
- Errors: 422 VALIDATION_ERROR

# Products แสดง product ของ Vendor นั้น ๆ
GET /api/vendors/{vendorProfileId}/products
- Authentication: Public
- Vendor ต้องมองเห็นแบบ Public ตามกติกา Vendor profile
- Query optional: page, pageSize; เรียง createdAt/id จากใหม่ไปเก่า
- Success 200: data: Product[] พร้อม meta แสดงเฉพาะ isActive=true
- Errors: 404 VENDOR_NOT_FOUND
GET /api/me/vendor-products
- Authentication: VENDOR
- Query optional: isActive=true|false; ไม่ส่ง = ทั้งที่แสดงและซ่อน
- Success 200: data: Product[] พร้อม meta เฉพาะร้านตัวเอง
Product:
{
  "id": "601",
  "vendorProfileId": "50",
  "name": "Iced Latte",
  "description": "กาแฟนมเย็น",
  "price": 80,
  "imageUrl": "https://example.com/images/latte.jpg",
  "isActive": true,
  "createdAt": "2027-03-01T03:00:00Z",
  "updatedAt": "2027-03-01T03:00:00Z"
}
- description, price, imageUrl nullable; price เป็นราคาแสดงประกอบ ไม่ได้ใช้เรียกเก็บเงินในระบบนี้

# Vendor add product
POST /api/me/vendor-products
Authentication: VENDOR
{
  "name": "Iced Latte",
  "description": "กาแฟนมเย็น",
  "price": 80,
  "imageUrl": "https://example.com/images/latte.jpg",
  "isActive": true
}
- name required 1–200 ตัวอักษร; description/price/imageUrl optional nullable; isActive optional default true
- price ถ้าส่งต้อง ≥0 และไม่เกิน 2 ตำแหน่งทศนิยม
- Backend หา vendorProfileId จากบัญชี ไม่รับจาก body
- Success 201: data: Product; Location /api/me/vendor-products/{productId}
- Errors: 422 VALIDATION_ERROR
GET /api/me/vendor-products/{productId}
- Authentication: VENDOR เจ้าของสินค้า
- Success 200: data: Product
- Errors: 404 PRODUCT_NOT_FOUND

# Vendor update / hide product
PATCH /api/me/vendor-products/{productId}
Authentication: VENDOR เจ้าของสินค้า
ตัวอย่างซ่อน ไม่แสดงสินค้า:
{ "isActive": false }
- เปลี่ยนกลับเป็น true เพื่อแสดงอีกครั้งได้
- แก้ name, description, price, imageUrl ได้ด้วย ใช้กติกาเดียวกับตอนสร้าง
- Success 200: data: Product
- Errors: 404 PRODUCT_NOT_FOUND, 422 VALIDATION_ERROR

# Vendor delete product
DELETE /api/me/vendor-products/{productId}
- Authentication: VENDOR เจ้าของสินค้า
- ลบข้อมูลสินค้าของร้านนั้น สินค้าไม่ได้เป็นรายการซื้อขายและไม่มีผลต่อราคาบูธ
- Success 204; ถ้าไม่มีหรือไม่ใช่ของตนเองตอบ 404 PRODUCT_NOT_FOUND
Ticket Types
#Create/delete ticket type
- ทีม EventHub เตรียมให้ ไม่มี API สร้าง/ลบ/แก้ราคาประเภทตั๋วในเว็บหลัก
- ใน v1.0 maxPerOrder = 1 ทุกประเภท แต่ Backend ยังต้องตรวจหนึ่งบัญชีต่อหนึ่งอีเวนต์ข้ามทุกประเภทด้วย
- quantityTotal เป็นจำนวนเต็ม ≥0; price ≥0; ถ้ามี maxAttendees ต้องตรวจเพดานรวมของงานด้วย
- ประเภทตั๋ว/บูธที่มีการจองแล้วห้ามลบจนประวัติอ้างอิงเสีย และห้ามลดจำนวนต่ำกว่าสิทธิ์ที่ยืนยันและยังถืออยู่; ไม่ย้ายประเภทตั๋วที่มี order แล้วกลับ DRAFT

# Get ticket types สำหรับการเลือกประเภทตั๋วของ Visitor
GET /api/events/{eventId}/ticket-types
Authentication: Public; VENDOR_OPEN ใช้ bearer ของ ACTIVE VENDOR ตาม C02
- Event ต้องมองเห็นได้ตาม C02 และ canBook จะเป็น false นอกสถานะ PUBLISHED
- ไม่แสดงประเภท DRAFT
- เรียง price น้อยก่อน แล้ว id น้อยก่อน
- Success 200: data: TicketType[] พร้อม meta
- Errors: 404 EVENT_NOT_FOUND
TicketType:
{
  "id": "401",
  "eventId": "10",
  "name": "General Admission",
  "description": null,
  "price": 100,
  "quantityTotal": 100,
  "confirmedQuantity": 60,
  "pendingQuantity": 5,
  "availableQuantity": 35,
  "eventAvailableQuantity": 35,
  "maxPerOrder": 1,
  "saleStartAt": "2027-03-01T03:00:00Z",
  "saleEndAt": "2027-03-11T16:59:00Z",
  "status": "ON_SALE",
  "canBook": true
}
- description, saleStartAt, saleEndAt nullable; eventAvailableQuantity nullable ถ้า event ไม่กำหนด maxAttendees
- confirmedQuantity = ผลรวม quantity ของ items ที่ order เป็น CONFIRMED รวมตั๋วฟรีและเสียเงิน ตั๋ว USED ยังนับเพราะ order ยัง CONFIRMED
- pendingQuantity นับ PENDING_PAYMENT ที่ deadline ยังไม่ถึง. Legacy ที่มีหลักฐานจ่ายหรือออกบัตรขัดแย้งยังกันจำนวนตามรายการเดิมเพื่อ fail closed จนตรวจสอบได้
- availableQuantity = max(0, quantityTotal − confirmedQuantity − pendingQuantity) ของประเภทนี้
- eventAvailableQuantity คำนวณแบบเดียวกันข้ามทุกประเภท โดยใช้ maxAttendees แทน quantityTotal
- จำนวนที่จองได้จริงต้องไม่เกินทั้ง availableQuantity และ eventAvailableQuantity ถ้ามีเพดานรวม
- ตัวอย่างมีทั้งหมด 100 ใบ ยืนยันแล้ว 60 ใบ และกำลังรอจ่าย 5 ใบ จึงยังจองได้ 35 ใบ; เมื่อ 5 ใบจ่ายสำเร็จ ย้ายจาก pending ไป confirmed จำนวนว่างไม่ลดซ้ำ
- status ใช้ DRAFT, ON_SALE, SOLD_OUT, CLOSED; สถานะ SOLD_OUT ที่บันทึกไว้จะคงอยู่. ประเภท ON_SALE อาจแสดง SOLD_OUT ชั่วคราวเมื่อเต็ม และแสดง ON_SALE เมื่อมีที่ว่างอีกครั้ง โดยไม่เปลี่ยนสถานะที่บันทึกหรือ quantityTotal (C08)
- canBook ใน Public หมายถึงงาน/ประเภท/เวลา/จำนวนพร้อมให้จอง ไม่ใช่ผลตรวจสิทธิ์ส่วนบุคคล
- canBook=true เมื่อ event PUBLISHED, อยู่ในช่วงขาย, ก่อนเริ่มงาน, ticket type เปิดขาย และยังมีที่ว่าง
- ใช้เวลาเปิดที่ช้าที่สุดและเวลาปิดที่เร็วที่สุดระหว่าง Event กับ TicketType; ขอบที่ null หมายถึงไม่มีข้อจำกัดขอบนั้น แต่ไม่เกิน startAt ของงาน

# Organizer view ticket types
GET /api/organizer/events/{eventId}/ticket-types
- Authentication: ORGANIZER เจ้าของงาน
- Success 200: data: TicketType[] พร้อม meta รวม DRAFT; เพิ่ม storedStatus แยกจากสถานะตามจำนวนที่จองได้. ใช้สูตรและลำดับเดิมของ Public
- Errors: 404 EVENT_NOT_FOUND

## Ticket Orders
# Create order
1. Visitor กดเลือกประเภทตั๋ว และสร้าง order ticket
POST /api/ticket-orders
Authentication: VISITOR ที่ ACTIVE; ส่ง Idempotency-Key
{ "eventId": "10", "ticketTypeId": "401" }
- ไม่ส่ง quantity เพราะระบบกำหนดให้ 1 ใบ ไม่ส่งราคา userId หรือ status
- Backend ตรวจประเภทตั๋วว่าอยู่ในงานนี้, งาน PUBLISHED, ช่วงขายเปิด, ประเภทตั๋ว ON_SALE และมีจำนวนเหลือจริงทั้งในประเภทและทั้งงาน
- บัญชีที่มี CONFIRMED, REFUNDED, หลักฐานการชำระแล้ว หรือตั๋วที่เคยออกในงานนั้น รวม USED จองซ้ำไม่ได้. Pending ที่ยังมีผลกันการจองใหม่. รายการไม่ได้ชำระที่ยกเลิกหรือหมดอายุอนุญาตให้จองใหม่เมื่อผ่านเงื่อนไข (C10)
- ตรวจหนึ่งตั๋วต่อบัญชีต่ออีเวนต์และจำนวนเหลือใน transaction เดียวกัน แม้เปิดหลายแท็บก็จองเกินไม่ได้
- เมื่อ retry ให้ใช้ Idempotency-Key และ payload เดิม แล้วอ่าน Order Detail ล่าสุดหลังได้รับผล replay. เมื่อพ้นหน้าต่าง replay ให้ตรวจประวัติก่อนเริ่มจองใหม่
2. Backend สร้าง ticket_orders และ ticket_order_items พร้อมสรุปยอด
   - order มี 1 item, quantity=1, unitPrice จาก ticket type, subtotal=unitPrice และ totalAmount=subtotal
   - ไม่ให้หน้าเว็บ POST ticket_order_items หรือ PATCH จำนวนคงเหลือเอง
   - ตั๋วเสียเงิน: order PENDING_PAYMENT; paymentDueAt = เวลาสร้าง +15 นาที แต่ไม่เกินปิดขาย/เริ่มงาน
   - ตั๋วฟรี: order CONFIRMED ทันที, totalAmount=0, paymentDueAt=null, paidAt=null และออก Ticket ACTIVE ใน transaction เดียวกัน ไม่มี payment row
3. Visitor ชำระเงิน
   - ระหว่าง M2 ผู้ใช้ทำได้ถึงการสร้าง paid pending reservation. การเริ่มและยืนยันการชำระเงินค่าตั๋วปิดไว้จนกว่า M5 จะผ่าน
   - เมื่อ Backend ตรวจผล gateway ว่าจ่ายสำเร็จ จึงเปลี่ยน order เป็น CONFIRMED และออก Ticket ACTIVE เพียงใบเดียว
   - การคำนวณจำนวนว่างย้ายจากรายการรอจ่ายไปเป็นรายการยืนยัน ไม่หักซ้ำสองครั้ง
   - Backend สร้าง notifications เอง ส่วน payout_items สร้างเมื่อทำ settlement
4. ตั๋วที่ยืนยันแล้วถูกแสดงใน My tickets
GET /api/me/tickets
- Success ของ Create order: 201 data: TicketOrder; Location /api/ticket-orders/{orderId}
- Errors: 404 EVENT_NOT_FOUND, 404 TICKET_TYPE_NOT_FOUND, 409 TICKET_SALES_NOT_OPEN, 409 TICKET_SOLD_OUT, 409 TICKET_ALREADY_BOOKED, 409 PENDING_ORDER_EXISTS
- TICKET_ALREADY_BOOKED = เคยยืนยันตั๋วแล้ว; PENDING_ORDER_EXISTS = มีรายการรอจ่ายที่ยังไม่หมดอายุ ให้กลับไปดู My orders
TicketOrder:
{
  "id": "501",
  "orderNo": "TO-20270301-0001",
  "eventId": "10",
  "userId": "101",
  "status": "PENDING_PAYMENT",
  "subtotal": 100,
  "totalAmount": 100,
  "paymentDueAt": "2027-03-01T03:15:00Z",
  "items": [
    {
      "id": "502",
      "ticketTypeId": "401",
      "ticketTypeName": "General Admission",
      "quantity": 1,
      "unitPrice": 100,
      "subtotal": 100
    }
  ],
  "paymentId": null,
  "paymentStatus": null,
  "ticketId": null,
  "createdAt": "2027-03-01T03:00:00Z",
  "confirmedAt": null,
  "paidAt": null,
  "cancelledAt": null
}
- paymentDueAt, paymentId, paymentStatus, ticketId, confirmedAt, paidAt, cancelledAt nullable
- paymentId เลือกแบบเดียวกับ Application; paymentStatus แสดงสถานะของ attempt เดียวกัน (PENDING ที่เลยเวลาจะอ่านเป็น EXPIRED) แยกจาก order status และไม่คืน payment QR; orderNo เป็นเลขอ้างอิง unique ที่ server สร้าง ไม่ให้ frontend แยกข้อความไปใช้เป็นกติกา
- สถานะ: PENDING_PAYMENT, CONFIRMED, EXPIRED, CANCELLED, REFUNDED
- EXPIRED หมายถึงการถือสิทธิ์สิ้นสุดและรายการไม่กันความจุตั๋ว
- REFUNDED ใช้กรณีคืนเงินของ order ที่เคยยืนยันแล้วจากกระบวนการหลังบ้าน ไม่ใช่แค่กดขอคืนเงิน; ตั๋วต้องใช้เข้างานไม่ได้

# Get my orders
GET /api/me/ticket-orders
- Authentication: VISITOR
- Query optional: eventId, status
- Success 200: data: TicketOrder[] พร้อม meta เฉพาะบัญชีตัวเอง
GET /api/ticket-orders/recovery
- ACTIVE VISITOR, UUID Idempotency-Key, strict eventId/ticketTypeId query. no-store.
- Read-only reconciliation of the saved request and scoped Order/Ticket history. data.outcome is EXACT, HISTORY, NO_ORDER or UNRESOLVED. EXACT/HISTORY include orderId for authoritative detail read.
- REQUEST_IN_PROGRESS keeps Retry-After. Booking recovery never extends a reservation or creates a Payment.

GET /api/ticket-orders/{orderId}
- List และ Detail แสดง pending ที่ครบกำหนดหรือไม่มี paymentDueAt เป็น EXPIRED โดย GET ไม่ทำ write. Worker persist EXPIRED สำหรับรายการ unpaid ที่ไม่มี issued entitlement และ expire pending attempts ที่เกี่ยวข้อง. เมื่อมีหลักฐานขัดแย้งให้บันทึก exception และรักษา record กับ capacity ที่อาจยังมีสิทธิ์
- Authentication: VISITOR เจ้าของ order
- Success 200: data: TicketOrder
- Errors: 404 ORDER_NOT_FOUND

# Cancel order ก่อนจ่าย
POST /api/ticket-orders/{orderId}/cancel
Authentication: VISITOR เจ้าของ order; ส่ง Idempotency-Key
Body: {}
- ทำได้เฉพาะ PENDING_PAYMENT ที่ยังไม่หมดอายุและยังไม่ได้จ่าย
- เปลี่ยน CANCELLED, บันทึก cancelledAt และยกเลิกช่องทางจ่ายที่ค้าง; คืนจำนวนที่กันไว้
- ตั๋วฟรีที่ CONFIRMED แล้วไม่ถือเป็นก่อนจ่าย จึงยกเลิกผ่าน endpoint นี้ไม่ได้
- Success 200: data: TicketOrder; ยกเลิกไปแล้วตอบข้อมูลเดิมได้
- Errors: 404 ORDER_NOT_FOUND, 409 INVALID_STATE, 409 RESERVATION_EXPIRED
Tickets

# My tickets
GET /api/me/tickets
Authentication: VISITOR
- Query optional: eventId, status
- Success 200: data: TicketSummary[] พร้อม meta เฉพาะตั๋วของตัวเอง
- TicketSummary มี field ตาม Ticket ด้านล่าง ยกเว้น qrToken; ไม่ส่ง QR ในหน้ารวมรายการ
GET /api/tickets/{ticketId}
- Authentication: VISITOR เจ้าของตั๋ว
- Success 200: data: Ticket
- Errors: 404 TICKET_NOT_FOUND
- ใช้ Cache-Control: no-store; QR เป็นข้อมูลส่วนตัว ห้ามแสดงใน public API
Ticket:
{
  "id": "701",
  "ticketCode": "TK-20270301-0001",
  "eventId": "10",
  "eventTitle": "Bangkok Coffee Market 2027",
  "orderId": "501",
  "ticketTypeId": "401",
  "ticketTypeName": "General Admission",
  "attendeeName": "Sasikan Annnaua",
  "attendeeEmail": "amy@example.com",
  "status": "ACTIVE",
  "qrToken": "RANDOM_UNGUESSABLE_QR_TOKEN",
  "issuedAt": "2027-03-01T03:05:00Z",
  "checkedInAt": null
}
- attendeeName/attendeeEmail nullable ตาม Schema แต่ตอนออกตั๋วให้คัดลอกจากบัญชีเจ้าของ; checkedInAt nullable
- qrToken เป็นค่าสุ่มที่เดาไม่ได้ ใช้แสดง QR; คืน null เมื่อตั๋วไม่ ACTIVE หรืองานยกเลิก/จบแล้ว
- สถานะ: ACTIVE, USED, CANCELLED, EXPIRED, REFUNDED
- ออกตั๋วเมื่อ order CONFIRMED เท่านั้น; ใช้ order item เดิมออกตั๋วซ้ำไม่ได้
- ไม่มี API โอนตั๋ว เปลี่ยนผู้ถือ หรือแก้ QR token ให้ผู้ใช้

# Check-in
เปิด My ticket ให้ Organizer สแกนเข้างาน แล้ว checked_in_at จะถูกบันทึกเวลา
POST /api/organizer/events/{eventId}/check-ins
Authentication: ORGANIZER เจ้าของงาน
{ "qrToken": "RANDOM_UNGUESSABLE_QR_TOKEN" }
- Backend ตรวจ qrToken, eventId ของตั๋ว และสิทธิ์ Organizer
- Event ต้องเป็น PUBLISHED หรือ ONGOING และใช้เวลา server หลัง locks โดย startAt รวมขอบเขต และ endAt ไม่รวม. ตั๋วที่มีสิทธิ์แสดง QR ได้ก่อนเริ่มงาน.
- ตั๋ว ACTIVE, Order CONFIRMED, exact Event/Type/Owner, ไม่มี checked-in timestamp, admission suspension หรือ refund ของ capture ที่ให้สิทธิ์. Refund ของยอดชำระส่วนเกินแยกจากสิทธิ์ตั๋ว.
- เปลี่ยน ACTIVE → USED และบันทึก checkedInAt ด้วยเวลา server ใน transaction เดียวกัน
- ถ้าสแกนพร้อมกันหรือสแกนซ้ำ สำเร็จได้ครั้งเดียว อีกคำขอตอบ 409 TICKET_ALREADY_USED
- Success 200:
{
  "data": {
    "ticketId": "701",
    "ticketCode": "TK-20270301-0001",
    "eventId": "10",
    "attendeeName": "Sasikan Annnaua",
    "status": "USED",
    "checkedInAt": "2027-03-12T03:10:00Z"
  }
}
- Errors: 404 EVENT_NOT_FOUND, 404 TICKET_NOT_FOUND สำหรับ QR ไม่พบ/ไม่ใช่ของงานนี้, 409 TICKET_ALREADY_USED, 409 TICKET_NOT_ACTIVE, 409 CHECK_IN_NOT_OPEN
- Private no-store response. TICKET_ALREADY_USED ระบุ ticketId, ticketCode และ checkedInAt สำหรับตั๋วของงานนี้ใน details เพื่อยืนยันผลครั้งเดิม. Response ไม่มี QR.
- Organizer ใช้ scanner ในเครื่องหรือกรอกรหัส QR. QR ของงานอื่นตอบ 404 ก่อนเผยข้อมูลตั๋ว.

## Attendees and Organizer analytics (M7)
GET /api/organizer/events/{eventId}/attendees
- ACTIVE ORGANIZER ที่เป็นเจ้าของอีเวนต์. Query optional q (ชื่อ/เลขตั๋ว), status, admissionStatus, page, pageSize.
- data fields: ticketId, ticketCode, attendeeName, ticketTypeName, status, admissionStatus, issuedAt, checkedInAt. meta มี page, pageSize, totalItems, totalPages. admissionStatus ได้แก่ VALID, USED, SUSPENDED, REFUNDED, INVALIDATED. ไม่มี QR หรืออีเมล.

GET /api/organizer/events/{eventId}/analytics
- ACTIVE ORGANIZER เจ้าของงาน. data มี booths (inventory, states, confirmed, pendingReview, available, occupancyRate), attendance (issued, validUnused, checkedIn, valid, states, checkInRate), financial (M6 verified THB summary, paidPayouts และ blockers), timezone, bucket, timeseries.
- รายวัน Asia/Bangkok. Amounts มาจาก verified captures/refunds. Payout ที่ PAID แยกจาก allocation และ NO_TRANSFER. อัตราเป็น 0 ถ้าไม่มีตัวหาร. Both endpoints are private no-store.

## Payments
M5 owner amendment (6 December 2026). P01–P08 authorize only the internal, isolated, non-bank-payable sandbox. Both capture and confirmation under reservation locks must precede the deadline. Keep each verified capture, deduplicate events independently, and compensate each eligible late or excess capture through trusted refund confirmation. C13 general refund and settlement decisions remain M6.

# Create payment
POST /api/payments
- Authentication: ACTIVE VISITOR เจ้าของ ticketOrderId หรือ ACTIVE VENDOR เจ้าของ vendorApplicationId. ส่ง UUID Idempotency-Key และ JSON ที่มี parent ID เพียงค่าเดียว
- Backend ใช้ Ticket Order และ item snapshots หรือ Vendor amount_snapshot. จำนวนเงินในระบบเป็น exact THB และ JSON อ่าน amount เป็น number. PROMPTPAY_QR คงไว้เป็น method เดิมสำหรับ compatibility
- Success 201 สร้าง Payment พร้อม durable intent และ Location. 200 ใช้ attempt ที่ยังมีผล. 202 ใช้ attempt เดิมระหว่างรอยืนยัน provider และ qrPayload เป็น null. Key เดิมคืน attempt ID เดิมโดยอ่านผลล่าสุด
- 404 ORDER_NOT_FOUND / APPLICATION_NOT_FOUND, 409 RESERVATION_EXPIRED / INVALID_STATE / PAYMENT_NOT_REQUIRED / PAYMENT_REVIEW_REQUIRED, 422 validation, 503 PAYMENT_PROVIDER_UNAVAILABLE เมื่อปิด sandbox
- QR หมดอายุได้ก่อน parent deadline. การ retry/replacement คง deadline เดิม. เลือก attempt ใหม่ได้หลังผลเดิมแน่นอนและ reservation ยังมีสิทธิ์

# Payment status
GET /api/payments/{paymentId}
- Authentication: ผู้จ่ายที่เป็นเจ้าของ parent หรือ ORGANIZER เจ้าของอีเวนต์. Success 200 data: Payment. 404 PAYMENT_NOT_FOUND. Cache-Control: no-store
- Fields: id, paymentNo, vendorApplicationId, ticketOrderId, amount, currency, method, status, qrPayload, qrExpiresAt, paidAt, failedAt, createdAt, updatedAt, refunds
- provider=internal_sandbox และ mode=sandbox สำหรับ sandbox. ข้อมูลเก่า provider=null และ mode=historical
- fulfillment แสดง FULFILLED, PROCESSING, REVIEW, COMPENSATION หรือ null. PAID สื่อว่ามี verified receipt. Client อ่าน Order/Application ซ้ำก่อนแสดงว่าได้รับสิทธิ์
- canRetry มาจากผลของ attempt และ parent. QR คืนให้ payer ที่ยังมีสิทธิ์เท่านั้น; หลังปิด sandbox, หมดเวลา, มี capture ที่รอประมวลผล หรือ Organizer อ่านจะได้ null
- Order/Application reads คง paymentId/paymentStatus. ใช้ attempt ที่ให้สิทธิ์จริงก่อน และคืน compensationPaymentIds สำหรับ late หรือ excess captures ของ attempt อื่น
- Authenticated UI poll ประมาณ 3–5 วินาทีตามสถานะและหยุดเมื่อออกจากหน้าหรือแท็บซ่อน

# Trusted Sandbox webhook
POST /api/payments/webhook
- เปิดด้วย configuration ที่ตรวจสอบ PostgreSQL loopback และ cluster identity แล้ว. ปิดโดยปริยายรวมทั้ง production และคืน 503 PAYMENT_PROVIDER_UNAVAILABLE
- Content-Type application/json และ raw bytes สูงสุด 8192. ส่ง X-EventHub-Timestamp เป็น Unix seconds และ X-EventHub-Signature เป็น lowercase HMAC-SHA256 hex ของ timestamp + "." + raw bytes. Clock skew สูงสุด 300 วินาที
- Envelope มี provider, eventId, type, paymentReference และ occurredAt. CAPTURED เพิ่ม captureReference, amountSatang แบบ digit string และ currency. ผลคืนเงินเพิ่ม refundReference. รับเฉพาะข้อเท็จจริงที่ตรงกับ provider record ภายใน
- 202 หลังบันทึกว่า accepted รวมการส่ง event เดิมซ้ำ. 400 JSON เสีย, 401 signature/transport ไม่ถูกต้อง, 409 event contents ขัดกับหลักฐาน, 413 ขนาดเกิน, 415 content type/encoding, 422 envelope หรือ provider event ไม่รู้จัก
- P06 กำหนดให้ทั้ง capture และ locked confirmation มาก่อน deadline. รักษาหลักฐานแต่ละ capture โดยไม่ออกสิทธิ์ซ้ำ. P08 ชดเชยเฉพาะ capture ล่าช้า/terminal/ซ้ำที่เข้าเกณฑ์ และคงสิทธิ์เดิมของรายการที่สำเร็จ
- เวลาของ capture คงเดิมเมื่อ re-sign สำหรับ late delivery. Payment recovery ประมวลผล event เดิมได้หลังรีสตาร์ต

# Refund status
GET /api/refunds/{refundId}
- Authentication: เจ้าของ Payment/parent หรือ ORGANIZER เจ้าของอีเวนต์. Success 200 data: Refund. 404 REFUND_NOT_FOUND. Cache-Control: no-store
- Fields: id, paymentId, captureId (nullable), refundNo, mode, amount, currency, reason, status, requestedAt, processingAt, completedAt, failedAt
- สถานะ PENDING, PROCESSING, COMPLETED, FAILED, CANCELLED. Sandbox refund ผูก capture ที่เข้าเกณฑ์อย่างมาก 1 รายการและคืนเท่ากับยอด capture. COMPLETED ต้องมี accepted provider evidence
- M6 เพิ่ม effect NONE, RELEASE_BOOTH, REVOKE_TICKET และ effectAppliedAt. การคืนเงินค่าตั๋วที่ยืนยันแล้วและการยกเลิกอีเวนต์ใช้ protected back-office tooling.

M6 owner amendment (6 December 2026, Asia/Bangkok). F01–F08 require the verified entitlement-granting THB capture for Organizer review and entitlement refunds. Capture-specific compensation remains separate. Refund initiation durably suspends admission where applicable. EventHub back-office cancellation immediately closes booking, payment initiation, fulfillment, review, admission and ordinary settlement, with a recoverable cascade and C02 visibility. Settlement uses full verified capture allocations with exact amounts, zero platform fee, and trusted sandbox confirmation. Organizer finance access is read-only. C13 exceptional or contradictory evidence and later adjustment execution require reconciliation.

# Organizer view payments / refunds / payouts
Authentication ทุก endpoint ด้านล่าง: ORGANIZER เจ้าของอีเวนต์
GET /api/organizer/events/{eventId}/payments
- Query optional: status ตาม stored payment enum; effectiveStatus แสดงสถานะที่อ่านตามเวลา
- Success 200: data: Payment[] พร้อม meta และ summary; qrPayload=null. captures มี id, amount, currency, outcome, reason, occurredAt.
GET /api/organizer/events/{eventId}/refunds
- Query optional: status ตาม refund enum
- Success 200: data: Refund[] พร้อม meta และ summary
GET /api/organizer/events/{eventId}/payouts
- Query optional: status ตาม payout enum
- Success 200: data: Payout[] พร้อม meta และ summary
GET /api/organizer/events/{eventId}/payouts/{payoutId}
- Success 200: data: Payout พร้อม allocationCount, allocations และ allocationMeta
- List และ allocations รับ page (default 1, max 10000) และ pageSize (default 20, max 100). ใช้การเรียงที่คงที่และ Cache-Control: no-store.
- summary มี verifiedGrossReceipts, completedRefunds, outstandingRefundObligations, netVerifiedReceipts, settlementEligibleAmount, previouslySettledAmount, currentPayoutStatus, blockers และ unresolvedExceptions จากขอบเขตทั้งอีเวนต์.
Payout:
{
  "id": "1001",
  "payoutNo": "PO-20270320-0001",
  "eventId": "10",
  "organizerProfileId": "30",
  "grossAmount": 50000,
  "refundAmount": 5000,
  "platformFeeAmount": 0,
  "netAmount": 45000,
  "status": "PENDING",
  "scheduledAt": null,
  "processingAt": null,
  "paidAt": null,
  "createdAt": "2027-03-20T03:00:00Z",
  "updatedAt": "2027-03-20T03:00:00Z"
}
- scheduledAt, processingAt, paidAt nullable; สถานะ PENDING, READY, PROCESSING, PAID, FAILED
- netAmount = grossAmount − refundAmount − platformFeeAmount; MVP platformFeeAmount=0
- grossAmount และ refundAmount ของ batch ใช้ verified captures ชุดเดียวกัน. หนึ่ง active allocation ต่อ capture. Refund ที่เสร็จแล้วของ capture นั้นหักหนึ่งครั้ง. Capture ชดเชยให้ผลสุทธิศูนย์.
- ทีม EventHub เตรียม settlement หลังงาน COMPLETED และถึง endAt โดยที่ไม่มี reservation, review, refund หรือหลักฐานการเงินที่ยังค้าง. Organizer อ่านข้อมูลที่เป็นเจ้าของเท่านั้น.
- outcome NO_TRANSFER ใช้กับศูนย์สุทธิที่บันทึกแล้ว. INVALIDATED ใช้กับยอดเตรียมที่ยกเลิกก่อนส่ง. Sandbox payout PAID ต้องมีหลักฐานจาก signed provider event หรือ trusted provider recovery. รายการ PAID และ allocations เปลี่ยนย้อนหลังไม่ได้.
- OrganizerApplication เพิ่ม canReview, verifiedFulfillmentAmount และ entitlementState. Vendor เพิ่ม entitlementRefundId/Status คนละความหมายกับ compensation.
- Ticket และ Order เพิ่ม eventStatus, admissionSuspended และ refundStatus. Admission QR คืนเฉพาะ Ticket detail ที่ผ่าน admission predicate. Ticket Order เดิมคง C10 หลังคืนเงิน.
- Errors ของ endpoint กลุ่มนี้: 404 EVENT_NOT_FOUND, 404 PAYOUT_NOT_FOUND สำหรับ payout detail

## Favorites
- C01: เฉพาะ ACTIVE VISITOR; Guest เห็นปุ่มเพื่อเข้าสู่ระบบ. Vendor/Organizer ไม่เห็นปุ่มและเข้า personal Favorites UI/API ไม่ได้. ใช้ public subset ตาม C02 และลบความสัมพันธ์ของตนได้แม้ event ซ่อนแล้ว
# Get my favorite events
GET /api/me/favorites
- Authentication: VISITOR ที่ ACTIVE
- แสดงเฉพาะอีเวนต์ที่ผู้ใช้บันทึกไว้และยังมองเห็นแบบ Public
- Backend ใช้ userId จาก token
- เรียงตามวันที่บันทึกล่าสุดก่อน แล้ว eventId จากมากไปน้อย
- Query: page, pageSize
- Default: page = 1, pageSize = 20
- pageSize สูงสุด 100
- Success 200: data เป็นรายการอีเวนต์รูปแบบเดียวกับ
  GET /api/events พร้อม meta
- หากยังไม่มีรายการ ให้คืน data เป็น []
- Errors: 401, 403, 422

# Save event
PUT /api/me/favorites/{eventId}
Authentication: VISITOR ที่ ACTIVE
Body: {}
- Event ต้องมองเห็นแบบ Public
- Backend ใช้ userId จาก token และ eventId จาก path เป็นคู่คีย์
- Success 200 ทั้งบันทึกครั้งแรกและกดซ้ำ:
  { "data": { "eventId": "1", "isFavorite": true } }
- ไม่สร้างรายการซ้ำ
- หากเคยบันทึกไว้แล้ว ไม่เปลี่ยน created_at เดิม
- Errors: 401, 403, 422, 404 EVENT_NOT_FOUND

# Remove favorite event
DELETE /api/me/favorites/{eventId}
- Authentication: VISITOR ที่ ACTIVE
- Success 204; ไม่เคยบันทึกไว้หรือเอาออกไปแล้วก็ตอบ 204
- สามารถนำอีเวนต์ออกจาก Favorites ได้แม้ Event จะไม่สามารถมองเห็นแบบ Public แล้ว
- ใช้ eventId ไม่ใช่ favoriteId เพราะ favorites ใช้คู่ user_id + event_id
- Errors: 401, 403, 422

## Analytics
  #Event statistics
  GET/ vendor_applications
  GET/ booths
  GET/ payments
  GET/ ticket_order_items
  GET/ refunds
  GET/ payouts
  GET/ events

## Operational health (M8)

GET /api/health checks process liveness and preserves its existing 200 response.
GET /api/health/db checks database connectivity and preserves the existing 200/503 response.
GET /api/health/ready reports status, database, schema, runtime and worker states (reservation and paymentRecovery). 200 requires the runtime to be ready. 503 indicates unavailable. The response is no-store. Worker statuses are starting, healthy, degraded, stopped, disabled or blocked. Deployment readiness also requires the applicable worker evidence.

A runtime with failed schema or database identity preflight returns 503 SERVICE_NOT_READY for business APIs. Invalid required configuration prevents startup. The health responses omit internal catalog and connection details. The preflight runs before steady-state activation and is rerun on restart. Ordinary server startup does not apply migrations.

For the combined Render service, Express serves the React production build and browser deep links on the same HTTPS origin. Existing /api/* dispatch, responses and error formats are unchanged. Missing assets and non-navigation paths return the standard 404. The readiness probe is exempt from the combined service request budget and database status is briefly cached.
