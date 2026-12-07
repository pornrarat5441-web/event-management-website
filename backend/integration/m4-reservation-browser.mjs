import assert from 'node:assert/strict';
import { waitFor } from './chrome-test-client.mjs';

export async function runReservationBrowser({
    chrome, fixture, prisma, browserControls, go, text, route, click, button, field, login, logout, openWithinApp,
}) {
    const { evaluate, send } = chrome;
    const { event, short, first, second, expiring, orderId } = fixture;
    const path = '/vendors/' + fixture.vendorProfileId;
    const eventPath = row => '/vendor/events/' + row.slug;
    const booth = id => prisma.booths.findUniqueOrThrow({ where: { id } });
    let passed = 0;
    function pass(label) { passed++; console.log(`PASS ${label}`); }

    async function chooseBooth(tab, code) {
        await text(tab, 'บูธ ' + code);
        await waitFor(() => evaluate(tab, `(() => {
            const card = [...document.querySelectorAll('article.ed-card')].find(row => row.innerText.includes(${JSON.stringify(code)}));
            const button = [...(card?.querySelectorAll('button') ?? [])].find(row => row.innerText === 'เลือกบูธนี้');
            if (!button) return false;
            button.click();
            return true;
        })()`), 'eligible booth button');
        await text(tab, 'ยืนยันการจองบูธ ' + code);
        await button(tab, 'ส่งใบสมัครและถือบูธ');
    }

    const vendor = await chrome.tab(await chrome.context());
    await go(vendor, '/login');
    await login(vendor, 'vendor');
    await route(vendor, '/vendor-search-event');
    await text(vendor, event.title);
    await openWithinApp(vendor, eventPath(event));
    browserControls.loseVendorReservation = true;
    await chooseBooth(vendor, first.booth_code);
    await text(vendor, 'จองบูธไม่สำเร็จ กรุณาลองอีกครั้ง');
    const firstHold = await booth(first.id);
    assert.ok(firstHold.held_by_application_id);
    await send('Page.reload', {}, vendor);
    await text(vendor, 'มีคำขอจองบูธที่ยังต้องตรวจสอบผล');
    await button(vendor, 'ตรวจสอบผลการจองเดิม');
    const firstId = firstHold.held_by_application_id;
    await route(vendor, `${path}/reservation?applicationId=${firstId}`);
    await text(vendor, 'ยอดที่บันทึกเมื่อจอง');
    await text(vendor, '29.95');
    assert.equal(browserControls.vendorReservationKeys.length, 2);
    assert.ok(browserControls.vendorReservationKeys[0]);
    assert.equal(browserControls.vendorReservationKeys[0], browserControls.vendorReservationKeys[1]);
    const readTimer = () => evaluate(vendor, "document.querySelector('[aria-label=\"เวลาถือบูธที่เหลือ\"]')?.innerText");
    const beforeReload = await waitFor(readTimer, 'Vendor countdown');
    await send('Page.reload', {}, vendor);
    assert.ok(await waitFor(readTimer, 'Vendor countdown after reload') <= beforeReload);
    assert.deepEqual(await booth(first.id), firstHold);
    pass('Lost response retries the same Vendor key after reload and preserves the real snapshot and deadline');

    await click(vendor, `a[href="${eventPath(event)}"]`);
    await route(vendor, eventPath(event));
    await chooseBooth(vendor, second.booth_code);
    await text(vendor, 'ยอดที่บันทึกเมื่อจอง');
    const secondHold = await booth(second.id);
    assert.ok(secondHold.held_by_application_id && secondHold.held_by_application_id !== firstId);
    await openWithinApp(vendor, `${path}/reservation?applicationId=${firstId}`);
    await button(vendor, 'ยกเลิกการจองบูธ');
    await text(vendor, 'ยกเลิกแล้ว');
    assert.equal((await booth(first.id)).status, 'AVAILABLE');
    assert.deepEqual(await booth(second.id), secondHold);
    pass('Two physical booths held by one Vendor and cancellation releases only the selected hold');

    await openWithinApp(vendor, `${path}/history`);
    await text(vendor, first.booth_code);
    await text(vendor, second.booth_code);
    await field(vendor, 'select[name=status]', 'CANCELLED');
    await field(vendor, 'input[name=eventId]', String(event.id));
    await button(vendor, 'กรองรายการ');
    await waitFor(() => browserControls.reads.has(`/api/me/vendor-applications?page=1&pageSize=12&eventId=${event.id}&status=CANCELLED`), 'canonical status and event filter');
    await text(vendor, 'ยกเลิกแล้ว');
    const payment = await prisma.payments.create({ data: {
        payment_no: 'FIXTURE-M4-A02', vendor_application_id: secondHold.held_by_application_id,
        payer_user_id: BigInt(fixture.vendorUserId), amount: '100.00', qr_payload: 'fixture-redacted-payload',
    } });
    await openWithinApp(vendor, `${path}/payment`);
    await text(vendor, 'การชำระเงินค่าบูธปิดชั่วคราว');
    await text(vendor, second.booth_code);
    await openWithinApp(vendor, `${path}/payment?applicationId=${secondHold.held_by_application_id}`);
    await text(vendor, 'FIXTURE-M4-A02');
    assert.equal(browserControls.reads.get('/api/payments/' + payment.id), 200);
    assert.ok(!await evaluate(vendor, "document.body.innerText.includes('fixture-redacted-payload')"));
    assert.ok([...browserControls.reads.keys()].every(uri => !uri.startsWith('/api/vendor/applications')));
    pass('History and payment pages use canonical reads and expose only actual amounts and status');

    const other = await chrome.tab(await chrome.context());
    await go(other, '/login');
    await login(other, 'otherVendor');
    await route(other, '/vendor-search-event');
    await openWithinApp(other, `/vendors/${fixture.otherVendorProfileId}/reservation?applicationId=${secondHold.held_by_application_id}`);
    await text(other, 'ไม่พบข้อมูลใบจองบูธ');
    assert.equal(browserControls.reads.get('/api/vendor-applications/' + secondHold.held_by_application_id), 404);
    pass('Direct application URL stays scoped to the booking Vendor');

    const organizer = await chrome.tab(await chrome.context());
    await go(organizer, '/login');
    await login(organizer, 'organizer');
    await route(organizer, '/');
    await openWithinApp(organizer, '/organizer/event/details/booths/' + event.id);
    await text(organizer, second.booth_code);
    await text(organizer, 'ใบสมัคร #' + secondHold.held_by_application_id);
    pass('Organizer inventory shows current matching hold and its actual application ID');

    await openWithinApp(vendor, eventPath(short));
    await text(vendor, 'บูธ ' + expiring.booth_code);
    // Shorten a fixture event, then let a genuine HTTP reservation calculate its deadline.
    await prisma.events.update({ where: { id: short.id }, data: { booth_booking_end_at: new Date(Date.now() + 7000) } });
    await chooseBooth(vendor, expiring.booth_code);
    await text(vendor, 'ยอดที่บันทึกเมื่อจอง');
    const expiringHold = await booth(expiring.id);
    await text(vendor, 'เวลาถือบูธหมดแล้ว');
    await waitFor(async () => (await booth(expiring.id)).status === 'AVAILABLE', 'persisted worker booth release');
    const expired = await prisma.vendor_applications.findUniqueOrThrow({ where: { id: expiringHold.held_by_application_id } });
    assert.equal(expired.status, 'PAYMENT_EXPIRED');
    assert.equal(+expired.reservation_expires_at, +expiringHold.hold_expires_at);
    assert.ok(!await evaluate(vendor, "document.body.innerText.includes('ยกเลิกการจองบูธ')"));
    pass('Countdown reaches the real cutoff, worker persists expiry and clears the matching hold');

    await logout(vendor);
    await openWithinApp(vendor, '/login');
    await login(vendor, 'visitor');
    await route(vendor, '/');
    await openWithinApp(vendor, `${path}/history`, '/403');
    const visitorPath = '/orders/' + orderId;
    await prisma.ticket_orders.update({ where: { id: orderId }, data: { payment_due_at: new Date(Date.now() + 4000) } });
    await openWithinApp(vendor, visitorPath);
    await text(vendor, 'การชำระเงินค่าตั๋วปิดอยู่');
    await text(vendor, 'เวลาถือสิทธิ์หมดลง');
    await waitFor(async () => (await prisma.ticket_orders.findUniqueOrThrow({ where: { id: orderId } })).status === 'EXPIRED',
        'persisted ticket expiration');
    assert.equal(await prisma.tickets.count(), 0);
    pass('Same-tab role change clears Vendor UI and Visitor order expires without ticket issuance');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, other);
    const responseGate = Promise.withResolvers();
    const historyRequest = '/api/me/vendor-applications?page=1&pageSize=12';
    browserControls.failPath = historyRequest;
    browserControls.deferredRead = { path: historyRequest, ready: responseGate.promise };
    try {
        await openWithinApp(other, `/vendors/${fixture.otherVendorProfileId}/history`);
        await text(other, 'กำลังโหลดรายการใบสมัคร…');
    } finally {
        browserControls.deferredRead = null;
        responseGate.resolve();
    }
    await text(other, 'โหลดรายการจองบูธไม่สำเร็จ');
    browserControls.failPath = null;
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, other);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' }, other);
    await evaluate(other, "[...document.querySelectorAll('button')].find(button => button.innerText === 'ลองอีกครั้ง').focus()");
    assert.ok(await evaluate(other, "document.activeElement.matches('button:focus-visible')"));
    await button(other, 'ลองอีกครั้ง');
    await text(other, 'ไม่พบใบสมัครตามตัวกรอง');
    assert.ok(await evaluate(other, 'document.documentElement.scrollWidth <= innerWidth + 2'));
    assert.ok(!browserControls.paymentWrites);
    pass('Mobile history has visible keyboard focus, loading, error recovery and a real empty state');
    console.log(`M4 browser checks: ${passed} passed`);
}
