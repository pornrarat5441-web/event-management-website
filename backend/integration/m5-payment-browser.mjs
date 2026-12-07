import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { parse } from 'dotenv';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';
import { waitFor } from './chrome-test-client.mjs';

export async function runPaymentBrowser({
    chrome, fixture, prisma, browserControls, go, text, route, click, button, login, logout, openWithinApp, pickTicket, runDirectory, apiPort,
}) {
    const { evaluate, send } = chrome;
    const simulator = createSandboxSimulator(prisma);
    const api = `http://localhost:${apiPort}`;
    const secret = Buffer.from(process.env.PAYMENT_WEBHOOK_SECRET, 'hex');
    const { TEST_DATABASE_URL } = parse(await readFile(`${runDirectory}/backend/.env.test`));
    const webhooks = row => fetch(`${api}/api/payments/webhook`, { method: 'POST', ...signSandboxEvent(secret, row.facts) });
    const readOrder = id => prisma.ticket_orders.findUniqueOrThrow({ where: { id: BigInt(id) } });
    const readApp = id => prisma.vendor_applications.findUniqueOrThrow({ where: { id: BigInt(id) } });
    const readBooth = id => prisma.booths.findUniqueOrThrow({ where: { id } });
    const payments = where => prisma.payments.findMany({ where, orderBy: { id: 'desc' } });
    const findPayment = where => waitFor(async () => (await payments(where))[0], 'durable Payment attempt');
    const sandboxQr = 'svg:has(title)';
    let passed = 0;
    const pass = name => console.log(`PASS ${++passed} ${name}`);

    async function loginTab(role) {
        const tab = await chrome.tab(await chrome.context());
        await go(tab, '/login');
        await login(tab, role);
        await route(tab, role.endsWith('Vendor') || role === 'vendor' ? '/vendor-search-event' : '/');
        return tab;
    }
    async function getQr(tab) {
        await waitFor(() => evaluate(tab, `Array.from(document.querySelectorAll('${sandboxQr}')).some(svg => svg.textContent.includes('Test QR สำหรับ EventHub Sandbox'))`), 'visible non-bank sandbox QR');
    }
    async function refundFor(attempt) {
        return waitFor(async () => prisma.refunds.findFirst({ where: { payment_id: attempt.id, status: 'PROCESSING' } }), 'provider refund submitted');
    }
    async function chooseBooth(tab, event, booth) {
        await openWithinApp(tab, '/vendor/events/' + event.slug);
        await text(tab, 'บูธ ' + booth.booth_code);
        await button(tab, 'เลือกบูธนี้');
        await text(tab, 'ยืนยันการจองบูธ ' + booth.booth_code);
        await button(tab, 'ส่งใบสมัครและถือบูธ');
        await text(tab, 'ยอดที่บันทึกเมื่อจอง');
        return (await readBooth(booth.id)).held_by_application_id;
    }

    const visitor = await loginTab('visitor');
    await openWithinApp(visitor, `/events/${fixture.paid.slug}`);
    await text(visitor, fixture.paid.title);
    await click(visitor, `a[href="/events/${fixture.paid.slug}/tickets"]`);
    await pickTicket(visitor, fixture.type.name);
    await button(visitor, 'ยืนยันการสั่งซื้อ');
    await text(visitor, 'เริ่มชำระเงิน Sandbox');
    const paidOrderPath = await evaluate(visitor, 'location.pathname');
    const paidId = BigInt(paidOrderPath.split('/').at(-1));
    browserControls.losePaymentResponse = true;
    await button(visitor, 'เริ่มชำระเงิน Sandbox');
    await text(visitor, 'ตรวจสอบผลการชำระเงินไม่สำเร็จ');
    await send('Page.reload', {}, visitor);
    await text(visitor, 'ตรวจสอบสถานะการชำระ');
    await button(visitor, 'ตรวจสอบคำขอชำระเดิม');
    await getQr(visitor);
    const paid = await findPayment({ ticket_order_id: paidId });
    assert.equal(browserControls.paymentKeys[0], browserControls.paymentKeys[1]);
    assert.equal((await payments({ ticket_order_id: paidId })).length, 1);
    assert.equal(paid.amount.toFixed(2), '29.95');
    assert.ok(!await evaluate(visitor, 'JSON.stringify(sessionStorage).includes("EVENTHUB-SANDBOX")'));
    const operator = await promisify(execFile)('node', ['scripts/payment-sandbox.js', 'capture', paid.provider_reference], {
        cwd: `${runDirectory}/backend`, env: { ...process.env, DOTENV_CONFIG_QUIET: 'true', NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL, EVENTHUB_SANDBOX_API_ORIGIN: api },
    });
    assert.equal(JSON.parse(operator.stdout).accepted, true);
    await text(visitor, 'คำสั่งซื้อได้รับการยืนยันแล้ว');
    await click(visitor, 'a[href="/my-tickets"]');
    await route(visitor, '/my-tickets');
    const ticket = await prisma.tickets.findFirstOrThrow({ where: { order_item_relation: { order_id: paidId } } });
    await openWithinApp(visitor, '/my-tickets/' + ticket.id);
    await text(visitor, 'QR Code สำหรับเข้างาน');
    pass('Visitor checkout, persistent lost-response key, verified operator webhook and one private admission ticket');

    const secondCapture = await simulator.recordPayment(paid.provider_reference, 'CAPTURED', { additional: true, manual: true });
    assert.equal((await webhooks(secondCapture)).status, 202);
    assert.equal((await webhooks(secondCapture)).status, 202);
    const refund = await refundFor(paid);
    await openWithinApp(visitor, paidOrderPath);
    await text(visitor, refund.refund_no);
    await simulator.recordRefund(refund.provider_reference, true);
    await text(visitor, 'คืนเงิน Sandbox สำเร็จ');
    assert.equal(await prisma.tickets.count({ where: { order_item_relation: { order_id: paidId } } }), 1);
    assert.equal(await prisma.payment_captures.count({ where: { payment_id: paid.id } }), 2);
    pass('Duplicate delivery of an excess capture produces one refund and preserves original entitlement');

    await openWithinApp(visitor, '/orders/' + fixture.retryId);
    await button(visitor, 'เริ่มชำระเงิน Sandbox');
    const failed = await findPayment({ ticket_order_id: BigInt(fixture.retryId) });
    await simulator.recordPayment(failed.provider_reference, 'PAYMENT_FAILED');
    await text(visitor, 'ชำระไม่สำเร็จ');
    await button(visitor, 'ขอ Test QR ใหม่');
    await getQr(visitor);
    await text(visitor, 'QR หมดอายุ');
    await button(visitor, 'ขอ Test QR ใหม่');
    await getQr(visitor);
    assert.equal((await payments({ ticket_order_id: BigInt(fixture.retryId) })).length, 3);
    pass('Provider failure and definitive QR expiry permit replacement without changing the reservation');

    const lateId = BigInt(fixture.lateId);
    await prisma.ticket_orders.update({ where: { id: lateId }, data: { payment_due_at: new Date(Date.now() + 6500) } });
    await openWithinApp(visitor, '/orders/' + lateId);
    await button(visitor, 'เริ่มชำระเงิน Sandbox');
    const late = await findPayment({ ticket_order_id: lateId });
    const delayed = await simulator.recordPayment(late.provider_reference, 'CAPTURED', { manual: true });
    await text(visitor, 'เวลาถือสิทธิ์หมดลง');
    assert.equal((await webhooks(delayed)).status, 202);
    const lateRefund = await refundFor(late);
    await simulator.recordRefund(lateRefund.provider_reference, true);
    await text(visitor, 'คืนเงิน Sandbox สำเร็จ');
    await waitFor(async () => (await readOrder(lateId)).status === 'EXPIRED', 'expired ticket reservation persisted');
    assert.equal(await prisma.tickets.count({ where: { order_item_relation: { order_id: lateId } } }), 0);
    pass('Pre-deadline capture delivered late grants no ticket and shows actual compensation');

    const vendor = await loginTab('vendor');
    const appId = await chooseBooth(vendor, fixture.market, fixture.booth);
    await click(vendor, `a[href="/vendors/${fixture.profileId}/payment?applicationId=${appId}"]`);
    await button(vendor, 'เริ่มชำระเงิน Sandbox');
    await getQr(vendor);
    const vendorPayment = await findPayment({ vendor_application_id: appId });
    await simulator.recordPayment(vendorPayment.provider_reference, 'CAPTURED');
    await text(vendor, 'กรุณารอ Organizer ตรวจสอบใบสมัคร');
    assert.equal((await readApp(appId)).status, 'PAID_PENDING_REVIEW');
    assert.equal((await readBooth(fixture.booth.id)).status, 'RESERVED_PENDING_REVIEW');
    const organizer = await loginTab('organizer');
    await openWithinApp(organizer, '/organizer/event/details/booths/' + fixture.market.id);
    await text(organizer, fixture.booth.booth_code);
    await text(organizer, 'ใบสมัคร #' + appId);
    pass('Vendor pays the held booth and Organizer inventory shows the same awaiting-review assignment');

    await openWithinApp(vendor, '/vendor/events/' + fixture.short.slug);
    await text(vendor, fixture.short.title);
    await prisma.events.update({ where: { id: fixture.short.id }, data: { booth_booking_end_at: new Date(Date.now() + 6500) } });
    const oldId = await chooseBooth(vendor, fixture.short, fixture.shortBooth);
    const oldPath = `/vendors/${fixture.profileId}/payment?applicationId=${oldId}`;
    await openWithinApp(vendor, oldPath);
    await button(vendor, 'เริ่มชำระเงิน Sandbox');
    const old = await findPayment({ vendor_application_id: oldId });
    await waitFor(async () => (await readBooth(fixture.shortBooth.id)).status === 'AVAILABLE', 'expired booth released before new hold');
    await prisma.events.update({ where: { id: fixture.short.id }, data: { booth_booking_end_at: null } });
    const otherVendor = await loginTab('otherVendor');
    const newId = await chooseBooth(otherVendor, fixture.short, fixture.shortBooth);
    const replacement = await readBooth(fixture.shortBooth.id);
    await simulator.recordPayment(old.provider_reference, 'CAPTURED');
    const oldRefund = await refundFor(old);
    await simulator.recordRefund(oldRefund.provider_reference, true);
    await waitFor(async () => (await prisma.refunds.findUniqueOrThrow({ where: { id: oldRefund.id } })).status === 'COMPLETED',
        'trusted Vendor compensation persisted');
    await send('Page.bringToFront', {}, vendor);
    await button(vendor, 'ตรวจสอบสถานะการชำระ');
    await text(vendor, 'คืนเงิน Sandbox สำเร็จ');
    assert.equal(replacement.held_by_application_id, newId);
    assert.deepEqual(await readBooth(fixture.shortBooth.id), replacement);
    pass('Late Vendor capture compensates only the expired reservation after booth reassignment');

    const other = await loginTab('otherVisitor');
    await openWithinApp(other, paidOrderPath);
    await text(other, 'Ticket order was not found');
    await logout(visitor);
    await openWithinApp(visitor, paidOrderPath, '/login');
    await login(visitor, 'otherVisitor');
    await route(visitor, paidOrderPath);
    await text(visitor, 'Ticket order was not found');
    assert.ok(!await evaluate(visitor, 'JSON.stringify(sessionStorage).includes("EVENTHUB-SANDBOX:")'));
    assert.equal(browserControls.browserWebhookWrites, 0);
    assert.ok([...browserControls.reads.keys()].every(uri => !uri.startsWith('/api/vendor/applications')));
    assert.equal((await fetch(`${api}/api/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
    pass('Account switch, QR storage privacy, no client confirmation call and signed-only webhook');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, vendor);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, vendor);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' }, vendor);
    await evaluate(vendor, "[...document.querySelectorAll('button')].find(button => button.innerText === 'ตรวจสอบสถานะการชำระ').focus()");
    assert.ok(await evaluate(vendor, "document.activeElement.matches('button:focus-visible') && document.documentElement.scrollWidth <= innerWidth + 2"));
    pass('Payment state remains readable and the status action has visible keyboard focus on mobile');
    console.log(`M5 browser checks: ${passed} passed`);
}
