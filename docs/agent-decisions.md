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

## มติที่เจ้าของอนุมัติสำหรับ M4

อนุมัติ 6 ธันวาคม 2026 (Asia/Bangkok) จาก M3 checkpoint `542f80e9015d877cd03f9865a67b0de3bfddcd5d`.

| ID | ข้อกำหนด |
| --- | --- |
| D01 | คำนวณเวลาด้วย server clock หลังได้ locks. Paid ticket ใช้ค่าต่ำสุดของเวลาเริ่มถือสิทธิ์ +15 นาที เวลาปิดขายงาน/ประเภท และเวลาเริ่มงาน. Vendor ใช้ +15 นาที เวลาปิดจองบูธ และเวลาเริ่มงาน. ขอบปิดเป็น exclusive และคำขอซ้ำไม่ต่อเวลา. Free ticket ออกในธุรกรรมเดิม |
| D02 | Persist EXPIRED สำหรับ order และ payment attempts ที่ยังไม่ชำระ และ PAYMENT_EXPIRED สำหรับใบสมัครที่ hold หมดเวลา พร้อมคืนบูธที่ตรงเงื่อนไข. เมื่อ deadline ของ payment attempt ถึงก่อน reservation ให้ปรับเฉพาะ attempt. GET ยังคง read-only และแสดง effective expiry แม้ worker ยังไม่ทำงาน |
| D03 | คืนบูธจาก PAYMENT_HOLD ต่อเมื่อ event, booth, application และ deadline ตรงกัน รวมทั้งตรวจหลักฐานการชำระก่อนเขียน. ตรวจจำนวนแถวที่ update และถ้า release ไม่สำเร็จให้ rollback. Stale retry ต้องรักษา hold ใหม่ |
| D04 | เก็บราคา Decimal ของบูธเป็น immutable snapshot จากแถวราคาที่ล็อกภายในธุรกรรม. JSON ยังใช้ number สำหรับราคาที่รู้จริง และทุก historical read ใช้ snapshot. Ticket snapshots เดิมคงเป็นแหล่งข้อมูลหลัก |
| D05 | ข้อมูลเก่าที่ไม่มี snapshot คืน null โดยไม่ใช้ราคาปัจจุบันแทน. Order ไม่มี deadline ถือว่าใช้สิทธิ์ไม่ได้และ persist expiry ได้เมื่อพิสูจน์ว่า unpaid และยังไม่ได้ออกตั๋ว. กรณีหลักฐานขัดแย้งต้องเก็บ reconciliation exception แบบ deduplicated และรักษาทรัพยากรที่ยังพิสูจน์ไม่ได้ |
| C19 | ย้าย Vendor runtime consumers ไปยัง canonical owner-scoped list/detail/cancel, ใช้ server pagination/filters และคง compatibility route พร้อมแจ้ง deprecation. การถอด route ต้องได้รับอนุมัติแยก |
| D06 | ใช้ canonical lock order และ shared idempotency พร้อม recheck หลังล็อก. การเริ่มและยืนยันการชำระยัง 503 และ payment read คืน `qrPayload: null`. C09/C13 และการใช้ trusted provider เป็น scope ของ M5/M6 |

## มติที่เจ้าของอนุมัติสำหรับ M5

อนุมัติ 6 ธันวาคม 2026 จาก M4 checkpoint `bbf822674397c0052bfd102a7aae42ee22843674`. C09 อนุมัติภายใน internal sandbox ส่วน C13 อนุมัติเฉพาะ P08.

| ID | กฎที่อนุมัติ |
| --- | --- |
| P01 | Internal provider ใช้ข้อมูล intent, capture และ refund แบบถาวร แสดง Test QR ที่โอนเงินจริงไม่ได้และใช้ร่วมกันทั้ง Visitor/Vendor |
| P02 | เปิดเฉพาะ non-production ที่กำหนดชัดเจน. Webhook ตรวจ HMAC-SHA256 บน raw body และ freshness ของ transport. Simulator แยกจาก UI ลูกค้า |
| P03 | ใช้ THB และ exact Decimal/satang. ค่าตั๋วมาจาก order และ item snapshots, ค่าบูธมาจาก `amount_snapshot`. เก็บหลักฐาน mismatch โดยไม่ fulfill หรือคืนเงินโดยอัตโนมัติ |
| P04 | มี active หรือ unresolved attempt ได้หนึ่งรายการต่อ parent. Reuse ด้วย key เดิมหรือ key ใหม่เมื่อยังใช้ได้. สร้างใหม่เมื่อ attempt เดิมหมดอายุ/ล้มเหลวอย่างแน่นอนและ parent ยัง live. QR ไม่ยืด deadline |
| P05 | Trusted capture → Payment PAID พร้อม Order CONFIRMED/issue ticket หนึ่งใบ หรือ Application PAID_PENDING_REVIEW และ matching Booth RESERVED_PENDING_REVIEW ในธุรกรรมเดียว |
| P06 | ทั้งเวลา capture และเวลาตัดสินใจหลังได้ locks ต้องอยู่ก่อน deadline และ parent ยังถือสิทธิ์. Late capture เก็บหลักฐานและเข้า compensation ตาม P08 |
| P07 | Deduplicate provider event และ capture แยกกัน. คงหลักฐานของ actual captures ที่ต่างกัน ให้ entitlement ครั้งเดียวและชดเชยเฉพาะยอดเกิน |
| P08 | Full sandbox compensation ต่อ capture สำหรับ late/cancelled/expired/duplicate ตามกฎ. หนึ่ง refund ต่อ capture ใช้ operation key เดิม และ COMPLETED เมื่อได้รับ trusted confirmation. General refund/settlement/payout รอ M6 |

[Source, endpoint, database invariants และ runtime behavior](payment-architecture.md) · [Test IDs และหลักฐาน execution](agent-audit.md#m5--shared-payment-sandbox)

## มติที่เจ้าของอนุมัติสำหรับ M6

อนุมัติ 6 December 2026 — Asia/Bangkok ตาม M6 Final Implementation Authorization จาก M5 checkpoint `f23d8acc79331f2ae85d53741e379ed11683d217`. C13 resolved within F01–F08.

| ID | Approved policy |
| --- | --- |
| F01 | Active owner Organizer can approve a paid pending application before event start in VENDOR_OPEN or PUBLISHED. Verify the matching booth and legitimate THB capture. Atomically confirm the application, reserve the booth, record reviewer and notification, and persist the UUID-keyed result. |
| F02 | The same review eligibility governs rejection. Require a trimmed reason of 1–1,000 characters. Atomically reject the application, retain its booth in REFUND_HOLD, create or reuse the legitimate capture refund, and notify the Vendor. Reply 202 for durable acceptance. |
| F03 | Full verified THB amount, at most one effective refund per capture, for late/excess compensation, Organizer rejection, authorized paid ticket refund or cancellation. Recover with the original provider reference. Trusted provider confirmation establishes completion. Failed and uncertain obligations remain open. |
| F04 | Only confirmed entitlement-revoking refunds can release the matching booth assignment. Hold remains through pending, failed or uncertain outcomes. C11 permits a new application once the booth is available and the event remains eligible. |
| F05 | The EventHub team can refund an unused confirmed paid ticket. Suspend admission in the obligation transaction. Trusted completion changes Order and Ticket to REFUNDED. Preserve C10 and checked-in history. Cancellation may invalidate free tickets without a financial refund. |
| F06 | EventHub cancellation immediately gates booking, initiation, fulfillment, reviews, admission and ordinary settlement. Preserve publication history under C02. Use recoverable per-resource processing for releases, refunds and exceptions. |
| F07 | EventHub settles eligible completed and ended events, with reviews and financial obligations resolved, using the isolated sandbox. Organizer access is read-only. Platform fee is zero and eligible zero net records an accounting outcome without a provider transfer. |
| F08 | Allocate verified captures once. Calculate gross and completed refunds from the same batch. Excess and unfulfilled captures contribute zero positive net. Claim submission durably before acting. Preserve PAID payout snapshots and record deduplicated exceptions for later adjustments. |

## กติกาธุรกิจที่รอยืนยัน

| ID | นโยบายที่รอเจ้าของ | ช่วงที่ต้องตัดสิน |
| --- | --- | --- |
| C13 นอกขอบเขต F01–F08 | Unknown historical provenance, mismatches, unsupported currency, contradictory evidence, used-ticket exceptions and later adjustment execution | Reconciliation; require explicit policy before financial execution |
| C12 | QR validity window, check-in states, scan method/attendee fields | M7 (T46–47) |
| C07 / C14 / C16 | Endpoint-specific pagination, analytics/contact scope และ deployment/SMTP | ดูข้อเสนอและ affected test IDs ใน M0 audit |

## มติที่เจ้าของอนุมัติสำหรับ M7

อนุมัติ 6 December 2026 — Asia/Bangkok. S01–S04 resolve C12, S06–S07 resolve C14, S07 retains endpoint-specific pagination for C07, and S08 completes C05. C16 and exceptional financial execution remain in their earlier scope.

| ID | Approved scope |
| --- | --- |
| S01 | PUBLISHED/ONGOING may check in when server time under locks is in [startAt, endAt). Valid QR display may begin before admission opens. |
| S02 | An ACTIVE Organizer uses the exact owned event and private admission QR. One transaction changes ACTIVE to USED and records one check-in timestamp. Repeated scans return TICKET_ALREADY_USED. |
| S03 | Explicit camera start/stop, local QR decoding, permission-aware feedback and manual token fallback. Keep QR contents and camera frames ephemeral. |
| S04 | Owner-scoped attendee search by name/code, status, admission filter, bounded pagination and minimal attendee fields. Preserve usage and issued history. |
| S05 | Own in-app notifications for all active roles, server-derived unread count and idempotent first-read timestamp. Existing trusted, deduplicated producers remain authoritative. |
| S06 | Organizer analytics derive from actual inventory, tickets, attendance and M6 verified capture/settlement data. Bangkok date buckets, finite zero-denominator rates and honest empty/error states. |
| S07 | Replace user-facing business mocks in scope. Use actual floor-plan data, retain Guest mailto and stored image URLs, preserve endpoint-specific pagination and Markdown API contract. |
| S08 | Existing forgot/reset API with generic eligibility response, fragment reset token in ephemeral memory, normal session revocation and fresh login. Isolated mail only during M7. |

## M8 release and operational decisions

เจ้าของอนุมัติ M8 บนฐาน M7 `3170223` และเอกสาร `6976d71` ภายใต้ feature freeze. ใช้อำนาจตรวจ Neon แบบอ่านอย่างเดียว แยกจากการอนุมัติ rollout, hosted Sandbox และ deployment. เจ้าของตอบเห็นชอบหลักการของ E01–E08 โดยรอระบุ target และการอนุมัติการดำเนินการ. ยังไม่มีการเลือกฐานปฏิบัติการ/เดโม, กำหนด retention, อนุมัติ profile การเงินใหม่, SMTP recipient, RC deploy หรือ release. C16 และ RB14 ยังคงเปิด. [ชุดตัดสินใจ](deployment-architecture.md) · [Release gates](release-readiness.md)

### M8 zero-cost decision

วันที่ 6 ธันวาคม 2026 ตามเวลา Asia/Bangkok เจ้าของเลือก Render Free หนึ่ง service, React production build และ Express same-origin HTTPS, Neon Free แยกกลุ่มข้อมูลสังเคราะห์, subdomain ฟรีและ Brevo Free เป็นตัวเลือกหลัก. งบ 0 บาท และไม่อนุมัติ paid resources. อนุมัติ read-only backup ของ Original และ Review กับ protected local restore. เจ้าของระบุ Review TTL และให้ตรวจการรักษา branch ภายใต้ Free plan. ยังคง Original/Review/Shadow แยกจาก demo. E06 ให้เสนอ exact security boundary ก่อนลงมือ. การสร้าง cloud resources, migrate, push, deploy, การเปลี่ยน TTL และส่งเมลจริงรออนุมัติตามขอบเขตเฉพาะ. [Decision package](deployment-architecture.md)
