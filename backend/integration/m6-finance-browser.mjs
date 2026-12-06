import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { parse } from 'dotenv';
import { createSandboxSimulator } from '../src/payments/sandbox-provider.js';
import { signSandboxEvent } from '../src/payments/sandbox-protocol.js';
import { createTicketOrdersService } from '../src/ticket-orders/ticket-orders.service.js';
import { createPaymentsService } from '../src/payments/payments.service.js';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';
import { waitFor } from './chrome-test-client.mjs';

export async function runFinanceBrowser({
    chrome, fixture, prisma, browserControls, go, text, route, click, button, field, login, logout, openWithinApp,
    pickTicket, runDirectory, apiPort, disabled = false,
}) {
    const { evaluate, send } = chrome;
    const simulator = createSandboxSimulator(prisma);
    const orderPath = id => `/orders/${id}`;
    const workPath = (event, section) => `/organizer/event/details/${section}/${event.id}`;
    const financePath = (event, kind) => workPath(event, `payments/${kind}`);
    let passed = 0;
    const pass = name => console.log(`PASS ${++passed} ${name}`);
    const { TEST_DATABASE_URL } = parse(await readFile(`${runDirectory}/backend/.env.test`));
    const api = `http://localhost:${apiPort}`;
    const command = async (script, ...args) => {
        const result = await promisify(execFile)('node', [`scripts/${script}.js`, ...args.map(String)], {
            cwd: `${runDirectory}/backend`,
            env: { ...process.env, DOTENV_CONFIG_QUIET: 'true', NODE_ENV: 'test', DATABASE_URL: TEST_DATABASE_URL,
                EVENTHUB_SANDBOX_API_ORIGIN: api },
        });
        return JSON.parse(result.stdout);
    };
    const backoffice = (...args) => command('backoffice-finance', ...args);
    const operator = (...args) => command('payment-sandbox', ...args);
    const eventsApi = (event, section) => `/api/organizer/events/${event.id}/${section}`;
    const findPayment = where => waitFor(() => prisma.payments.findFirst({ where, orderBy: { id: 'desc' } }), 'payment attempt');
    const readBooth = booth => prisma.booths.findUniqueOrThrow({ where: { id: booth.id } });
    const readApp = id => prisma.vendor_applications.findUniqueOrThrow({ where: { id } });
    const readOrder = id => prisma.ticket_orders.findUniqueOrThrow({ where: { id: BigInt(id) } });
    const readTicket = id => prisma.tickets.findFirstOrThrow({ where: { order_item_relation: { order_id: BigInt(id) } } });
    const refund = (payment, effect, status) => waitFor(() => prisma.refunds.findFirst({
        where: { payment_id: payment.id, effect, status },
    }), `refund ${effect} ${status}`);

    async function loginTab(role) {
        const tab = await chrome.tab(await chrome.context());
        await go(tab, '/login');
        await login(tab, role);
        await route(tab, role === 'vendor' ? '/vendor-search-event' : '/');
        return tab;
    }

    const visitor = await loginTab('visitor');
    if (disabled) {
        await openWithinApp(visitor, orderPath(fixture.retryId));
        await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่จนกว่าระบบ Sandbox จะพร้อมใช้งาน');
        assert.ok(!await evaluate(visitor, "document.body.innerText.includes('เริ่มชำระเงิน Sandbox')"));
        assert.equal(await prisma.payments.count({ where: { ticket_order_id: BigInt(fixture.retryId) } }), 0);
        const res = await fetch(`${api}/api/payments/webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        assert.equal(res.status, 503);
        pass('Disabled sandbox displays unavailable checkout and denies provider writes');
        console.log(`M6 disabled browser checks: ${passed} passed`);
        return;
    }

    async function payOrder(id) {
        await openWithinApp(visitor, orderPath(id));
        await button(visitor, 'เริ่มชำระเงิน Sandbox');
        const payment = await findPayment({ ticket_order_id: BigInt(id) });
        assert.equal((await operator('capture', payment.provider_reference)).accepted, true);
        await text(visitor, 'คำสั่งซื้อได้รับการยืนยันแล้ว');
        return payment;
    }

    const vendor = await loginTab('vendor');
    const organizer = await loginTab('organizer');

    async function bookBooth(event, booth) {
        await openWithinApp(vendor, `/vendor/events/${event.slug}`);
        await text(vendor, `บูธ ${booth.booth_code}`);
        await button(vendor, 'เลือกบูธนี้');
        await text(vendor, `ยืนยันการจองบูธ ${booth.booth_code}`);
        await button(vendor, 'ส่งใบสมัครและถือบูธ');
        await text(vendor, 'ยอดที่บันทึกเมื่อจอง');
        const appId = (await readBooth(booth)).held_by_application_id;
        await click(vendor, `a[href="/vendors/${fixture.profileId}/payment?applicationId=${appId}"]`);
        await button(vendor, 'เริ่มชำระเงิน Sandbox');
        const payment = await findPayment({ vendor_application_id: appId });
        await operator('capture', payment.provider_reference);
        await text(vendor, 'กรุณารอ Organizer ตรวจสอบใบสมัคร');
        return { appId, payment };
    }

    const approved = await bookBooth(fixture.market, fixture.booth);
    await openWithinApp(organizer, workPath(fixture.market, 'vendors'));
    await button(organizer, 'ดูรายละเอียดใบสมัคร');
    await button(organizer, 'อนุมัติ');
    await text(organizer, 'ยืนยันอนุมัติใบสมัคร');
    assert.ok(await evaluate(organizer, "Boolean(document.activeElement.closest('dialog[open]'))"));
    browserControls.loseReviewResponse = true;
    assert.ok(await evaluate(organizer, `(() => {
        const submit = document.querySelector('dialog[open] button[type=submit]');
        submit.click(); submit.click(); return true;
    })()`));
    await text(organizer, 'ยืนยันผลคำขอไม่ได้');
    assert.equal((await readApp(approved.appId)).status, 'CONFIRMED');
    await button(organizer, 'ลองส่งอีกครั้ง');
    await text(organizer, 'อนุมัติใบสมัครแล้ว');
    assert.equal(browserControls.reviewKeys.length, 2);
    assert.equal(browserControls.reviewKeys[0], browserControls.reviewKeys[1]);
    pass('Review double-click and lost response replay one committed approval with the original key');
    await openWithinApp(organizer, workPath(fixture.market, 'booths'));
    await text(organizer, 'จองแล้ว');
    assert.equal((await readBooth(fixture.booth)).status, 'RESERVED');
    await send('Page.bringToFront', {}, vendor);
    await button(vendor, 'ตรวจสอบสถานะล่าสุด');
    await text(vendor, 'อนุมัติแล้ว');
    pass('Vendor payment, Organizer approval, reserved inventory and refreshed Vendor entitlement');

    const rejected = await bookBooth(fixture.short, fixture.shortBooth);
    await openWithinApp(organizer, workPath(fixture.short, 'booths'));
    await button(organizer, `ใบสมัคร #${rejected.appId}`);
    await button(organizer, 'ปฏิเสธ');
    const rejectionReason = 'ทดสอบ M6 เหตุผลการไม่อนุมัติ';
    await field(organizer, 'dialog textarea', rejectionReason);
    await click(organizer, 'dialog[open] button[type=submit]');
    await text(organizer, 'ปฏิเสธใบสมัครและรับเรื่องคืนเงินแล้ว');
    assert.equal((await readApp(rejected.appId)).rejection_reason, rejectionReason);
    assert.equal((await readBooth(fixture.shortBooth)).status, 'REFUND_HOLD');
    await send('Page.bringToFront', {}, vendor);
    await button(vendor, 'ตรวจสอบสถานะล่าสุด');
    await text(vendor, rejectionReason);
    pass('Inventory review rejects with a reason and leaves the matching booth in REFUND_HOLD');

    const rejecting = await refund(rejected.payment, 'RELEASE_BOOTH', 'PROCESSING');
    await operator('refund-fail', rejecting.provider_reference);
    await refund(rejected.payment, 'RELEASE_BOOTH', 'FAILED');
    await button(vendor, 'ตรวจสอบสถานะล่าสุด');
    await text(vendor, 'ถือบูธระหว่างคืนเงิน');
    assert.equal((await readBooth(fixture.shortBooth)).held_by_application_id, rejected.appId);
    await backoffice('retry-refund', rejecting.id);
    await refund(rejected.payment, 'RELEASE_BOOTH', 'COMPLETED');
    await waitFor(async () => (await readBooth(fixture.shortBooth)).status === 'AVAILABLE', 'matching refund release');
    await openWithinApp(organizer, financePath(fixture.short, 'refunds'));
    await text(organizer, rejecting.refund_no);
    pass('Definitive refund failure keeps hold; retry completes with the original refund and releases the exact booth');

    await openWithinApp(visitor, `/events/${fixture.paid.slug}/tickets`);
    await pickTicket(visitor, fixture.type.name);
    await button(visitor, 'ยืนยันการสั่งซื้อ');
    await text(visitor, 'เริ่มชำระเงิน Sandbox');
    const paidId = (await evaluate(visitor, 'location.pathname')).split('/').at(-1);
    const paid = await payOrder(paidId);
    const ticket = await readTicket(paidId);
    await openWithinApp(visitor, `/my-tickets/${ticket.id}`);
    await text(visitor, 'QR Code สำหรับเข้างาน');
    await backoffice('refund-ticket', paidId, '--reason', 'M6 unused ticket fixture');
    await send('Page.reload', {}, visitor);
    await text(visitor, 'ระงับสิทธิ์เข้างานแล้ว');
    assert.ok(!await evaluate(visitor, "document.body.innerText.includes('QR Code สำหรับเข้างาน')"));
    const ticketRefund = await refund(paid, 'REVOKE_TICKET', 'PROCESSING');
    await operator('refund-complete', ticketRefund.provider_reference);
    await refund(paid, 'REVOKE_TICKET', 'COMPLETED');
    await openWithinApp(visitor, orderPath(paidId));
    await text(visitor, 'คืนเงินจำลองสำเร็จแล้ว');
    assert.equal((await readTicket(paidId)).status, 'REFUNDED');
    const duplicates = await prisma.tickets.count({ where: { order_item_relation: { order_id: BigInt(paidId) } } });
    assert.equal(duplicates, 1);
    pass('Back-office confirmed-ticket refund removes admission QR and preserves the refunded ticket and order');

    const freeType = await prisma.ticket_types.create({ data: {
        event_id: fixture.retry.id, name: 'M6 free fixture', price: 0, status: 'ON_SALE', quantity_total: 3,
    } });
    const otherVisitor = await prisma.users.findUniqueOrThrow({ where: { email: fixture.accounts.otherVisitor } });
    const free = await createTicketOrdersService({ prisma }).createTicketOrder({ userId: otherVisitor.id, idempotencyKey: randomUUID(),
        body: { eventId: String(fixture.retry.id), ticketTypeId: String(freeType.id) } });
    await prisma.events.update({ where: { id: fixture.retry.id }, data: { published_at: new Date() } });
    await backoffice('cancel-event', fixture.retry.id, '--reason', 'M6 event cancellation fixture');
    await waitFor(async () => (await readOrder(fixture.retryId)).status === 'CANCELLED', 'unpaid reservation cancellation');
    await waitFor(async () => (await readTicket(free.body.data.id)).status === 'CANCELLED', 'free admission invalidation');
    await openWithinApp(visitor, `/events/${fixture.retry.slug}`);
    await text(visitor, fixture.retry.title);
    await openWithinApp(visitor, orderPath(fixture.retryId));
    await text(visitor, 'อีเวนต์ถูกยกเลิก');
    pass('Cancelled event remains public and the worker closes both an unpaid order and a free ticket');

    const payable = await payOrder(fixture.lateId);
    const extra = await simulator.recordPayment(payable.provider_reference, 'CAPTURED', { additional: true, manual: true });
    const secret = Buffer.from(process.env.PAYMENT_WEBHOOK_SECRET, 'hex');
    const deliver = row => fetch(`${api}/api/payments/webhook`, { method: 'POST', ...signSandboxEvent(secret, row.facts) });
    assert.equal((await deliver(extra)).status, 202);
    assert.equal((await deliver(extra)).status, 202);
    const excess = await refund(payable, 'NONE', 'PROCESSING');
    await operator('refund-complete', excess.provider_reference);
    await refund(payable, 'NONE', 'COMPLETED');
    await openWithinApp(organizer, financePath(fixture.late, 'payments'));
    await text(organizer, payable.payment_no);
    await text(organizer, 'ชดเชยยอดรับเงิน');
    assert.ok(!await evaluate(organizer, "document.body.innerText.includes('EVENTHUB-SANDBOX:')"));
    await field(organizer, 'select', 'FAILED');
    await text(organizer, 'ไม่พบรายการตามตัวกรอง');
    await field(organizer, 'select', 'PAID');
    await text(organizer, payable.payment_no);
    assert.equal(await prisma.payment_captures.count({ where: { payment_id: payable.id } }), 2);
    pass('Financial reads show both verified captures, exact compensation and server filters with private QR omitted');

    await prisma.events.update({ where: { id: fixture.late.id }, data: {
        status: 'COMPLETED', start_at: new Date(Date.now() - 120000), end_at: new Date(Date.now() - 60000),
    } });
    const preview = await backoffice('settlement-preview', fixture.late.id);
    assert.equal(preview.proposedGross, 91.12);
    assert.equal(preview.proposedNet, 45.56);
    const settlement = await backoffice('create-settlement', fixture.late.id);
    const prepared = await waitFor(async () => {
        const info = await backoffice('inspect-payout', settlement.id);
        return info.providerStatus === 'PROCESSING' && info;
    }, 'payout intent submitted');
    assert.equal((await operator('payout-complete', prepared.providerReference)).accepted, true);
    await waitFor(async () => (await backoffice('inspect-payout', settlement.id)).status === 'PAID', 'trusted payout completed');
    await openWithinApp(organizer, financePath(fixture.late, 'payouts'));
    await text(organizer, settlement.payoutNo);
    await click(organizer, `a[href$="?payoutId=${settlement.id}"]`);
    await text(organizer, 'ยอดรับที่จัดสรร 2 รายการ');
    await send('Page.reload', {}, organizer);
    await text(organizer, 'ยอดรับที่จัดสรร 2 รายการ');
    assert.ok(!await evaluate(organizer, "document.body.innerText.includes('ถอนเงิน')"));
    pass('Reviewed batch uses exact capture allocations and trusted payout is visible read-only after detail reload');

    const otherOrganizer = await prisma.users.create({ data: {
        email: `m6-other-${randomUUID()}@example.invalid`, role: 'ORGANIZER', account_status: 'ACTIVE',
        first_name: 'Other', last_name: 'Organizer',
        password_hash: (await prisma.users.findUniqueOrThrow({ where: { email: fixture.accounts.organizer } })).password_hash,
    } });
    fixture.accounts.otherOrganizer = otherOrganizer.email;
    const other = await loginTab('otherOrganizer');
    await openWithinApp(other, financePath(fixture.late, 'payouts'));
    await text(other, 'ไม่พบอีเวนต์ที่ต้องการ');
    await logout(visitor);
    await openWithinApp(visitor, orderPath(paidId), '/login');
    await login(visitor, 'otherVisitor');
    await route(visitor, orderPath(paidId));
    await text(visitor, 'Ticket order was not found');
    assert.equal(browserControls.browserWebhookWrites, 0);
    assert.equal(browserControls.reads.get(eventsApi(fixture.late, 'payouts') + '?page=1&pageSize=20'), 200);
    pass('Cross-Organizer finance concealment and Visitor account switch remove previous account state');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, organizer);
    await openWithinApp(organizer, financePath(fixture.late, 'refunds'));
    const list = eventsApi(fixture.late, 'refunds') + '?page=1&pageSize=20';
    browserControls.failPath = list;
    await send('Page.reload', {}, organizer);
    await text(organizer, 'โหลดข้อมูลไม่สำเร็จ');
    browserControls.failPath = null;
    await button(organizer, 'ลองอีกครั้ง');
    await text(organizer, excess.refund_no);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, organizer);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, organizer);
    assert.ok(await evaluate(organizer, 'document.documentElement.scrollWidth <= innerWidth + 2'));
    pass('Mobile Chrome finance table stays contained and retries a controlled network failure');
    const paginationFixtures = createPublicVisitorFixtures(prisma, 'synthetic-unusable-password-hash');
    const pageOwner = await prisma.organizer_profiles.findUniqueOrThrow({ where: { id: fixture.market.organizer_profile_id } });
    const pageEvent = await paginationFixtures.event(pageOwner, { title: 'M6 Financial Pagination' });
    const pageType = await paginationFixtures.ticketType(pageEvent, { price: '10.00', quantity_total: 25 });
    const pageOrders = createTicketOrdersService({ prisma });
    const pagePayments = createPaymentsService({ prisma, config: { secret, qrLifetimeMs: 60000 } });
    for (let i = 0; i < 21; i++) {
        const buyer = await paginationFixtures.user();
        const booking = await pageOrders.createTicketOrder({ userId: buyer.id, idempotencyKey: randomUUID(),
            body: { eventId: String(pageEvent.id), ticketTypeId: String(pageType.id) } });
        await pagePayments.createPayment({ userId: buyer.id, role: 'VISITOR', idempotencyKey: randomUUID(),
            body: { ticketOrderId: booking.body.data.id } });
    }
    const paginationPath = financePath(pageEvent, 'payments');
    await openWithinApp(organizer, paginationPath);
    await waitFor(() => evaluate(organizer, "document.querySelectorAll('tbody tr').length === 20"), 'twenty authorized rows');
    await button(organizer, 'ถัดไป');
    await route(organizer, paginationPath + '?page=2');
    await waitFor(() => evaluate(organizer, "document.querySelectorAll('tbody tr').length === 1"), 'one remaining authorized row');
    await send('Page.reload', {}, organizer);
    await route(organizer, paginationPath + '?page=2');
    await text(organizer, 'หน้า 2');
    pass('Organizer finance pagination has stable server counts and restores the selected page after reload');

    const demo = await backoffice('prepare-settlement-fixture', pageOwner.id);
    const demoPayment = await prisma.payments.findUniqueOrThrow({ where: { id: BigInt(demo.paymentId) } });
    const demoRefund = await refund(demoPayment, 'NONE', 'PROCESSING');
    await operator('refund-complete', demoRefund.provider_reference);
    await refund(demoPayment, 'NONE', 'COMPLETED');
    assert.equal((await backoffice('finish-settlement-fixture', demo.eventId)).status, 'COMPLETED');
    assert.equal((await backoffice('settlement-preview', demo.eventId)).proposedNet, 12.34);
    pass('The documented isolated settlement fixture commands produce the exact 12.34 THB proposed net');
    const delayed = Promise.withResolvers();
    const started = Promise.withResolvers();
    browserControls.deferredRead = {
        path: eventsApi(fixture.paid, 'refunds') + '?page=1&pageSize=20',
        ready: delayed.promise, entered: started.resolve,
    };
    try {
        await openWithinApp(organizer, financePath(fixture.paid, 'refunds'));
        let entered = false;
        void started.promise.then(() => { entered = true; });
        await waitFor(() => entered, 'in-flight private refund list');
        await button(organizer, 'ออกจากระบบ');
        await route(organizer, '/');
        await text(organizer, 'Contact Us');
    } finally {
        browserControls.deferredRead = null;
        delayed.resolve();
    }
    await openWithinApp(organizer, financePath(fixture.paid, 'refunds'), '/login');
    await login(organizer, 'otherOrganizer');
    await text(organizer, 'ไม่พบอีเวนต์ที่ต้องการ');
    assert.ok(!await evaluate(organizer, `document.body.innerText.includes(${JSON.stringify(ticketRefund.refund_no)})`));
    pass('Logout during a delayed financial request cannot display the former Organizer data after account switch');
    console.log(`M6 browser checks: ${passed} passed`);
}
