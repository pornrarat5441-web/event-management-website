# เช็กลิสต์รับงาน EventHub บน Release Candidate

สถานะ **รอ URL, target และบัญชีสังเคราะห์ที่อนุมัติ**. เมื่อมี RC ให้บันทึก SHA, URL, วันที่/เวลา, browser/device และ expected event พร้อมผู้ให้ผล. บัญชีชั่วคราวส่งผ่านช่องทางจัดการ secret ของทีม. ห้ามใช้บัญชีลูกค้าหรือเงินจริง.

## Visitor

- สมัครบัญชี ทดสอบ OTP และ resend แล้วเข้าสู่ระบบ. ค้นหาอีเวนต์และลอง Favorites.
- ใช้ event ฟรีที่จัดไว้ จองและยืนยัน Order `CONFIRMED` รวมทั้ง My Tickets และ Admission QR. ใช้ event ราคา 250 บาทหรือตั๋ว synthetic ที่กำหนดสำหรับจองแบบจ่ายเงิน. Order ต้องรอชำระก่อนเริ่ม Sandbox และยังไม่ออกตั๋ว.
- ตรวจกรณีหน้าโหลดค้างหรือ response หายตามแผนของ Agent. กดตรวจสอบผลการจองเดิม เปิด Order เดิมและเช็ก deadline. กู้คืนได้โดยไม่เพิ่ม Order/Ticket.
- หลัง operator ยืนยัน simulated capture ตรวจตั๋วเดียวและประวัติ. เปิด Notification Center แล้วทำเครื่องหมายอ่าน. ทดสอบ forgot/reset กับผู้รับที่ได้รับอนุญาตและยืนยันว่า session เก่าใช้ไม่ได้.

## Vendor

- สมัคร ยืนยัน OTP เข้าสู่ระบบ แก้โปรไฟล์/สินค้า และเจาะจง event ตาม category.
- จองบูธและทดสอบ simulated payment. ใช้สองใบสมัครแยกเพื่อเดินทั้ง approval และ rejection. ตรวจ history และแจ้งเตือน. บูธที่ถูกปฏิเสธควรรอ refund และปล่อยหลัง trusted completion.

## Organizer

- เข้าด้วย Organizer ของ event ที่ provision ไว้ เปิด My Events และเผยแพร่ event ที่อนุมัติ. ตรวจรายการบูธและ Vendor. ใช้บัญชีอื่นยืนยันการไม่เห็นข้อมูลของ event เดิม.
- ตรวจ attendee count, ค้นหาจากชื่อ/เลขตั๋ว และเช็กอินด้วยกล้องจริงบน HTTPS โดยแสดง QR จากอีกอุปกรณ์. ทดลอง manual entry และสแกนซ้ำ. ยืนยันว่าเช็กอินครั้งเดียวและ QR ชำระใช้เข้าไม่ได้.
- ตรวจ Payments, Refunds, Payouts, Analytics และ Notifications เทียบกับผล operator และยอดที่กำหนดไว้.

## EventHub Operator

- ใช้ CLI ที่เข้าผ่านช่องทาง operator ที่อนุมัติเท่านั้น. ใช้ event และ resource ID สังเคราะห์ที่จัดไว้ สร้าง capture, ตรวจ refund และยกเลิก event ที่แยกไว้สำหรับกรณีนี้. การจอง การเช็กอิน การยกเลิกและ refund เปลี่ยนสถานะถาวรในชุดเดโม.
- ตรวจ settlement preview, exact capture allocation และ simulated payout confirmation. ตรวจ provider reference เดิมและ recovery หลัง restart. แยก Admission QR ของตั๋วจาก Payment QR.
- ใช้เลข `PAY-SBX-…` จากหน้าชำระและ UUID คำสั่งเพื่อตรวจผลจาก Mac CLI หลังได้รับอนุมัติให้เปิดใช้บน target. ตรวจทั้งคำสั่งสำเร็จและสถานะธุรกรรมหลัง worker ทำงาน. ขั้นตอนเปิดเช็กอินและจบอีเวนต์สังเคราะห์อยู่ใน [คู่มือ Hosted Sandbox](hosted-sandbox-operator-runbook.md).

เมื่อพบปัญหา ให้ส่ง role, event หรือ resource ID, เวลา, URL path, browser/device, ผลที่คาดและผลจริง พร้อม request ID ถ้ามี. ลบ credentials, cookies, OTP, link token และ QR จากหลักฐานก่อนแชร์. Owner acceptance และการอนุมัติ RB14 จะบันทึกหลังเจ้าของยืนยันผลจริง. [ทะเบียน release](release-readiness.md)
