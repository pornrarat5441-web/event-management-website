EVENT-MANAGEMENT-WEBASITE API Contract

## Description 
version1.0
base URL : /api

## General Rules
1.1 Data Format
Content-Type: application/json

1.2 Authentication
-Log in ใช้
-Sign up ใช้

1.3 User Roles
-Visitor
-Vendor
-Organizer
Guest คือ User ที่ไม่ได้อยู่ใน Database ยังไม่ได้ Log in

1.4 Date Format
ใช้ ISO 8601
ตัวอย่าง:
2027-03-12T10:00:00

1.5 Money Format
จำนวนเงินใช้ Number 
{
  "price": 5000.00
}
หน่วยเป็นบาท

## Standard Success Response
API ที่ดึงข้อมูลเดี่ยว:

API ที่ดึงหลายรายการ:

## Standard Error Response
ทุก Error ใช้ api รูปแบบเดียวกัน
{
  "timestamp": "2026-10-26T10:30:00",
  "status": 404,
  "error": "EVENT_NOT_FOUND",
  "message": "Event not found",
  "path": "/api/events/999"
}

Common Status Codes:
200 OK
  = สำเร็จ
201 Created
  = สร้างข้อมูลใหม่สำเร็จ
204 No Content
  = สำเร็จแต่ไม่มีข้อมูลตอบกลับ
400 Bad Request
  = Request ผิด
401 Unauthorized
  = ยังไม่ได้ Login
403 Forbidden
  = Login แล้ว แต่ไม่มีสิทธิ์
404 Not Found
  = หา Resource ไม่เจอ
409 Conflict
  = ข้อมูลชนกัน เช่น สมัครบูธซ้ำ
422 Unprocessable Entity
  = ข้อมูลข้างในผิดเงื่อนไขของระบบ
500 Internal Server Error
  = Backend พัง

## General Rules
- Base URL
- JSON format
- Authentication
- Error format
- Date format

## Authentication
  #Register
  Plublic: Visitor และ Vendor เท่านั้น 
  -Visitor: POST /api/auth/register/visitor
              Authentication: Not required
              {
                "email": "amy@example.com",
                "password": "StrongPassword123!",
                "firstName": "Sasikan",
                "lastName": "Annnaua",
                "phone": "0812345678"
              }
              Success: 201 Created
              {
                "data": {
                  "userId": 101,
                  "email": "amy@example.com",
                  "role": "VISITOR",
                  "accountStatus": "PENDING_EMAIL"
                }
              }
              Errors: 400 INVALID_REQUEST
                      409 EMAIL_ALREADY_EXISTS
  -Vendor: POST /api/auth/register/vendor
  -Organizer: กรอกแบบฟอร์ม Footer เว็บไซต์ หรือ Contact Admin ผ่านอีเมล หรือโทร
    POST /api/admin/organizers
    Backend: สร้าง users
    role = ORGANIZER
    account_status = ACTIVE
    สร้าง organizer_profiles
*****  (Temporary Password?????)

  #Login
    POST /api/auth/login
    Request:
    {
    "email": "amy@example.com",
    "password": "StrongPassword123!"
    }
    Success
    {
      "data": {
        "accessToken": "ACCESS_TOKEN",
        "refreshToken": "REFRESH_TOKEN",
        "user": {
          "id": 101,
          "firstName": "Sasikan",
          "lastName": "Ainnual",
          "role": "VISITOR"
        }
      }
    }
    Errors
    401 INVALID_EMAIL_OR_PASSWORD
    403 ACCOUNT_NOT_ACTIVE

  #Get Current User

  #Logout
    POST /api/auth/logout
    Success:
    204 No Content

## Events
  #Get events
  GET /api/events
  Error
  404 EVENT_NOT_FOUND

## Booths
  #Get booths information
  โหลดข้อมูลใน entity booths เช่น แผนผังงาน สถานะการจองของบูธ ข้อมูลบูธต่าง ๆ
  GET /booths
  
  #Create booths
  1. สร้าง booth zones ก่อน
  POST/ booth zones
  2. สร้าง booth type
  POST/ booth type
  3. สร้าง booth ที่มีส่วนประกอบของ booth type, zones
  POST /booths

  #Update booth
  อัพเดทชื่อ ข้อมูล เจ้าของบูธ สถานะการเป็นเจ้าของ
  PATCH/ booths/ id: -> แก้ไข held_by_application_id, booth_name, status

## Vendor Applications
  #Vendor Apply
  1. ตรวจสอบว่าบูธไหนว่างบ้าง
  GET/ booths/ ดึง status ออกมา
  2. เลือกบูธที่ต้องการ และส่งคำขอการจองบูธ
  POST/ vendor-applications
  3. ทำการจ่ายเงินไปก่อน
  POST/ payments
  POST/ notifications
  POST/ payout_items

  #List applications for admin to approve of reject
  GET/ vendor-application

  #Admin reject
  1. admin กด reject
  PATCH/ vendor-applications/ :id -> status เปลี่ยนเป็น reject, เพิ่ม reject reason, 
  2. แจ้งเตือนการ reject ที่ notifications
  POST/ notifications เอา status: reject, reject reason มา แล้วตอนทำก็ใช้สะพานเชื่อม . เอา
  3. refund เงิน
  POST/ payments/ :id/ refunds
  POST/ notifications ว่ารีฟันด์แล้ว


  #Admin approve
  1. admin กด approve
  PATCH/ vendor-applications/ :id -> status เปลี่ยนเป็น approve
  2. booth owner update
  PATCH/ booths/ :id -> เปลี่ยนชื่อบุธและชื่อเจ้าของบูธ และ status ว่าถูกจองแล้ว
  3. POST/ notifications เอา status: approve มา ทำเป็นแจ้งเตือน

## Vendor / Products
  #Vendor profile โหลดแสดง profile ของ vendor
  GET/ vendor_profile

  #Products แสดง product ของ vendor นั้นๆ
  GET/ vendor_profile/ id:/ vendor_products

  #vendor add product
  POST/ vendor_products

  #vendor delete product
  DELETE/ vendor_products/ :id

  #hide vendor product
  PATCH/ vendor_products/ :id -> เปลี่ยนสถานะเป็นปิด หรือซ่อน ไม่วางขาย

## Ticket Types
  #Create ticket type
  POST/ ticket_types

  #delte ticket type
  DELETE/ ticket_types/ :id

  #Get ticket types สำหรับการเลือกประเภทตั๋วของ visitor
  GET/ ticket_types

## Ticket Orders
  #Create order
  1. visitor กดเลือกประเภทตั๋ว และมันจะเป็นการสร้าง order ticket
  POST/ ticket_orders
  2. สรุปยอดส่งให้ ticket_order_items
  POST/ ticket_orders_item
  3. visitor ชำระเงิน แล้วอัพเดทจำนวนยอดคงเหลือของตั๋ว
  POST/ payments
  POST/ notifications
  POST/ payout_items

  PATCH/ ticket_order_items/ :id/ ticket_types เปลี่ยนแปลงจำนวนยอดคงเหลือของตั๋วประเภทนั้นๆ
  4. ticket ที่ซื้อแล้วถูกส่งไปที่ my ticket
  GET/ users/ :id / tickets

  #Get my orders
  GET/ ticket_orders/ id:

## Tickets
  #My tickets
  GET/ users/ :id/ tickets

  #Check-in
  เปิด my ticket ให้พนักงานสแกนเข้างาน แล้ว check_in_at จะถูก timestamp
  GET/ user/ :id/ tickets
  GET/ tickets/ :id
  PATCH/ tickets/ :id/ check-in -> เปลี่ยน timestamp เป็นแวลาที่ถูกสแกน qr

## Payments
  #Create payment
  POST/ payments4

  #Payment status
  1. สร้าง payment พร้อมกับ qr ให้สแกนจ่ายตัง โดยสถานะการจ่ายตอนนี้จะยังเป็น Pending อยู่
  POST/ payments
  2. หลังจากเงินเข้า organizer สถานะการจ่ายจะถูกเปลี่ยนเป็น Paid (จริงๆอันนี้ต้องเรียนระบบให้เช็คใน backend อีกทีว่าเงินเข้าจริงไหม แล้วค่อยส่งสถานะกลับไป)
  PATCH/ payments/ :id -> status = paid

## Favorites
  #Save event
  POST/ favorites

  #Remove favorites event
  DELETE/ favorites/ :id

## Analytics
  #Event statistics
  GET/ vendor_applications
  GET/ booths
  GET/ payments
  GET/ ticket_order_items
  GET/ refunds
  GET/ payouts
  GET/ events

