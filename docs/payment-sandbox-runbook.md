# ทดลอง EventHub Payment Sandbox ในเครื่อง

Sandbox ใช้จำนวนจำลองสกุล THB และ Test QR ซึ่งโอนเงินจริงไม่ได้. ใช้ PostgreSQL 18 หรือเวอร์ชันที่ชุดทดสอบรองรับ, Node/npm ตาม lockfiles และติดตั้ง frontend dependencies ไว้ใน repository เดิม. Runner สร้างคลัสเตอร์ใหม่ใน temporary directory ตรวจ loopback, database identity และ data directory ก่อนลง migration และใส่ข้อมูลตัวอย่าง.

```bash
bash backend/integration/run-local-m2.sh m5-demo
```

เปิด `Demo frontend` ที่ runner พิมพ์และอ่าน `demo.json` จาก path ที่แสดงใน terminal. ไฟล์มีบัญชี Visitor, Vendor, Organizer, รหัสผ่านทดสอบที่สร้างใหม่ และ ID/slug ของงาน. Runner เก็บไฟล์ credential กับ `operator.env` ด้วยสิทธิ์เจ้าของ และล้างเนื้อหาไฟล์ทั้งสองเมื่อหยุด. รันคำสั่ง Operator ใน terminal แยกจาก repository root โดยใช้ path ที่ runner พิมพ์.

```bash
node --env-file "$EVENTHUB_DEMO_DIR/operator.env" "$EVENTHUB_DEMO_DIR/backend/scripts/payment-sandbox.js" inspect <intent-reference>
```

กำหนด `EVENTHUB_DEMO_DIR` เป็น path ของ `Isolated M2 files` ใน output ของ runner. `operator.env` ระบุ explicit provider flag, environment, loopback DB และ secret ที่สร้างด้วย `openssl rand`. เก็บไฟล์นี้ไว้ในเครื่อง. Sandbox ปิดตามค่าเริ่มต้นและถูกปิดใน production. `PAYMENT_SANDBOX_QR_LIFETIME_MS` ค่าเริ่มต้น 300000 (1000–900000) และ `PAYMENT_SANDBOX_RECOVERY_MS` ค่าเริ่มต้น 5000 (100–300000).

## ตัวอย่างจ่ายและกู้รายการ

1. เข้าด้วย Visitor จาก `demo.json` เปิดงาน `M5 ทดสอบบัตรชำระเงิน` เลือก `M5 Paid Standard` ยืนยันคำสั่งซื้อ แล้วกด **เริ่มชำระเงิน Sandbox**. เปิด Payment GET ของ browser ใน DevTools เพื่ออ่านค่าทดสอบ `qrPayload` หรืออ่าน Test QR ด้วยเครื่องมือในเครื่อง. ส่วนหลัง `EVENTHUB-SANDBOX:` คือ intent reference.
2. เรียก `capture <intent-reference>` ผ่านคำสั่ง Operator ด้านล่าง. เมื่อ frontend อ่านสถานะใหม่ Order จะยืนยันและตั๋วจะอยู่ใน **ตั๋วของฉัน** พร้อม admission QR ของตั๋ว.
3. เข้าด้วย Vendor เปิดงาน `M5 ทดสอบชำระค่าบูธ` จองบูธ ไปหน้า **ดูการชำระเงินค่าบูธ** และเริ่มชำระ. ใช้ `capture` กับ reference ของบูธนั้น. ใบสมัครรอ Organizer ตรวจสอบ และ Organizer อ่าน inventory แล้วเห็นผู้ถือบูธเดิม.
4. ทดสอบ `fail <intent-reference>` กับ attempt ที่ยังค้าง. ถ้า parent ยัง live ให้กด **ขอ Test QR ใหม่**. `expire <intent-reference>` ใช้หลัง QR ถึง deadline ของ attempt. Deadline ของ reservation คงค่าเดิม.
5. ทดสอบจ่ายล่าช้าด้วย `capture <intent-reference> --hold` จากนั้นรอให้ถึง deadline ของ reservation และสั่ง `replay <event-reference>` ที่ CLI แสดง. Worker บันทึก receipt, สร้าง Refund และคง parent ที่หมดเวลาหรือยกเลิกไว้. ใช้ `inspect` เพื่อหา refund reference แล้วใช้ `refund-complete` เพื่อส่งผลคืนยอดที่ตรวจได้. `refund-fail` แสดงผลล้มเหลวและ `refund-complete` กู้รายการเดิมได้ด้วย reference เดิม.
6. ทดสอบ event เดิมด้วย `replay <event-reference>`. `repeat-capture <event-reference>` สร้าง event ID ใหม่ให้ capture reference เดิม. `capture <intent-reference> --additional` สร้าง receipt แยกสำหรับยอดจำลองครั้งที่สอง และคืนเฉพาะส่วนเกิน. ตรวจจำนวน captures และ refund ผ่าน `inspect` และ `inspect-refund`.

```bash
node --env-file "$EVENTHUB_DEMO_DIR/operator.env" "$EVENTHUB_DEMO_DIR/backend/scripts/payment-sandbox.js" capture <intent-reference>
node --env-file "$EVENTHUB_DEMO_DIR/operator.env" "$EVENTHUB_DEMO_DIR/backend/scripts/payment-sandbox.js" replay <event-reference>
node --env-file "$EVENTHUB_DEMO_DIR/operator.env" "$EVENTHUB_DEMO_DIR/backend/scripts/payment-sandbox.js" refund-complete <refund-reference>
```

เมื่อไม่ใช้ `--hold` provider records ที่ยังไม่ได้รับ acknowledgement จะถูก recovery worker ค้นจากฐานข้อมูล. `deliver-pending` ส่ง event ที่พร้อมส่งแบบ batch และ `replay` ใช้กับรายการที่พักไว้โดยตั้งใจ. ตรวจ operation ในหน้าและ CLI ตาม actual state. หยุด demo ด้วย `Ctrl+C`; runner หยุด frontend/backend และ PostgreSQL ชั่วคราว. คำสั่งทดสอบแยกอยู่ใน [local-integration-testing.md](local-integration-testing.md).

## M6 general refunds and payout

Organizer approval and rejection now use verified entitlement captures. Operators can inspect refunds, cancel an event, suspend and refund a paid unused ticket, preview settlement and submit a simulated payout with the same isolated demo runner. Payout completion uses the original provider reference and signed event. [Back-office financial runbook](backoffice-financial-runbook.md)
