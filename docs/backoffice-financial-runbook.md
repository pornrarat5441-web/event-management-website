# ใช้งานการเงิน EventHub M6 ใน Sandbox

ทุกยอดเป็นการจำลองใน PostgreSQL ชั่วคราว ใช้ runner จาก root ของ repository. คำสั่ง operator ตรวจ explicit sandbox flags, loopback, ฐาน `eventhub_test`, data directory และ signing configuration ก่อนแตะข้อมูล.

```bash
bash backend/integration/run-local-m2.sh m5-demo
```

เปิด Demo frontend และอ่าน `demo.json` ใน directory ที่ runner พิมพ์. ตั้ง `EVENTHUB_DEMO_DIR` เป็น directory นี้ใน terminal แยก แล้วใช้คำสั่งต่อไปนี้. ใช้ resource ID จากหน้าเว็บหรือผล CLI.

```bash
finance() {
  node --env-file "$EVENTHUB_DEMO_DIR/operator.env" "$EVENTHUB_DEMO_DIR/backend/scripts/backoffice-finance.js" "$@"
}
provider() {
  node --env-file "$EVENTHUB_DEMO_DIR/operator.env" "$EVENTHUB_DEMO_DIR/backend/scripts/payment-sandbox.js" "$@"
}
```

## จ่ายค่าตั๋วและค่าบูธ

1. เข้าด้วยบัญชี Visitor จองบัตรแบบชำระเงินและเริ่ม Sandbox. เข้าด้วย Vendor จองบูธและเริ่ม Sandbox เช่นกัน.
2. ใช้ Payment ID ของแต่ละรายการกับ `finance inspect-payment "$payment_id"`. ส่งค่า `reference` ที่ได้ให้ `provider capture "$payment_reference"`. ตรวจผลที่ order, ticket หรือใบสมัคร.
3. เปิดหน้า **ร้านที่สมัคร** หรือเลือกใบสมัครจาก **จัดการบูธ** ด้วย Organizer เจ้าของงาน. กด **อนุมัติ** สำหรับใบหนึ่ง. สำหรับอีกใบให้กด **ปฏิเสธ** และระบุเหตุผล. ตรวจสถานะ `REFUND_HOLD` ใน inventory.
4. ดู ID และสถานะด้วย `finance inspect-payment "$payment_id"` และ `finance inspect-refund "$refund_id"`. รอ worker ส่งรายการจนเป็น PROCESSING.
5. จำลองล้มเหลวด้วย `provider refund-fail "$refund_reference"`. ตรวจว่า FAILED และบูธยังถูกถือ. ใช้ `finance retry-refund "$refund_id"` เพื่อจำลองผล retry ผ่าน provider store เดิมและประมวลผลเฉพาะรายการนี้. หรือใช้ `provider refund-complete "$refund_reference"` เพื่อส่ง signed event ที่เดิม. ตรวจ COMPLETED และเวลาที่ใช้ผลกับสิทธิ์.

## คืนเงินตั๋วที่ยืนยันแล้วและยกเลิกอีเวนต์

```bash
finance refund-ticket "$order_id" --reason "เหตุผลที่ทีม EventHub อนุมัติ"
finance inspect-refund "$refund_id"
provider refund-complete "$refund_reference"
finance cancel-event "$event_id" --reason "เหตุผลการยกเลิก"
finance inspect-cancellation "$event_id"
```

ตรวจ Ticket Detail ว่า QR หยุดแสดงเมื่อเริ่มคืนเงิน และ Order/Ticket กลายเป็น REFUNDED หลังยืนยัน. ตั๋วที่ใช้แล้วต้องตรวจประวัติและประสานทีม. สำหรับการยกเลิก ให้ตรวจสถานะ Event และตัวนับของงานค้าง. ใช้ inspect-refund กับแต่ละ obligation ที่ต้องดำเนินการ. รายการผิดปกติยังคงเปิดในระบบ.

## เตรียมและจ่ายยอดจำลอง

ใช้ Organizer profile ID จาก `paid.organizer_profile_id` ใน demo fixture. การเตรียมต่อไปนี้สร้างงานทดสอบใหม่และรับยอด 12.34 THB สองครั้งใน Payment เดียว. ใช้ ID ที่แต่ละคำสั่งคืนมา.

```bash
finance prepare-settlement-fixture "$organizer_profile_id"
finance inspect-payment "$payment_id"
provider refund-complete "$excess_refund_reference"
finance finish-settlement-fixture "$fixture_event_id"
finance settlement-preview "$fixture_event_id"
finance create-settlement "$fixture_event_id"
finance inspect-payout "$payout_id"
provider payout-complete "$payout_reference"
finance inspect-payout "$payout_id"
```

รอ refund intent เปลี่ยนเป็น PROCESSING ก่อนส่งผลคืนเงิน และรอ payout intent PROCESSING ก่อนส่งผลจ่าย. Preview ของ fixture นี้แสดงยอดรับ 24.68 คืน 12.34 ค่าธรรมเนียม 0 และสุทธิ 12.34 THB. Payout PAID หลัง trusted confirmation. ใช้ `provider payout-fail "$payout_reference"` และ `finance retry-payout "$payout_id"` เพื่อทดสอบ definitive failure และ retry บน reference เดิม ก่อนส่ง `payout-complete`. Outcome NO_TRANSFER ไม่มี provider reference.

หลัง PAID สามารถคืนเงินตั๋วที่ยังไม่ใช้ตามเหตุผลที่อนุมัติแล้ว ใช้ `finance inspect-adjustment "$refund_id"` เพื่อตรวจ exception และยอดเดิม. กรณี provider outcome ค้างให้ดู intent ที่มีอยู่ก่อน และใช้ `provider replay "$event_reference"` สำหรับ event ที่บันทึกไว้. ปิดด้วย Ctrl+C ใน terminal ของ runner เพื่อหยุด API, Vite และ PostgreSQL และล้างไฟล์ operator/private demo ที่ runner สร้าง. [Sandbox runbook](payment-sandbox-runbook.md) · [Settlement architecture](financial-settlement-architecture.md)
