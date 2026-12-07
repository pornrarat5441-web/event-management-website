import assert from 'node:assert/strict';
import { waitFor } from './chrome-test-client.mjs';

export async function runOrganizerVendorBrowser({
    chrome, fixture, prisma, browserControls, go, text, route, click, button, field, login, logout, openWithinApp,
}) {
    const { evaluate, send } = chrome;
    let passed = 0;
    function pass(label) {
        passed++;
        console.log(`PASS ${label}`);
    }

    async function link(tab, path) {
        await click(tab, `a[href="${path}"]`);
        await route(tab, path);
    }

    const workspace = (event, section = '') => `/organizer/event/details/${section ? section + '/' : ''}${event.id}`;
    const vendorEvent = event => '/vendor/events/' + event.slug;
    const guestEvent = event => '/events/' + event.slug;
    const publishEvent = fixture.toPublish;
    const shop = '/vendors/' + fixture.vendorId;
    const edit = shop + '/edit';
    const vendor = await chrome.tab(await chrome.context());
    await go(vendor, '/login');
    await login(vendor, 'vendor');
    await route(vendor, '/vendor-search-event');
    await text(vendor, fixture.privateEvent.title);
    await text(vendor, fixture.published.title);
    await link(vendor, vendorEvent(fixture.privateEvent));
    await text(vendor, 'เลือกบูธสำหรับร้านค้า');
    await text(vendor, 'บูธ A1');
    await openWithinApp(vendor, vendorEvent(fixture.published));
    await text(vendor, 'บูธ A1');
    await openWithinApp(vendor, vendorEvent(fixture.closed));
    await text(vendor, 'ขณะนี้อีเวนต์ไม่ได้อยู่ในช่วงเปิดรับจองบูธ');
    pass('Vendor discovery and actual booths for VENDOR_OPEN and PUBLISHED plus closed window');

    await openWithinApp(vendor, edit);
    await text(vendor, fixture.originalCategory);
    await field(vendor, '#shopName', 'ร้านทดสอบที่บันทึกจริง');
    await field(vendor, '#logoUrl', 'http://example.invalid/rejected.png');
    await button(vendor, 'บันทึกข้อมูลร้าน');
    await text(vendor, 'URL รูปภาพต้องเป็น HTTPS');
    await field(vendor, '#logoUrl', '');
    await button(vendor, 'บันทึกข้อมูลร้าน');
    await text(vendor, 'บันทึกข้อมูลร้านค้าเรียบร้อยแล้ว');
    await send('Page.reload', {}, vendor);
    await text(vendor, 'ร้านทดสอบที่บันทึกจริง');
    assert.equal((await prisma.vendor_profiles.findUniqueOrThrow({ where: { id: BigInt(fixture.vendorId) } })).shop_name, 'ร้านทดสอบที่บันทึกจริง');
    pass('Vendor profile validates mutation, saves and reloads real values');

    await button(vendor, fixture.originalCategory);
    await button(vendor, fixture.replacementCategory);
    await button(vendor, 'บันทึกข้อมูลร้าน');
    await text(vendor, 'บันทึกข้อมูลร้านค้าเรียบร้อยแล้ว');
    await send('Page.reload', {}, vendor);
    await waitFor(() => evaluate(vendor, `[...document.querySelectorAll('[aria-pressed=true]')].some(button => button.innerText === ${JSON.stringify(fixture.replacementCategory)})`), 'persisted active category');
    await link(vendor, '/vendor-search-event');
    await text(vendor, fixture.published.title);
    await text(vendor, publishEvent.title);
    assert.ok(!await evaluate(vendor, `document.body.innerText.includes(${JSON.stringify(fixture.privateEvent.title)})`));
    await openWithinApp(vendor, vendorEvent(fixture.privateEvent));
    await text(vendor, 'หมวดหมู่ร้านค้าของคุณไม่ตรงกับหมวดหมู่ที่อีเวนต์เปิดรับ');
    assert.equal((await prisma.vendor_applications.findUniqueOrThrow({ where: { id: fixture.applicationId } })).status, 'PAID_PENDING_REVIEW');
    pass('Category changes persist, update search eligibility and preserve the existing application');

    await openWithinApp(vendor, shop);
    await text(vendor, 'ร้านนี้ยังไม่มีสินค้า');
    await button(vendor, '+ เพิ่มสินค้าใหม่');
    await field(vendor, '#vendor-product-name', 'ชามะนาว');
    await field(vendor, '#vendor-product-price', '19.99');
    await button(vendor, 'บันทึกสินค้า');
    await text(vendor, 'ชามะนาว');
    await button(vendor, 'แก้ไข');
    await field(vendor, '#vendor-product-name', 'ชามะนาวสูตรใหม่');
    await button(vendor, 'บันทึกสินค้า');
    await text(vendor, 'ชามะนาวสูตรใหม่');
    await button(vendor, 'ซ่อน');
    await button(vendor, 'แสดง');
    await waitFor(() => evaluate(vendor, "document.querySelector('article')?.innerText.includes('แสดงอยู่')"), 'product restored');
    await send('Page.reload', {}, vendor);
    await text(vendor, 'ชามะนาวสูตรใหม่');
    await click(vendor, 'button[aria-label="ลบสินค้า"]');
    await text(vendor, 'ร้านนี้ยังไม่มีสินค้า');
    assert.equal(await prisma.vendor_products.count({ where: { vendor_profile_id: BigInt(fixture.vendorId) } }), 0);
    pass('Product create, decimal price, edit, hide, restore, reload and delete');

    const organizer = await chrome.tab(await chrome.context());
    await go(organizer, '/login');
    await login(organizer, 'organizer');
    await route(organizer, '/');
    await link(organizer, '/organizer/dashboard/' + fixture.organizerId);
    await text(organizer, publishEvent.title);
    await text(organizer, 'Integration organizer');
    await waitFor(() => evaluate(organizer, "document.querySelectorAll('[aria-label=สรุปสถิติ] article').length === 4"), 'original organizer summary cards');
    await waitFor(() => evaluate(organizer, "Boolean(document.querySelector('[aria-label=\"อีเวนต์ถัดไป\"] a[href^=\"/organizer/event/details/\"]'))"), 'owned next-event link');
    await link(organizer, '/organizer/events/' + fixture.organizerId);
    await text(organizer, publishEvent.title);
    await link(organizer, workspace(publishEvent));
    await text(organizer, 'ภาพรวมอีเวนต์');
    await link(organizer, workspace(publishEvent, 'booths'));
    await text(organizer, 'M3-A01');
    await text(organizer, 'โซนงานฝีมือ');
    await link(organizer, workspace(publishEvent, 'map'));
    await text(organizer, 'แผนผังบูธ');
    await text(organizer, 'ยังไม่มีแผนผังสำหรับอีเวนต์นี้');
    await link(organizer, workspace(publishEvent, 'tickets'));
    await text(organizer, 'บัตรทดสอบสำหรับผู้จัดงาน');
    await link(organizer, workspace(publishEvent, 'vendors'));
    await text(organizer, 'M3-A02');
    await field(organizer, 'select', 'PAID_PENDING_REVIEW');
    await button(organizer, 'ดูรายละเอียดใบสมัคร');
    await text(organizer, 'ใบสมัครเก่าก่อนเปลี่ยนหมวดร้าน');
    await link(organizer, '/organizer/history/' + fixture.organizerId);
    await text(organizer, fixture.history.title);
    await link(organizer, '/organizer/profile/' + fixture.organizerId);
    await text(organizer, 'Integration organizer');
    pass('Organizer Dashboard, My Events, Booths, Map, Tickets, Applications, History and Profile');

    const other = await chrome.tab(await chrome.context());
    await go(other, '/login');
    await login(other, 'otherOrganizer');
    await route(other, '/');
    for (const section of ['', 'booths', 'tickets', 'vendors']) {
        await openWithinApp(other, workspace(publishEvent, section));
        await text(other, 'ไม่พบอีเวนต์ที่ต้องการ');
        assert.ok(!await evaluate(other, `document.body.innerText.includes(${JSON.stringify(publishEvent.title)})`));
    }
    assert.equal(browserControls.reads.get('/api/organizer/events/' + publishEvent.id), 404);
    await openWithinApp(other, '/organizer/events/' + fixture.otherProfileId);
    await text(other, fixture.otherEvent.title);
    pass('Unrelated Organizer cannot read event workspace URLs and can read own assigned event');

    const guest = await chrome.tab(await chrome.context());
    await go(guest, guestEvent(publishEvent));
    await text(guest, 'ไม่พบอีเวนต์');
    await openWithinApp(organizer, workspace(publishEvent));
    await text(organizer, 'เผยแพร่อีเวนต์');
    browserControls.losePublicationResponse = true;
    await button(organizer, 'เผยแพร่อีเวนต์');
    await text(organizer, 'ยังยืนยันผลการเผยแพร่ไม่ได้');
    const publishedAt = await prisma.events.findUniqueOrThrow({ where: { id: BigInt(publishEvent.id) }, select: { published_at: true } });
    assert.ok(publishedAt.published_at);
    await button(organizer, 'เผยแพร่อีเวนต์');
    await text(organizer, 'เผยแพร่เมื่อ');
    assert.equal(browserControls.publicationKeys.length, 2);
    assert.ok(browserControls.publicationKeys[0]);
    assert.equal(browserControls.publicationKeys[0], browserControls.publicationKeys[1]);
    assert.deepEqual(await prisma.events.findUniqueOrThrow({ where: { id: BigInt(publishEvent.id) }, select: { published_at: true } }), publishedAt);
    await send('Page.reload', {}, guest);
    await text(guest, publishEvent.title);
    await openWithinApp(vendor, vendorEvent(publishEvent));
    await text(vendor, 'บูธ M3-A01');
    assert.ok(await evaluate(vendor, "Array.from(document.querySelectorAll('button')).some(button => !button.disabled && button.innerText.includes('เลือกบูธ'))"));
    pass('Publication commits once after lost response, becomes public and keeps eligible Vendor booth access');

    await logout(vendor);
    await openWithinApp(vendor, '/login');
    await login(vendor, 'visitor');
    await route(vendor, '/');
    await openWithinApp(vendor, guestEvent(publishEvent));
    await text(vendor, publishEvent.title);
    assert.ok(!await evaluate(vendor, "document.body.innerText.includes('ร้านทดสอบที่บันทึกจริง')"));
    await openWithinApp(vendor, shop, '/403');
    await openWithinApp(vendor, workspace(publishEvent), '/403');
    await openWithinApp(vendor, '/favorites');
    await text(vendor, 'ยังไม่มีรายการโปรด');
    await logout(vendor);
    await openWithinApp(vendor, '/login');
    await login(vendor, 'organizer');
    await route(vendor, '/');
    await link(vendor, '/organizer/events/' + fixture.organizerId);
    await link(vendor, '/organizer/profile/' + fixture.organizerId);
    await text(vendor, 'Integration organizer');
    assert.ok(!await evaluate(vendor, "document.body.innerText.includes('ร้านทดสอบที่บันทึกจริง')"));
    pass('Same-tab Vendor → Visitor → Organizer switching enforces route roles and clears previous data');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, organizer);
    await openWithinApp(organizer, workspace(publishEvent, 'booths'));
    await text(organizer, 'M3-A01');
    assert.ok(await evaluate(organizer, 'document.documentElement.scrollWidth <= innerWidth + 2'));
    browserControls.failPath = '/api/organizer/events/' + publishEvent.id;
    await openWithinApp(organizer, workspace(publishEvent, 'tickets'));
    await text(organizer, 'โหลดข้อมูลไม่สำเร็จ');
    browserControls.failPath = null;
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, organizer);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' }, organizer);
    await evaluate(organizer, "[...document.querySelectorAll('button')].find(button => button.innerText === 'ลองอีกครั้ง').focus()");
    assert.ok(await evaluate(organizer, "document.activeElement.matches('button:focus-visible')"));
    await button(organizer, 'ลองอีกครั้ง');
    await text(organizer, 'บัตรทดสอบสำหรับผู้จัดงาน');
    assert.ok(await evaluate(organizer, 'document.documentElement.scrollWidth <= innerWidth + 2'));
    pass('Mobile inventory and long Thai titles stay readable; keyboard focus and API retry');

    console.log(`M3 browser checks: ${passed} passed`);
}
