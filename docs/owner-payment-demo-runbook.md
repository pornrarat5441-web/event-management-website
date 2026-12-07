# คู่มือสาธิต EventHub Payment Sandbox

ใช้ [EventHub RC1.1](https://eventhub-zero-demo.onrender.com) สำหรับสาธิตการจอง การชำระเงิน และผลที่บันทึกจริงในฐาน Demo ทุกยอดเป็นเงินทดสอบ ชำระผ่าน **Protected Operator** บน Mac และใช้เบราว์เซอร์เพื่อสร้างรายการ ดูสถานะ และทำงานตามสิทธิ์ของแต่ละบทบาท ผู้บรรยายสามารถแสดง Test QR โดยปิดบัง payload และใช้ QR เข้างานจากตั๋วแยกต่างหาก [Hosted Sandbox](hosted-sandbox-operator-runbook.md)

## เตรียมก่อนเริ่ม

1. ตรวจ [Readiness](https://eventhub-zero-demo.onrender.com/api/health/ready) เพื่อยืนยัน `database: connected`, `schema: ready`, `runtime: ready`, `reservation: healthy`, `paymentRecovery: healthy` และ `hostedSandbox: enabled` เปิดหน้าเดียวตอนเริ่มเพื่อให้ Render ตื่นหากพักบริการอยู่
2. ตกลงช่วงรันและระบุอีเวนต์ บัญชี และบูธสำหรับการสาธิตกับ Owner ก่อนสร้างรายการบน Hosted Demo ใช้ Chrome คนละ profile เมื่อสลับ Visitor, Vendor และ Organizer หรือออกจากระบบก่อนเปลี่ยนบทบาท
3. ตรวจว่าขายตั๋วหรือรับจองบูธอยู่ บัญชี Visitor ยังไม่มีสิทธิ์ตั๋วหรือ Order ที่ค้างสำหรับอีเวนต์นั้น และ Vendor มีหมวดหมู่ที่อีเวนต์อนุญาต เลือกบูธที่แสดงว่าว่างและจองได้จริง ยืนยันราคาจากหน้าเว็บก่อนดำเนินการทุกครั้ง
4. บัญชี Owner Acceptance ของทั้งสามบทบาทอยู่ในไฟล์ private `~/EventHub-Private-Deployment/soft-glade-06808763/owner-manual-acceptance.json` ใช้ชุด Presentation แยกด้านล่างสำหรับการจองเพื่อสาธิต ส่วนการปฏิเสธ การคืนเงิน และการสาธิตวันปิดงานใช้รายการที่จัดแยกไว้สำหรับกรณีนั้น

### ชุด Presentation สำหรับซ้อมหลังได้รับอนุมัติ

| กรณี | บัญชีสังเคราะห์ | อีเวนต์และรายการ |
| --- | --- | --- |
| Visitor ชำระค่าตั๋วและรับตั๋ว | `eventhub-presentation-visitor-1@example.invalid` | `eventhub-presentation-courtyard-market` ID 7 ตลาดเย็นลานมหาวิทยาลัย เลือก **บัตรกิจกรรมจำลอง** ซึ่งราคาเมื่อ 7 ธ.ค. 2026 คือ 120 บาท |
| Vendor ชำระค่าบูธแล้วอนุมัติ | `eventhub-presentation-vendor-1@example.invalid` และ `eventhub-presentation-organizer-1@example.invalid` | อีเวนต์ ID 7 เลือกบูธว่างจาก A-1, A-2, B-1 หรือ B-2 ราคาที่กำหนด 350 บาท |
| Vendor ชำระค่าบูธแล้วปฏิเสธ/คืนเงิน | `eventhub-presentation-vendor-2@example.invalid` และ `eventhub-presentation-organizer-2@example.invalid` | `eventhub-presentation-campus-tastes` ID 8 ชิมรสจากครัวชุมชน ใช้ใบสมัครใหม่ของบูธว่าง ราคา 350 บาท |
| ทดสอบปล่อย reservation หมดอายุ | `eventhub-presentation-visitor-2@example.invalid` หรือบัญชีเทคนิคที่ Owner แยกไว้ | เลือกรายการอีกชุดที่ยังอยู่ในช่วงขาย ไม่ใช้ Order/ใบสมัครที่กำลังสาธิตการยืนยันหรือของ Owner Acceptance |

เมื่ออ่านข้อมูลจากเว็บวันที่ 7 ธ.ค. ทั้ง ID 7 และ 8 เป็น `PUBLISHED` มีบัตรเสียเงินที่ API ระบุว่าจองได้และมีบูธว่างงานละสี่บูธ เวลาปิดขายและรับจองตามข้อมูลปัจจุบันคือ 14 ธ.ค. และ 16 ธ.ค. 2026 เวลา 16:18 น. ตามลำดับ ตรวจซ้ำก่อนสาธิตและปรับคู่มือตามชุดที่ Owner อนุมัติหลังการนำเข้าข้อมูลต้นฉบับ บัญชี Presentation ใช้หมวดหมู่ Vendor ประจำชุด ไม่อิงจากชื่อหมวดหมู่ Event ที่แสดงใน Homepage. [แหล่งข้อมูลชุด Presentation](presentation-dataset.md)

รหัสผ่านของบัญชี Presentation สร้างจาก seed ที่เก็บในไฟล์ส่วนตัวบน Mac ใช้คำสั่งต่อไปนี้เพื่อคัดลอกรหัสผ่านของบัญชีที่ระบุไปยัง clipboard แล้ววางในช่องรหัสผ่านของเบราว์เซอร์ เปลี่ยน `DEMO_EMAIL` ให้ตรงกับบัญชีที่จะใช้ในแต่ละครั้ง สูตรนี้ตรงกับ provisioner เดิม. [Presentation provisioner](../backend/integration/presentation-fixtures.js)

```bash
PRIVATE_DIR="$HOME/EventHub-Private-Deployment/soft-glade-06808763"
DEMO_EMAIL='eventhub-presentation-visitor-1@example.invalid'
node --env-file="$PRIVATE_DIR/presentation-rc11-operator.env" --input-type=module -e '
  import { createHmac } from "node:crypto";
  const email = process.argv[1];
  if (!/^[a-f0-9]{64}$/.test(process.env.PRESENTATION_SEED ?? "")) process.exit(1);
  process.stdout.write(createHmac("sha256", process.env.PRESENTATION_SEED).update(email).digest("base64url"));
' "$DEMO_EMAIL" | pbcopy
```

บัญชีเทคนิคเดิมเก็บรหัสผ่านแยกที่ `owner-fixtures.env` ใช้เฉพาะเมื่อ Owner มอบหมายอีเวนต์และบทบาทเทคนิคนั้น ทั้งสองชุดอยู่นอก Git

## Visitor จากการซื้อถึงตั๋ว

1. เข้า Visitor → **การซื้อ** ใน RC1.1 เมนูนี้เปิดรายการอีเวนต์ที่ `/events?intent=purchase` และใช้หน้ารายการเดียวกับการค้นหา เลือกการ์ดอีเวนต์ที่เปิดขาย แล้วไปส่วน **ตั๋วเข้าร่วมงาน → เลือกประเภทตั๋ว** บน RC1.2 หลังได้รับอนุมัติให้ deploy ให้ใช้ปุ่ม **เลือกบัตร** ในโหมด **การซื้อบัตร** เพื่อเปิดหน้าตั๋วเดิมได้โดยตรง หากต้องทดสอบ flow โดยตรง เปิด [ตลาดเย็นลานมหาวิทยาลัย](https://eventhub-zero-demo.onrender.com/events/eventhub-presentation-courtyard-market)
2. เลือก **บัตรกิจกรรมจำลอง** ที่มีราคาและยังเปิดขาย ราคารวมปรากฏในสรุป กด **ยืนยันการสั่งซื้อ** ระบบสร้างหรือกู้ Order เดิมแล้วเปิด **รายละเอียดคำสั่งซื้อ** ที่ `/orders/<orderId>` จด Order ID สำหรับตรวจรายการหรือขอคืนเงินภายหลัง
3. ตรวจ **ยอดรวม** และ **เวลาที่เหลือสำหรับชำระเงิน** ที่มาจาก deadline ของ Order กด **เริ่มชำระเงิน Sandbox** อ่านเลข **รายการชำระ PAY-SBX-…** ราคา และเวลาอายุ Test QR ใช้เลขรายการชำระกับ Operator ขณะการถือสิทธิ์และ QR ยังใช้ได้
4. หลัง Operator ได้ผลรับ capture รอให้หน้าเว็บอัปเดต หรือกด **ตรวจสอบสถานะการชำระ** จนเห็น **คำสั่งซื้อได้รับการยืนยันแล้ว** เทียบกับ Payment `PAID` และ Order `CONFIRMED` กด **ดูตั๋วของฉัน → ดูรายละเอียดตั๋ว** ของรายการนั้นและตรวจว่าได้ตั๋ว `ACTIVE` หนึ่งใบพร้อม QR เข้างานเมื่อสิทธิ์ยังใช้ได้
5. เปิด **ประวัติการสั่งซื้อ → ดูรายละเอียด** และเปิดกระดิ่ง **การแจ้งเตือน → ดูรายการที่เกี่ยวข้อง** เพื่อเทียบ Order, ยอดที่ชำระ และการแจ้งเตือนการยืนยัน Sandbox ใช้สถานะ Order หลัง worker ทำงานเป็นหลัก
6. หากการสร้าง Order ขาดการตอบกลับ ให้กลับหน้าเลือกตั๋วแล้วกด **ตรวจสอบผลการจองเดิม** หรือเปิดประวัติของอีเวนต์นั้น หากเริ่ม Payment แล้วขาดการตอบกลับ ให้กด **ตรวจสอบคำขอชำระเดิม** ใน Order เดิม ใช้ deadline เดิมเสมอ หากเฉพาะ QR หมดอายุและยังถือสิทธิ์อยู่ ใช้ **ขอ Test QR ใหม่** เมื่อระบบแสดงปุ่ม หากถือสิทธิ์หมดแล้ว คาดหวัง `EXPIRED` โดยไม่มีตั๋วใหม่ จองใหม่ได้เมื่อสิทธิ์และช่วงขายยังรองรับ

## Vendor จากจองบูธถึง Organizer review

1. เข้า Vendor → **ค้นหางาน** ติ๊ก **เฉพาะงานที่ฉันจองได้** แล้วกด **ค้นหา** เปิด **ดูรายละเอียดและเลือกจองบูธ** ของอีเวนต์ที่ตรงกับหมวดหมู่ของร้านค้า
2. ในส่วน **เลือกบูธสำหรับร้านค้า** กด **เลือกบูธนี้** สำหรับบูธที่ว่าง กรอกข้อความประกอบถ้าต้องการ แล้วกด **ส่งใบสมัครและถือบูธ** เมื่อระบบสร้างใบสมัคร จะเห็น `PENDING_PAYMENT`, **ยอดที่บันทึกเมื่อจอง**, เวลาเหลือ และบูธ `PAYMENT_HOLD` ในฝั่ง Organizer ณ เวลานั้น Organizer เปิดดูใบสมัครได้ ส่วนปุ่มตัดสินจะแสดงหลังผ่านการตรวจชำระเงิน
3. ที่หน้า **การจองบูธ** กด **ดูการชำระเงินค่าบูธ** แล้วกด **เริ่มชำระเงิน Sandbox** ที่ `/vendors/<profileId>/payment?applicationId=<id>` อ่านเลข `PAY-SBX-…` และยอด snapshot จากหน้าจอ ให้ Operator capture ภายใน deadline ของรายการ
4. กลับหน้าชำระเงินแล้วตรวจ **ชำระค่าบูธผ่านระบบ Sandbox สำเร็จแล้ว กรุณารอ Organizer ตรวจสอบใบสมัคร** ใบสมัครเป็น `PAID_PENDING_REVIEW` และบูธที่ผูกกับใบสมัครเป็น `RESERVED_PENDING_REVIEW` เทียบเลขใบสมัครกับบูธก่อน Organizer ตัดสิน
5. เข้า Organizer เจ้าของงาน → **งานของฉัน** → เปิดงาน → เมนู **ร้านที่สมัคร** → **ดูรายละเอียดใบสมัคร** เมื่อตรวจยอดและบูธถูกต้อง กด **อนุมัติ → ยืนยัน** ใบสมัครจะเป็น `CONFIRMED` และบูธ `RESERVED` ด้าน Vendor เปิด **ดูประวัติการจองบูธ** และ **การแจ้งเตือน** เพื่อตรวจผล
6. สำหรับใบสมัครขั้นทดสอบแยก กด **ปฏิเสธ** กรอก **เหตุผลที่ปฏิเสธ** แล้วกด **ยืนยัน** ใบสมัครจะเป็น `REJECTED` และบูธอยู่ใน `REFUND_HOLD` จนกว่าจะยืนยันการคืนเงิน ใช้เลข refund จาก **รายการคืนเงิน** ของ Organizer หรือจากหน้าชำระเงินของ Vendor ส่งให้ Operator เมื่อเสร็จให้เทียบ `COMPLETED`, สถานะบูธที่กลับไปจองได้ตามกติกา และการแจ้งเตือนของ Vendor
7. ในกรณีปล่อยหมดเวลา ให้รอดู `PAYMENT_EXPIRED` และ worker ปล่อยบูธที่ผูกกับใบสมัครเดิม หากส่งใบสมัครแล้วไม่แน่ใจว่าบันทึกสำเร็จ ให้ใช้ **ตรวจสอบผลการจองเดิม** หรือประวัติการจองก่อนลองใหม่

## Protected Operator บน Mac

รันจากโฟลเดอร์ repo ด้วยไฟล์ private สามไฟล์ของ Operator ผู้ได้รับอนุญาต ตัว CLI ผูกคำสั่งกับ manifest และ SQL role ที่กำหนด ระบบลงลายเซ็นทั้งคำสั่ง inbox และ provider event ตามขั้นตอนเดิม [CLI Hosted](../backend/scripts/hosted-operator.js) · [Protocol](../backend/src/hosted-demo/protocol.js)

```bash
PRIVATE_DIR="$HOME/EventHub-Private-Deployment/soft-glade-06808763"
demo_op() {
  node --env-file="$PRIVATE_DIR/identity-manifest.env" \
    --env-file="$PRIVATE_DIR/operator-database.env" \
    --env-file="$PRIVATE_DIR/operator-signing.env" \
    backend/scripts/hosted-operator.js "$@"
}

# ใส่เลข PAY-SBX-… ที่แสดงในรายการชำระของผู้จอง
read -r PAYMENT_NUMBER
demo_op submit inspect-payment "$PAYMENT_NUMBER"
# ใส่ id จาก JSON ของคำสั่ง inspect และรอผล
read -r INSPECT_UUID
demo_op status "$INSPECT_UUID"
# capture ต้องอ้างถึง Payment, จำนวน satang และสถานะที่ตรวจแล้ว
CAPTURE_UUID="$(uuidgen | tr '[:upper:]' '[:lower:]')"
demo_op submit capture "$PAYMENT_NUMBER" "$CAPTURE_UUID"
demo_op status "$CAPTURE_UUID"
```

`inspect-payment` คืน `paymentId`, สถานะ Payment, สถานะ provider, `amountSatang` และ `currency` ตัวอย่าง 120 บาทคือ 12000 satang เมื่อคำสั่งยัง `QUEUED` ให้ตรวจ UUID เดิม เมื่อผล capture ระบุ `ACCEPTED_FOR_RECOVERY` แปลว่า worker รับ provider event แล้ว ให้อ่าน Payment และ Order/ใบสมัครบนเว็บเพื่อยืนยันผลที่บันทึกแล้ว กรณีขาดการตอบกลับให้ตรวจ `status` ก่อน หากยังไม่พบคำสั่ง ใช้ `submit` ซ้ำด้วย **UUID เดิมและอาร์กิวเมนต์เดิม**.

### คืนเงิน

- Vendor ที่ถูก Organizer ปฏิเสธมี refund จากขั้นตอนปฏิเสธเอง ใช้ `sbx_rf_…` ของใบสมัครนั้น
- การคืนตั๋วใช้ Order ทดสอบที่ชำระแล้วและยังไม่เช็กอิน ภายใต้ขอบเขตที่ Owner อนุมัติ ส่ง `demo_op submit request-refund "$ORDER_ID"` แล้วใช้ `demo_op status "$COMMAND_UUID"` ดู `refundReference` หากได้ `USED_TICKET_RECONCILIATION` ให้หยุดกรณีนี้และตรวจรายการกับ Operator
- ตรวจ refund ผ่าน `inspect-refund` แยกคำสั่งตามเดิม รอให้สถานะเป็น `PROCESSING` แล้วสั่ง `complete-refund`. ตัวอย่างใช้ค่า `REFUND_REF` ที่ตรวจแล้ว

```bash
demo_op submit inspect-refund "$REFUND_REF"
demo_op status "$INSPECT_REFUND_UUID"
demo_op submit complete-refund "$REFUND_REF"
demo_op status "$COMPLETE_REFUND_UUID"
```

ตรวจสถานะ `COMPLETED` อีกครั้งด้วย `inspect-refund` และเทียบใบสมัคร/บูธ หรือ Order `REFUNDED` และสิทธิ์ตั๋วที่ปิดตามผลจริง ทั้งหมดเป็นเงินจำลอง

### ยอดจ่ายสำหรับงานที่เข้าเกณฑ์

จัดอีเวนต์เทคนิคแยกที่สิ้นสุดจริง สถานะ `COMPLETED` มี capture ที่ตรวจสอบได้และยังไม่จัดสรร และเคลียร์การอนุมัติค้าง การจอง คืนเงิน และรายการที่ต้อง reconcile แล้ว ผู้จัดเปิด **การชำระเงิน → สรุปการเงิน / รายการชำระเงิน / รายการคืนเงิน / ยอดจ่ายให้ผู้จัดงาน** และ **Analytics** ในงานที่ได้รับมอบหมายเพื่อดูยอดที่บันทึกจริง ส่วนการสั่งสร้างและยืนยันยอดจ่ายอยู่กับ Operator

1. Operator ใช้ `demo_op submit preview-settlement "$COMPLETED_EVENT_ID"` และตรวจ UUID ดู blockers, ยอดที่จัดสรรได้ และข้อมูลที่ตรวจสอบแล้ว
2. เมื่อเข้าเกณฑ์ ใช้ `demo_op submit create-settlement "$COMPLETED_EVENT_ID"` แล้วอ่าน `payoutReference` จากผลคำสั่ง ถ้าผลเป็น `NO_TRANSFER` ให้จบกรณีโดยแสดงผลนั้น
3. สำหรับ `sbx_po_…` ให้ใช้ `demo_op submit inspect-payout "$PAYOUT_REF"` รอ `PROCESSING` แล้วใช้ `demo_op submit complete-payout "$PAYOUT_REF"` และตรวจ UUID ของแต่ละคำสั่ง หลัง worker ยืนยัน ตรวจ `PAID`, ยอดสุทธิ และจำนวน capture allocations ในหน้ารายละเอียดยอดจ่าย
4. อีเวนต์ Presentation ที่ยังจัดไม่จบใช้สาธิตการชำระและการตรวจใบสมัคร ค่า eligible settlement จะแสดงตามเวลาปิดงานและสถานะจริง ทวน structured payout จากอีเวนต์เทคนิคที่เสร็จแล้วได้ระหว่างรอชุดสาธิตที่ได้รับอนุมัติ [หลักฐานสถานะการจ่าย](agent-progress.md#m8-coordinated-rc1-correction-and-credential-rotation)

## เมื่อการสาธิตสะดุด

| สิ่งที่พบ | ตรวจและดำเนินการ |
| --- | --- |
| เปิดเว็บช้าหลังพัก | ตรวจ Readiness หนึ่งครั้งจากเบราว์เซอร์ RC1.1 เคยกลับมา Ready ใน 23.34 วินาทีหลังตรวจพบ natural idle คำสั่งที่บันทึกแล้วอยู่ใน inbox ให้ตรวจจาก Mac ด้วย UUID เดิม |
| ไม่มีปุ่มเริ่มชำระ | ตรวจ Readiness, บทบาท, รายการเดิม, ยอดที่มากกว่าศูนย์, สถานะ pending, deadline และว่าอีเวนต์ยังเปิดอยู่ ตั๋วฟรีออกตั๋วทันทีเมื่อจองสำเร็จ |
| ยังเห็นหน้า Pending หลังสั่ง capture | ตรวจคำสั่งและ deadline กด **ตรวจสอบสถานะการชำระ** จนเห็นผลธุรกิจจริง หากใกล้หมดเวลาหรือหมดเวลา ให้ Operator อ่านสถานะเดิมก่อนเลือกวิธีต่อ |
| `RECONCILIATION_REQUIRED` หรือคำสั่งหมดอายุ | หยุดที่รายการนั้น ตรวจสถานะ provider และรายการในเว็บ เก็บ UUID ให้ Operator ตรวจ คำสั่ง valid 5 นาที ติดต่อ Owner ก่อนออกคำสั่งใหม่หากผลไม่ชัดเจน |
| Vendor ไม่เห็นงาน | เทียบหมวดหมู่ร้านค้า สิทธิ์ของงาน ช่วงเวลาจอง สถานะบูธ และใบสมัครเดิม แล้วเลือกงานที่บัญชีมีสิทธิ์ตามข้อมูลจริง |
| Organizer เปิดงานหรือใบสมัครไม่ได้ | ตรวจว่าบัญชี Organizer ได้รับมอบหมายงานจริง ใบสมัคร `PENDING_PAYMENT` ยังไม่มีสิทธิ์อนุมัติหรือปฏิเสธ |

## หลักฐานและขั้นตอนที่รอ Owner

Readiness ของ RC1.1 บน Hosted Demo รายงานว่า Sandbox เปิดและ worker ทั้งสองพร้อมทำงาน การตรวจนี้ใช้เฉพาะการอ่านสถานะของโฮสต์และ inventory สาธารณะ หน้า Visitor checkout และ Vendor payment ที่ศึกษาเชื่อมต่อ API จริงแล้ว จุดที่ซ่อนเส้นทางจากผู้สาธิตคือเมนู **การซื้อ** ที่ยังใช้หน้าค้นหาทั่วไปของ RC1.1 และหน้าชำระค่าบูธที่เปิดหลังสร้างใบสมัครแล้ว การสาธิตต้องนัด Operator ที่เข้าถึง private files และกำหนดรายการทดสอบก่อนเปลี่ยนสถานะบน Hosted Demo.

วันที่ 7 ธ.ค. 2026 ทดสอบบน Chrome กับ PostgreSQL แยกที่ใช้ migrations ปัจจุบันครบ 8 รายการ ชุด `m5-browser` ผ่าน 8 กลุ่ม ครอบคลุม Visitor checkout และตั๋วหลัง capture, Vendor จองและชำระบูธ, QR หมดอายุ, กู้คำขอเดิม และการป้องกันคำสั่งจากผู้ใช้ผิดบัญชี ชุด `m6-browser` ผ่าน 13 กลุ่ม ครอบคลุม Organizer approve/reject, refund, booth release, settlement/payout และการบังคับ ownership ชุดนี้ใช้ Operator ในโหมดทดสอบบน loopback ส่วน Protected Operator บน Hosted Demo ใช้คำสั่ง inbox ที่ระบุในคู่มือ หลักฐานการตรวจรับร่วมกับ Owner บนเว็บจริงยังเปิดอยู่.

ใช้ [Owner Manual Acceptance](owner-manual-acceptance.md) สำหรับกล้องจริงและการตรวจรับบนอุปกรณ์จริง จด Event/Order/Application ID ที่เป็น fixture, เวลา, ขั้นตอน, สถานะก่อน/หลัง และผลตรวจ พร้อมปิดบังค่า QR, admission token, auth token, SMTP และ Operator secrets ในภาพหรือรายงาน.
