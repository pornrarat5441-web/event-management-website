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
  =
500 Internal Server Error
  = Backend พัง

## General Rules
- Base URL
- JSON format
- Authentication
- Error format
- Date format

## Authentication
- Register
- Login
- Logout
- Me

## Events
- Get events
- Get event
- Create event
- Update event
- Publish event

## Booths
- Get booths
- Create booth
- Update booth

## Vendor Applications
- Apply
- List applications
- Approve
- Reject

## Vendor / Products
- Vendor profile
- Products

## Ticket Types
- Create ticket type
- Get ticket types

## Ticket Orders
- Create order
- Get my orders

## Tickets
- My tickets
- Ticket detail
- Check-in

## Payments
- Create payment
- Payment status

## Favorites
- Save event
- Remove event

## Analytics
- Event statistics