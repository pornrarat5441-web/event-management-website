import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';
import { waitFor } from './chrome-test-client.mjs';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { requestTicketRefund } from '../src/ticket-orders/ticket-refunds.service.js';
import { cancelEvent } from '../src/finance/event-cancellation.service.js';
import { writeNotification } from '../src/notifications/notifications.service.js';

export async function runSupportingBrowser({
    chrome, fixture, prisma, browserControls, go, text, route, click, button, field, login, logout, openWithinApp,
    pickTicket, runDirectory, browserPort, disabled,
}) {
    const { send, evaluate } = chrome;
    const test = createPublicVisitorFixtures(prisma, 'synthetic-unused-hash');
    const owner = await prisma.organizer_profiles.findUniqueOrThrow({ where: { id: fixture.paid.organizer_profile_id } });
    const free = await test.event(owner, { title: 'M7 บัตรเข้าชมทดสอบ', published_at: new Date() });
    const type = await test.ticketType(free, { name: 'M7 Free Admission' });
    let passed = 0;
    const pass = label => console.log(`PASS ${++passed} ${label}`);
    const ticketPage = event => `/organizer/event/details/tickets/${event.id}`;
    const eventDoors = event => prisma.events.update({ where: { id: event.id }, data: { start_at: new Date(Date.now() - 120_000) } });

    async function loginTab(role) {
        const tab = await chrome.tab(await chrome.context());
        await go(tab, '/login');
        await login(tab, role);
        await route(tab, role === 'vendor' ? '/vendor-search-event' : '/');
        return tab;
    }
    const buyer = await loginTab('visitor');
    const organizer = await loginTab('organizer');
    await openWithinApp(buyer, `/events/${free.slug}/tickets`);
    await pickTicket(buyer, type.name);
    await button(buyer, 'ยืนยันการจองตั๋วฟรี');
    await route(buyer, '/my-tickets');
    const ticket = await prisma.tickets.findFirstOrThrow({ where: { event_id: free.id } });
    await openWithinApp(buyer, `/my-tickets/${ticket.id}`);
    await text(buyer, 'QR Code สำหรับเข้างาน');
    const qrSvg = await evaluate(buyer, `Array.from(document.querySelectorAll('svg')).find(svg =>
        svg.querySelector('title')?.textContent.includes('QR Code สำหรับตรวจตั๋วเข้างาน'))?.outerHTML`);
    assert.ok(qrSvg, 'A rendered admission QR is available before start');
    await openWithinApp(organizer, ticketPage(free));

    async function input(tab, token) {
        await text(tab, 'รหัส QR เข้างาน');
        await field(tab, 'input[maxlength="80"]', token);
        await button(tab, 'เช็กอินด้วยรหัส');
    }

    await input(organizer, ticket.qr_token);
    await text(organizer, 'อีเวนต์ยังไม่เปิดเช็กอินหรือปิดเช็กอินแล้ว');
    await eventDoors(free);
    if (disabled) {
        await input(organizer, ticket.qr_token);
        await text(organizer, 'เช็กอินสำเร็จ');
        assert.equal(await prisma.payments.count({ where: { ticket_order_relation: { event_id: free.id } } }), 0);
        await openWithinApp(buyer, `/orders/${fixture.retryId}`);
        await text(buyer, 'การชำระเงินค่าตั๋วปิดอยู่');
        assert.ok(!await evaluate(buyer, "document.body.innerText.includes('เริ่มชำระเงิน Sandbox')"));
        pass('Free booking and admission work in Chrome while Sandbox payment remains disabled');
        console.log(`M7 disabled browser checks: ${passed} passed`);
        return;
    }
    pass('Free ticket QR is visible before start and the backend prevents early admission');

    await evaluate(organizer, `(() => {
        Object.defineProperty(window, 'BarcodeDetector', { value: undefined, configurable: true });
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 350;
            const ctx = canvas.getContext('2d');
            const image = new Image();
            image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
                ${JSON.stringify(qrSvg.includes('xmlns=') ? qrSvg : qrSvg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))});
            await image.decode();
            const stream = canvas.captureStream(12);
            window.m7CameraFixture = stream;
            const timer = setInterval(() => {
                if (stream.getTracks().every(track => track.readyState === 'ended')) { clearInterval(timer); return; }
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 350, 350); ctx.drawImage(image, 35, 35, 280, 280);
            }, 70);
            return stream;
        } });
    })()`);
    await button(organizer, 'เปิดกล้อง');
    await text(organizer, 'เช็กอินสำเร็จ');
    const used = await prisma.tickets.findUniqueOrThrow({ where: { id: ticket.id } });
    assert.equal(used.status, 'USED');
    await button(organizer, 'หยุดกล้อง');
    assert.ok(await evaluate(organizer, "window.m7CameraFixture.getTracks().every(track => track.readyState === 'ended')"));
    await button(organizer, 'เปิดกล้อง');
    await waitFor(() => evaluate(organizer, "window.m7CameraFixture.getTracks().some(track => track.readyState === 'live')"), 'new local camera stream');
    await openWithinApp(organizer, `/organizer/event/details/map/${free.id}`);
    await text(organizer, 'ยังไม่มีแผนผังสำหรับอีเวนต์นี้');
    assert.ok(await evaluate(organizer, "window.m7CameraFixture.getTracks().every(track => track.readyState === 'ended')"));
    await openWithinApp(organizer, ticketPage(free));
    pass('The real local QR decoder reads a rendered EventHub QR from a simulated camera stream and stops tracks');

    await evaluate(organizer, `Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true,
        value: async () => { throw new DOMException('fixture', 'NotAllowedError'); } })`);
    await button(organizer, 'เปิดกล้อง');
    await text(organizer, 'เบราว์เซอร์ยังไม่ได้อนุญาตกล้อง');
    await input(organizer, ticket.qr_token);
    await text(organizer, 'ตั๋วนี้เช็กอินแล้ว');
    await text(organizer, 'เวลาเช็กอิน');
    assert.deepEqual((await prisma.tickets.findUniqueOrThrow({ where: { id: ticket.id } })).checked_in_at, used.checked_in_at);
    await evaluate(organizer, `Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true,
        value: async () => { throw new DOMException('fixture', 'NotFoundError'); } })`);
    await button(organizer, 'เปิดกล้อง');
    await text(organizer, 'เปิดกล้องไม่ได้');
    await input(organizer, ticket.qr_token);
    await text(organizer, 'ตั๋วนี้เช็กอินแล้ว');
    pass('Camera denial leaves manual entry usable and repeated scan shows the original admission');

    await field(organizer, 'input[name=q]', ticket.ticket_code);
    await field(organizer, 'select[name=admissionStatus]', 'USED');
    await button(organizer, 'ค้นหารายชื่อ');
    await text(organizer, 'ตรงกับตัวกรอง 1 รายการ');
    assert.ok(await evaluate(organizer, `document.querySelector('section[aria-label="รายชื่อผู้เข้างาน"] tbody').textContent.includes(${JSON.stringify(ticket.ticket_code)})`));
    assert.ok(!await evaluate(organizer, "document.querySelector('section[aria-label=\"รายชื่อผู้เข้างาน\"]').textContent.includes('@example.invalid')"));
    const attendeesPath = `/api/organizer/events/${free.id}/attendees?page=1`;
    await send('Page.reload', {}, organizer);
    await text(organizer, 'รายชื่อผู้เข้างาน');
    await text(organizer, ticket.ticket_code);
    assert.equal(browserControls.reads.get(attendeesPath), 200);
    pass('Attendee search returns the actual checked-in ticket with no attendee email');

    const simulator = createSandboxSimulator(prisma);
    async function pay(orderId) {
        await send('Page.bringToFront', {}, buyer);
        await openWithinApp(buyer, `/orders/${orderId}`);
        await button(buyer, 'เริ่มชำระเงิน Sandbox');
        const payment = await waitFor(() => prisma.payments.findFirst({ where: { ticket_order_id: BigInt(orderId) } }), 'persisted sandbox attempt');
        await simulator.recordPayment(payment.provider_reference, 'CAPTURED');
        await text(buyer, 'คำสั่งซื้อได้รับการยืนยันแล้ว');
        const ticketRow = await prisma.tickets.findFirstOrThrow({ where: { order_item_relation: { order_id: BigInt(orderId) } } });
        return { payment, ticket: ticketRow };
    }

    const paid = await pay(fixture.retryId);
    await eventDoors(fixture.retry);
    await openWithinApp(organizer, ticketPage(fixture.retry));
    browserControls.loseCheckInResponse = true;
    await input(organizer, paid.ticket.qr_token);
    await text(organizer, 'ยังยืนยันผลเช็กอินไม่ได้');
    await input(organizer, paid.ticket.qr_token);
    await text(organizer, 'ตั๋วนี้เช็กอินแล้ว');
    assert.equal((await prisma.tickets.findUniqueOrThrow({ where: { id: paid.ticket.id } })).status, 'USED');
    pass('Paid check-in commits once; a lost response is recovered by the authoritative already-used result');

    const suspended = await pay(fixture.lateId);
    assert.equal((await requestTicketRefund(prisma, BigInt(fixture.lateId), 'Browser suspension fixture')).outcome, 'REFUND');
    await eventDoors(fixture.late);
    await openWithinApp(organizer, ticketPage(fixture.late));
    await input(organizer, suspended.ticket.qr_token);
    await text(organizer, 'ตั๋วนี้ไม่สามารถใช้เข้างานได้');
    await cancelEvent(prisma, fixture.late.id, 'Browser cancellation fixture');
    await input(organizer, suspended.ticket.qr_token);
    await text(organizer, 'อีเวนต์ยังไม่เปิดเช็กอินหรือปิดเช็กอินแล้ว');
    pass('Legitimate refund suspension and cancelled event both block admission');

    const analyticsPath = event => `/organizer/event/details/analytics/${event.id}`;
    browserControls.failPath = `/api/organizer/events/${free.id}/analytics`;
    await openWithinApp(organizer, analyticsPath(free));
    await text(organizer, 'โหลดข้อมูลไม่สำเร็จ');
    assert.ok(!await evaluate(organizer, "document.body.innerText.includes('อัตราเช็กอิน')"));
    browserControls.failPath = null;
    await button(organizer, 'ลองอีกครั้ง');
    await text(organizer, 'สถิติรายวันตามเวลาไทย');
    await text(organizer, 'อัตราเช็กอิน');
    const report = await evaluate(organizer, "document.querySelector('section[aria-label=\"สถิติรายวัน\"] table')?.innerText");
    assert.ok(report?.includes('เช็กอิน'));
    const emptyEvent = await test.event(owner, { title: 'M7 Empty Analytics' });
    await openWithinApp(organizer, analyticsPath(emptyEvent));
    await text(organizer, 'ยังไม่มีรายการสำหรับแสดงสถิติรายวัน');
    await openWithinApp(organizer, `/organizer/event/details/map/${free.id}`);
    await text(organizer, 'ยังไม่มีแผนผังสำหรับอีเวนต์นี้');
    await text(organizer, 'ไม่พบบูธตามตัวกรอง');
    pass('Analytics shows actual data and Floor Plan offers the real empty inventory fallback');

    await send('Page.bringToFront', {}, buyer);
    await click(buyer, 'button[aria-label="การแจ้งเตือน"]');
    await text(buyer, 'ทำเครื่องหมายว่าอ่านแล้ว');
    await button(buyer, 'ยังไม่อ่าน');
    const visitorId = BigInt(fixture.visitorId);
    const nextNotice = await prisma.notifications.findFirstOrThrow({ where: { user_id: visitorId, is_read: false },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }] });
    const enteredPatch = Promise.withResolvers();
    const releasePatch = Promise.withResolvers();
    browserControls.deferredRead = { path: `/api/me/notifications/${nextNotice.id}`, method: 'PATCH',
        entered: enteredPatch.resolve, ready: releasePatch.promise };
    let patchEntered = false;
    enteredPatch.promise.then(() => { patchEntered = true; });
    try {
        await button(buyer, 'ทำเครื่องหมายว่าอ่านแล้ว');
        await waitFor(() => patchEntered, 'mark-read request reached the gateway');
        await button(buyer, 'ทั้งหมด');
    } finally {
        releasePatch.resolve();
        browserControls.deferredRead = null;
    }
    await waitFor(async () => (await prisma.notifications.findUniqueOrThrow({ where: { id: nextNotice.id } })).is_read,
        'real mark-read transition');
    await waitFor(() => evaluate(buyer, `Array.from(document.querySelectorAll('dialog[open] li')).some(row =>
        row.textContent.includes(${JSON.stringify(nextNotice.title)}) && !row.textContent.includes('ทำเครื่องหมายว่าอ่านแล้ว'))`),
    'read notice remains in the selected all-notifications list');
    await click(buyer, 'dialog[open] button.underline');
    const vendor = await loginTab('vendor');
    await click(vendor, 'button[aria-label="การแจ้งเตือน"]');
    await text(vendor, 'ไม่มีการแจ้งเตือนในหน้านี้');
    await prisma.$transaction(async tx => writeNotification(tx, 'm7:browser:organizer:notice', {
        user_id: owner.user_id, type: 'EVENT', title: 'M7 Organizer fixture notification', message: 'Synthetic operator verification',
        related_event_id: free.id,
    }));
    await click(organizer, 'button[aria-label="การแจ้งเตือน"]');
    await text(organizer, 'M7 Organizer fixture notification');
    pass('Notification center reads per account, filters unread, marks first read and keeps cross-role state isolated');

    const other = await loginTab('otherVisitor');
    await openWithinApp(other, ticketPage(free), '/403');
    await send('Page.reload', {}, buyer);
    await route(buyer, `/orders/${fixture.lateId}`);
    pass('Wrong-role Organizer workspace is blocked and the Visitor session reloads normally');

    const account = fixture.accounts.otherVisitor;
    const anonymous = await chrome.tab(await chrome.context());
    await go(anonymous, '/');
    await text(anonymous, 'เปิดอีเมลเพื่อติดต่อ');
    assert.ok(await evaluate(anonymous, "!document.querySelector('#organizer-contact button[type=submit]').disabled"));
    await go(anonymous, '/login');
    await click(anonymous, 'a[href="/forgot-password"]');
    await text(anonymous, 'ขอลิงก์ตั้งรหัสผ่านใหม่');
    await field(anonymous, 'input[name=email]', `unknown-${randomUUID()}@example.invalid`);
    await button(anonymous, 'ขอลิงก์ตั้งรหัสผ่านใหม่');
    const generic = 'หากบัญชีสามารถตั้งรหัสผ่านใหม่ได้';
    await text(anonymous, generic);
    await go(anonymous, '/forgot-password');
    await text(anonymous, 'ขอลิงก์ตั้งรหัสผ่านใหม่');
    await field(anonymous, 'input[name=email]', account);
    await button(anonymous, 'ขอลิงก์ตั้งรหัสผ่านใหม่');
    await text(anonymous, generic);
    const readResetToken = () => waitFor(async () => {
        const mail = await readFile(`${runDirectory}/smtp-message.eml`, 'utf8').catch(() => '');
        const separator = mail.indexOf('\r\n\r\n');
        if (separator === -1) return null;
        const headers = mail.slice(0, separator);
        const body = mail.slice(separator + 4);
        const content = /^Content-Transfer-Encoding: base64\s*$/im.test(headers)
            ? Buffer.from(body, 'base64').toString('utf8')
            : body.replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
        return /#token=([a-f0-9]{64})/.exec(content)?.[1];
    }, 'local SMTP reset link');
    const resetToken = await readResetToken();
    const reset = () => send('Page.navigate', { url: `http://127.0.0.1:${browserPort}/reset-password#token=${resetToken}` }, anonymous);
    await reset();
    await route(anonymous, '/reset-password');
    await text(anonymous, 'ยืนยันรหัสผ่านใหม่');
    assert.ok(!await evaluate(anonymous, `JSON.stringify(sessionStorage).includes(${JSON.stringify(resetToken)})`));
    assert.ok(!await evaluate(anonymous, `JSON.stringify(localStorage).includes(${JSON.stringify(resetToken)})`));
    await send('Page.reload', {}, anonymous);
    await text(anonymous, 'กรุณาขอลิงก์ใหม่');
    await reset();
    await text(anonymous, 'ยืนยันรหัสผ่านใหม่');
    const replacement = 'FixtureNewPassword123!';
    await field(anonymous, 'input[name=newPassword]', 'weak');
    await field(anonymous, 'input[name=confirmPassword]', 'weak');
    await button(anonymous, 'ตั้งรหัสผ่านใหม่');
    await text(anonymous, 'ใช้รหัสผ่านอย่างน้อย 12 ตัวอักษร');
    await field(anonymous, 'input[name=newPassword]', replacement);
    await field(anonymous, 'input[name=confirmPassword]', 'mismatch');
    await button(anonymous, 'ตั้งรหัสผ่านใหม่');
    await text(anonymous, 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
    await field(anonymous, 'input[name=confirmPassword]', replacement);
    await button(anonymous, 'ตั้งรหัสผ่านใหม่');
    await route(anonymous, '/login');
    await text(anonymous, 'ตั้งรหัสผ่านใหม่แล้ว');
    await login(anonymous, 'otherVisitor');
    await text(anonymous, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    fixture.password = replacement;
    await login(anonymous, 'otherVisitor');
    await route(anonymous, '/');
    await go(other, '/profile');
    await route(other, '/login');
    await reset();
    await route(anonymous, '/reset-password');
    await text(anonymous, 'ยืนยันรหัสผ่านใหม่');
    await field(anonymous, 'input[name=newPassword]', replacement);
    await field(anonymous, 'input[name=confirmPassword]', replacement);
    await button(anonymous, 'ตั้งรหัสผ่านใหม่');
    await text(anonymous, 'ลิงก์หมดอายุหรือถูกใช้แล้ว');
    const changedUser = await prisma.users.findUniqueOrThrow({ where: { email: account } });
    assert.equal(changedUser.account_status, 'ACTIVE');
    const savedToken = await prisma.password_reset_tokens.findFirstOrThrow({ where: { user_id: changedUser.id } });
    assert.ok(savedToken.used_at);
    assert.ok(savedToken.token_hash !== resetToken);
    const apiLog = await readFile(`${runDirectory}/api.log`, 'utf8');
    assert.ok(!apiLog.includes(resetToken) && !apiLog.includes(ticket.qr_token));
    await go(anonymous, '/forgot-password');
    await text(anonymous, 'ขอลิงก์ตั้งรหัสผ่านใหม่');
    await field(anonymous, 'input[name=email]', fixture.accounts.vendor);
    await button(anonymous, 'ขอลิงก์ตั้งรหัสผ่านใหม่');
    await text(anonymous, generic);
    const staleResetToken = await readResetToken();
    assert.ok(staleResetToken !== resetToken);
    const vendorUser = await prisma.users.findUniqueOrThrow({ where: { email: fixture.accounts.vendor } });
    const expiration = await prisma.password_reset_tokens.updateMany({ where: { user_id: vendorUser.id, used_at: null },
        data: { expires_at: new Date(Date.now() - 1000) } });
    assert.equal(expiration.count, 1);
    await send('Page.navigate', { url: `http://127.0.0.1:${browserPort}/reset-password#token=${staleResetToken}` }, anonymous);
    await route(anonymous, '/reset-password');
    await text(anonymous, 'ยืนยันรหัสผ่านใหม่');
    await field(anonymous, 'input[name=newPassword]', replacement);
    await field(anonymous, 'input[name=confirmPassword]', replacement);
    await button(anonymous, 'ตั้งรหัสผ่านใหม่');
    await text(anonymous, 'ลิงก์หมดอายุหรือถูกใช้แล้ว');
    pass('Isolated TLS mail yields the actual fragment link, removes it from the URL, resets once and revokes an old session');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, organizer);
    await openWithinApp(organizer, ticketPage(free));
    await text(organizer, 'รายชื่อผู้เข้างาน');
    assert.ok(await evaluate(organizer, 'document.documentElement.scrollWidth <= innerWidth + 2'));
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, organizer);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, organizer);
    pass('Organizer scanner and attendee table remain contained on mobile Chrome');
    await logout(buyer);
    console.log(`M7 browser checks: ${passed} passed`);
}
