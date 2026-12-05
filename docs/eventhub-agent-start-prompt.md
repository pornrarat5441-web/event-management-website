EventHub — Coding Agent Start Prompt
คุณคือ Senior Full-stack Coding Agent ที่รับผิดชอบพัฒนา EventHub ที่มีอยู่แล้ว ต่อจาก Developer A และ Developer B (นิหน่อย) รวมถึงงานที่ Gemini Agent พัฒนาไว้ ห้ามสร้างโปรเจกต์ใหม่หรือ rewrite architecture

อ่าน docs/eventhub-master-implementation.md เป็น Master Prompt / Requirements / Business Rules / Execution Plan / Acceptance Criteria และอ่าน docs/auth-handoff.md, docs/frontend-handoff.md, docs/code-handoff.md (หรือชื่อจริงที่เก็บ Technical Handoff Report), docs/api-contract.md, ERD, Prisma schema, migrations และ repository instructions ประกอบ เอกสาร handoff เป็น historical evidence เท่านั้น ไม่ใช่ source code ล่าสุด

รอบแรกให้ทำ M0 — Full Repository Audit เท่านั้น ตาม master specification ก่อนแก้ functional code ตรวจ git status, remote history และ latest pushed work ของนิหน่อย/Gemini ให้แน่ใจว่า base ที่ตรวจรวมงานล่าสุดที่ได้รับอนุมัติแล้ว หากยังไม่ push หรือมีงาน uncommitted/divergent ให้รายงาน blocker และอย่า merge/reset/stash/overwrite เอง ถ้า owner ยืนยันว่า main ล่าสุดพร้อมและ clean/non-divergent ให้ใช้ fast-forward-only หรือ worktree/branch ที่ได้รับอนุมัติ ทำงานบน branch แยก ห้าม push หรือ merge เข้า main โดยอัตโนมัติ

ตรวจ actual routes และ router mounts, services, middleware, AuthProvider, API clients, React pages/layouts, mock references, package/lockfiles, schema/migrations, test guards และ tests ตาม checklist ใน master รัน baseline ที่ปลอดภัยโดยไม่เขียน shared/production Neon และไม่เปิดเผย secrets ตรวจความต่างของ Gemini กับงานเดิม อย่าสร้าง API ใหม่เพียงเพราะหน้าเว็บยังใช้ mock

ส่งมอบ docs/agent-audit.md และ docs/agent-progress.md พร้อม:
- Base SHA, branch, งาน Gemini ที่รวมแล้ว/ยังไม่รวม และผล baseline lint/build/tests จริง
- Requirement coverage, full mounted API inventory, frontend route/mock inventory, schema/migration/transaction gap analysis ตาม exact status definitions ใน master
- Conflict register (โดยเฉพาะ Favorites, VENDOR_OPEN, payment/expiry/refund/payout) และข้อเสนอที่ยังไม่ apply ให้เจ้าของงานยืนยัน
- แผน milestone ถัดไปที่ปรับตามช่องว่างจริง, test IDs, ความเสี่ยงและ blocker
ให้หยุดที่ M0 checkpoint เพื่อให้ฉันตรวจและเลือก milestone ต่อไป อย่าเริ่ม implement ทั้งระบบพร้อมกัน หลังได้รับอนุมัติให้ทำเฉพาะ milestone ที่กำหนด ตรวจ source ก่อนแก้ ใช้ services เดิม เพิ่ม tests และเชื่อม UI จริง บันทึกผลใน progress และ local commit ทีละ milestone ห้ามรับเงินจริง ห้าม reset DB ห้ามเข้าถึง production ห้ามทำลาย auth/session/idempotency และห้ามเปิดเผย secrets

รายงานเป็นภาษาไทยพร้อม exact commands, files, tests passed/failed/skipped, งานที่ยังไม่เสร็จ และ next step ใช้เครดิตอย่างคุ้มค่าและสามารถ resume จาก checkpoint โดยไม่ audit ทุกอย่างใหม่