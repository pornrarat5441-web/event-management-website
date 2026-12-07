# EventHub Design System
Version: 1.0

Design System — สี ฟอนต์ ปุ่ม การ์ด เป็นมาตรฐานเดียวกันทั้งเว็บ
Layout — Visitor ใช้ Navbar ส่วน Vendor/Organizer ใช้ Dashboard Sidebar ได้
Pages — แต่ละ Role มีเนื้อหา เมนู และสิทธิ์การใช้งานต่างกัน

<!-- กำหนด Theme ใน CSS — ให้ Tailwind ใช้ค่ากลางเหมือนกัน
-สร้าง UI Components ที่ใช้ซ้ำ — Button, Input, Card, Badge, Navbar, Sidebar
-ทำหน้าตัวอย่างของทั้ง 3 Roles — ตรวจว่าภาษาออกแบบเดียวกันใช้ได้กับ Visitor, Vendor, Organizer
-Freeze v1.0 แล้วจึงแบ่งงานทำหลายหน้า — การเปลี่ยนค่ากลางภายหลังให้ตกลงร่วมกันผ่าน Git Pull Request -->

## Colors
<!-- Primary: #4F46E5
Background: #F8FAFC
Text: #0F172A
Success: #16A34A
Warning: #D97706
Danger: #DC2626 -->

## Typography
<!-- Font: Prompt
Page Title: 28px
Section Title: 20px
Body: 16px
Small: 14px -->

## Buttons
<!-- Height: 40px
Border Radius: 8px
Variants: Primary, Secondary, Outline, Danger -->

## Cards
<!-- Border Radius: 12px
Padding: 24px -->

## Spacing
<!-- 4px, 8px, 12px, 16px, 24px, 32px -->

## Layouts
<!-- Visitor: Public Navbar
Vendor: Dashboard Sidebar
Organizer: Dashboard Sidebar -->

# EventHub Design System

## Design Direction

- Preserve the existing visual identity.
- Preserve existing layouts and navigation.
- Use existing Tailwind CSS utilities and components.
- Maintain consistent typography, colors and spacing.
- Reuse existing buttons, forms, cards and status badges.
- Support desktop, tablet and mobile layouts.
- Include loading, empty, error and success states.
- Maintain accessibility and readable contrast.

## Implementation Priority

Functional correctness takes priority over visual
redesign.

Do not redesign the entire application.

Inspect existing pages, theme.css, shared components,
and styles before making visual changes.

Only improve UI consistency, usability, responsiveness,
and accessibility where necessary.

Do not introduce unnecessary animation libraries,
UI frameworks, or dependencies.