# EventHub Owner Decisions

บันทึกหลังเจ้าของอนุมัติ M1 วันที่ 6 ธันวาคม 2026 (Asia/Bangkok). อ้างอิง M1 Implementation Authorization และ [M0 conflict register](agent-audit.md#conflict-register-และข้อเสนอรอเจ้าของยืนยัน).

## การตัดสินใจที่มีผลกับ M1

| ID | อนุมัติ / ขอบเขต | ที่ใช้และหลักฐาน | งานต่อ |
| --- | --- | --- | --- |
| C17 | เจ้าของรับ M0 และอนุมัติ `2e198cf` / audited source `c0c04b7` / functional base `8835884` สำหรับ M1 | ตรวจ GitHub heads 10 refs ตรงกับ M0 รวม latest intended Developer B บน main; ชุดงาน Gemini ไม่ได้ยืนยันชื่อผู้สร้างแยกจาก ancestry ของ accepted baseline | ถ้ามี Gemini ref ใหม่ ให้เทียบเฉพาะ diff ตั้งแต่ baseline ที่อนุมัติ |
| C06 | เจ้าของอนุมัติการ guard และให้ป้องกันหรือ retire legacy Vendor URL | คง URL ของ Organizer 14 เส้นทางไว้หลัง role guard; legacy `/vendor-event` redirect ผ่าน VENDOR guard ไป `/vendor-search-event` หลังตรวจว่าไม่มี in-app link โดยตรง; safe returnTo ใช้ได้กับ Vendor deep link ด้วย. T10 | ยืนยันเฉพาะ URL เพิ่มเติมเมื่อมี caller ใหม่ |
| C05 | เลื่อน forgot/reset UI ออกไปจาก M1 | Backend recovery คงตามสัญญาเดิมและผ่าน regression T08 | กำหนดขอบเขต UI ใน milestone ถัดไปตามที่เจ้าของอนุมัติ |
| C09 | เจ้าของอนุมัติให้ปิด payment confirmation ชั่วคราวทุก environment จนกว่า M5 ผ่าน | `POST /api/payments/webhook` ตอบ 503 `PAYMENT_PROVIDER_UNAVAILABLE` ทั้งกรณีมีและไม่มี secret; Vendor UI แสดงสถานะและการถือบูธโดยไม่เริ่ม payment attempt จากหน้า; T39 negative HTTP cases | Sandbox adapter, signed/trusted events, dedupe, late compensation และ locking ต้องผ่าน M4–M5 ก่อนเปิด confirmation |
| C15 | เจ้าของอนุมัติแก้ auth เฉพาะ defect ที่มีหลักฐาน | Browser ทำซ้ำปัญหา multi-tab reuse ได้. ใช้ Web Locks เพื่อจัดคิว cookie operations และส่งเพียงข้อความ logout ข้ามแท็บ. Server session/rotation/reuse/expiry และ token storage architecture เดิม. T05–09 | Browser ที่ไม่มี Web Locks มีคิวในแท็บเดียว; ทดสอบ platform เพิ่มใน T56 |

## มติที่เจ้าของอนุมัติสำหรับ M2

อนุมัติวันที่ 6 ธันวาคม 2026 (Asia/Bangkok) ตาม M2 Final Implementation Authorization. ฐานที่ใช้ต่อคือ `f5f8807` ซึ่งรวม implementation M1 `aaf5af9` และ functional base `8835884`.

| ID | มติที่อนุมัติ | จุดบังคับและหลักฐาน |
| --- | --- | --- |
| C01 | Favorites เฉพาะ ACTIVE VISITOR และใช้ identity ที่ backend ตรวจแล้ว. Guest เห็นหัวใจเพื่อเข้าสู่ระบบ; Vendor/Organizer ไม่เห็นและเข้า personal routes/API ไม่ได้. บันทึก/อ่านได้เฉพาะ public event; ลบความสัมพันธ์ของตนได้แม้ event ซ่อนแล้ว, ซ้ำได้และคง 204. คง uniqueness, pagination, ลำดับ และแยก state ต่อบัญชี | Favorites router/service, shared provider/button/Visitor guard, composite PK. T15/T16 |
| C02 | DRAFT และ CANCELLED ที่ไม่เคยเผยแพร่ให้เจ้าของอ่านผ่าน Organizer management เท่านั้น. VENDOR_OPEN ให้ ACTIVE Vendor ค้นและอ่านได้ และเจ้าของอ่านผ่าน management. PUBLISHED/ONGOING/COMPLETED และ CANCELLED ที่ `published_at` ไม่เป็น null เป็น public. แยก visibility จาก booking eligibility และปฏิเสธ credential ที่ส่งมาแล้วไม่ผ่าน | visibility predicate ใช้ร่วมใน events list/ID/slug/tickets/booths, Favorites และ Visitor booking ใช้ public subset. T13/T15/T18/T27 |
| C08 | จองได้เมื่อประเภท ON_SALE และผ่านช่วงขาย event/type, event start และ capacity ทั้งสองระดับ. คงสถานะ SOLD_OUT ที่บันทึกไว้. นับ CONFIRMED + pending ที่ deadline ยังไม่ถึงและไม่ปรับ quantity_total. Paid pending ใหม่ใช้ deadline backend; deadline ที่ถึงหรือขาดให้ปฏิเสธ payment/fulfillment/cancel และไม่กันความจุ. Legacy anomalies แสดงสถานะหมดอายุสำหรับการอ่านโดยไม่แก้ row | ticket-order/ticket-type queries และ order history/detail/countdown. T18/T20/T21/T24/T25 เฉพาะพฤติกรรมก่อน persisted worker M4 |
| C10 | หนึ่งใบต่อ ACTIVE Visitor ต่อ event แม้เปลี่ยน ticket type หรือ key. Live pending กันคำขอใหม่; unpaid cancelled/expired อนุญาตให้จองใหม่เมื่อมีที่ว่าง. Confirmed/issued/used/refunded และประวัติที่พบการชำระแล้วกันการจองซ้ำ. เก็บประวัติและรอมติ refund/rebooking ใน M6 | booking checks ภายใต้ event/type locks, ticket issuance เดิม. T19/T20/T21/T22/T24 |

## มติที่เจ้าของอนุมัติสำหรับ M3

อนุมัติวันที่ 6 ธันวาคม 2026 (Asia/Bangkok) ตาม M3 Final Implementation Authorization บน M2 checkpoint `f4189367245750a5cbf3ff47b2398d5d357c7c37`.

| ID | มติที่อนุมัติ | ขอบเขตและหลักฐาน |
| --- | --- | --- |
| C03 | Vendor ที่ ACTIVE และมีโปรไฟล์จองได้ทั้ง VENDOR_OPEN และ PUBLISHED ก่อนเริ่มงาน เมื่อ `[bookingStartAt, bookingEndAt)` ยังเปิด. ขอบ null หมายถึงไม่มีข้อจำกัดด้านนั้น. ต้องตรง exact ID ของหมวด ACTIVE, allowlist ว่างไม่ให้สิทธิ์, บูธต้องเป็นของงานและราคามากกว่าศูนย์ | Discovery, booths และ direct application. T27/T32–35 เฉพาะ static eligibility. Registration รับเฉพาะ top-level แต่ PATCH เดิมรับ child ที่ active ด้วย จึงใช้ top-level สำหรับการเลือกใหม่ และเก็บ child mapping เดิมจนกว่าจะมีมติเพิ่มเติม |
| C04 | ทีม EventHub provision Organizer, ownership, event และ inventory ผ่าน back-office. Organizer ที่ ACTIVE ใช้ auth ปกติ และไม่มีข้อบังคับ OTP registration หรือเปลี่ยนรหัสครั้งแรก | T02/T29. Historical ERD field `must_change_password` และข้อเสนอ Organizer self-provisioning ถูกแทนที่ด้วยมตินี้ |
| C18 | Organizer อ่านโปรไฟล์และข้อมูลของงานที่ได้รับมอบหมาย รวม booths, categories, tickets, applications และ floor plan. การเปลี่ยนสถานะที่อนุมัติใน M3 คือ publish จาก DRAFT/VENDOR_OPEN เท่านั้น ผ่าน dedicated owner-scoped idempotent action; repeat รักษา `publishedAt` | T11/T28–31/T49. ข้อกำหนด Event/Inventory CRUD และ open/unpublish/cancel แบบทั่วไปเดิมเป็น Out of scope. Review/financial actions ไป M6 และ check-in/analytics ไป M7 |
| C11 | Vendor จองได้หลายบูธในงานเดียว แอปพลิเคชันหนึ่งรายการอ้างถึงบูธเดียว และแต่ละบูธมี reservation ที่มีผลได้หนึ่งรายการ. จองใหม่ได้เมื่อ hold ที่ไม่ชำระสิ้นสุดและบูธพร้อม หรือ refund เสร็จพร้อมปล่อยบูธ; เก็บ record เดิม | T32–35 เฉพาะ behavior ที่ตรวจใน M3. Persisted expiry, matching release, price snapshot และ cross-domain locking อยู่ใน M4–M5 |

## กติกาธุรกิจที่รอยืนยัน

| ID | นโยบายที่รอเจ้าของ | ช่วงที่ต้องตัดสิน |
| --- | --- | --- |
| C09 / C13 | Trusted sandbox model, currency/exact amount, late captures, refund/release/payout/cancellation/fees | M4–M6 (T35–45) |
| C12 | QR validity window, check-in states, scan method/attendee fields | M7 (T46–47) |
| C07 / C14 / C16 / C19 | Pagination และ legacy Vendor list migration, analytics/contact scope, deployment/SMTP | ดูข้อเสนอและ affected test IDs ใน M0 audit |
