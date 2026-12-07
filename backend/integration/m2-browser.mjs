import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { connectLocalTestDatabase } from './local-test-database.js';
import { startChrome, waitFor } from './chrome-test-client.mjs';
import { createPublicVisitorFixtures } from './public-visitor-fixtures.js';
import { createBrowserScenario } from './seed-m2-browser.mjs';
import { createOrganizerVendorBrowserScenario } from './seed-m3-browser.mjs';
import { runOrganizerVendorBrowser } from './m3-organizer-vendor-browser.mjs';
import { createReservationBrowserScenario } from './seed-m4-browser.mjs';
import { runReservationBrowser } from './m4-reservation-browser.mjs';
import { createPaymentBrowserScenario } from './seed-m5-browser.mjs';
import { runFinanceBrowser } from './m6-finance-browser.mjs';
import { runSupportingBrowser } from './m7-supporting-browser.mjs';
import { runPaymentBrowser } from './m5-payment-browser.mjs';

const [runDirectory, apiPort, vitePort, browserPort, suite = 'm2', mode] = process.argv.slice(2);
const prisma = await connectLocalTestDatabase();
const seed = {
    m2: createBrowserScenario, m3: createOrganizerVendorBrowserScenario,
    m4: createReservationBrowserScenario, m5: createPaymentBrowserScenario,
    m6: createPaymentBrowserScenario, 'm6-disabled': createPaymentBrowserScenario,
    m7: createPaymentBrowserScenario, 'm7-disabled': createPaymentBrowserScenario,
}[suite];
const { fixture, cleanup: cleanupScenario } = await seed(prisma).catch(async error => {
    await prisma.$disconnect();
    throw error;
});
const cleanup = ['m6', 'm7', 'm7-disabled'].includes(suite) ? async () => {} : cleanupScenario; // Keep immutable M6 evidence in the disposable cluster.
const origin = `http://127.0.0.1:${browserPort}`;
const refreshTimeline = [];
const bookings = [];
const cancellationKeys = [];
const observedQr = new Set();
const favoriteMethods = [];
const eventReads = new Map();
const browserControls = {
    failPath: null, losePublicationResponse: false, publicationKeys: [], reads: new Map(),
    loseVendorReservation: false, vendorReservationKeys: [], paymentWrites: 0, deferredRead: null,
    losePaymentResponse: false, paymentKeys: [], browserWebhookWrites: 0,
    loseReviewResponse: false, reviewKeys: [], loseCheckInResponse: false,
};
let loseBookingResponse = false;
let holdBookingResponse;
let failDiscovery = false;
let failFavorite;
let loseCancellationResponse = false;
let rejectOrderRead = false;
let orderReads = 0;

const gateway = createServer(async (incoming, response) => {
    const path = incoming.url;
    const deferred = browserControls.deferredRead;
    if (deferred?.path === path && incoming.method === (deferred.method ?? 'GET')) {
        deferred.entered?.();
        await deferred.ready;
    }
    if (browserControls.failPath === path || (browserControls.failBookingDetail
        && incoming.method === 'GET' && /^\/api\/ticket-orders\/\d+$/.test(path))) {
        incoming.resume();
        response.writeHead(503, { 'Content-Type': 'application/json' }).end('{}');
        return;
    }
    const authAction = /^\/api\/auth\/(refresh|logout)$/.exec(path)?.[1];
    if (authAction) refreshTimeline.push(`${authAction}:received`);
    if (authAction === 'refresh') await delay(230);
    if (path.startsWith('/api/events?') && failDiscovery) {
        response.writeHead(503, { 'Content-Type': 'application/json' }).end('{}');
        return;
    }
    if (path.startsWith('/api/me/favorites/') && ['PUT', 'DELETE'].includes(incoming.method)) {
        favoriteMethods.push(incoming.method);
        if (incoming.method === failFavorite) {
            response.writeHead(503, { 'Content-Type': 'application/json' }).end('{}');
            return;
        }
    }
    if (path.startsWith('/api/me/ticket-orders?') && path.includes('status=CONFIRMED')) {
        orderReads++;
        if (rejectOrderRead) {
            rejectOrderRead = false;
            response.writeHead(401, { 'Content-Type': 'application/json' }).end('{"error":"TOKEN_EXPIRED"}');
            return;
        }
    }
    if (/^\/api\/ticket-orders\/\d+\/cancel$/.test(path) && incoming.method === 'POST') {
        cancellationKeys.push(incoming.headers['idempotency-key']);
        if (loseCancellationResponse) {
            loseCancellationResponse = false;
            incoming.resume();
            response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}');
            return;
        }
    }

    const isBooking = path === '/api/ticket-orders' && incoming.method === 'POST';
    if (isBooking && holdBookingResponse) {
        const failure = holdBookingResponse;
        holdBookingResponse = undefined;
        incoming.resume();
        response.writeHead(failure.status, { 'Content-Type': 'application/json', ...(failure.headers ?? {}) })
            .end(JSON.stringify({ error: failure.code }));
        return;
    }
    const isPublication = /^\/api\/organizer\/events\/\d+\/publish$/.test(path) && incoming.method === 'POST';
    const isVendorBooking = path === '/api/vendor-applications' && incoming.method === 'POST';
    if (isVendorBooking) browserControls.vendorReservationKeys.push(incoming.headers['idempotency-key']);
    const isReview = /^\/api\/vendor-applications\/\d+\/(approve|reject)$/.test(path) && incoming.method === 'POST';
    if (isReview) browserControls.reviewKeys.push(incoming.headers['idempotency-key']);
    const isPayment = path === '/api/payments' && incoming.method === 'POST';
    if (isPayment) {
        browserControls.paymentWrites++;
        browserControls.paymentKeys.push(incoming.headers['idempotency-key']);
    }
    if (path === '/api/payments/webhook' && incoming.method === 'POST') browserControls.browserWebhookWrites++;
    if (isPublication) browserControls.publicationKeys.push(incoming.headers['idempotency-key']);
    const isTicketDetail = /^\/api\/tickets\/\d+$/.test(path);
    const headers = { ...incoming.headers };
    if (isTicketDetail || path === '/login?m2-return=unsafe') delete headers['accept-encoding'];
    const api = path.startsWith('/api/');
    const call = request({
        hostname: api ? 'localhost' : '127.0.0.1',
        port: api ? apiPort : vitePort,
        method: incoming.method, path, headers,
    }, upstream => {
        if (suite !== 'm2' && api) browserControls.reads.set(path, upstream.statusCode);
        if (browserControls.loseCheckInResponse && incoming.method === 'POST'
            && /^\/api\/organizer\/events\/\d+\/check-ins$/.test(path) && upstream.statusCode === 200) {
            browserControls.loseCheckInResponse = false;
            upstream.resume();
            upstream.once('end', () => response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}'));
            return;
        }
        if (isReview && browserControls.loseReviewResponse && upstream.statusCode === 200) {
            browserControls.loseReviewResponse = false;
            upstream.resume();
            upstream.once('end', () => response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}'));
            return;
        }
        if (isPayment && browserControls.losePaymentResponse && upstream.statusCode === 201) {
            browserControls.losePaymentResponse = false;
            upstream.resume();
            upstream.once('end', () => response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}'));
            return;
        }
        if (isVendorBooking && browserControls.loseVendorReservation && upstream.statusCode === 201) {
            browserControls.loseVendorReservation = false;
            upstream.resume();
            upstream.once('end', () => response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}'));
            return;
        }
        if (isPublication && browserControls.losePublicationResponse && upstream.statusCode === 200) {
            browserControls.losePublicationResponse = false;
            upstream.resume();
            upstream.once('end', () => response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}'));
            return;
        }
        if (api && upstream.statusCode === 429) {
            console.warn('Loopback browser reached an API rate limit');
        }
        if (path.startsWith('/api/events/by-slug/')) {
            const reads = eventReads.get(path) ?? [];
            reads.push(upstream.statusCode);
            eventReads.set(path, reads);
        }
        if (authAction) refreshTimeline.push(`${authAction}:${upstream.statusCode}`);
        if (isBooking && loseBookingResponse && upstream.statusCode === 201) {
            loseBookingResponse = false;
            upstream.resume();
            upstream.once('end', () => response.writeHead(502, { 'Content-Type': 'application/json' }).end('{}'));
            return;
        }
        if (isTicketDetail || path === '/login?m2-return=unsafe') {
            let body = '';
            upstream.setEncoding('utf8');
            upstream.on('data', chunk => { body += chunk; });
            upstream.on('end', () => {
                const replyHeaders = { ...upstream.headers };
                delete replyHeaders['content-length'];
                if (isTicketDetail && upstream.statusCode === 200) {
                    const { qrToken } = JSON.parse(body).data;
                    if (qrToken) observedQr.add(qrToken);
                } else if (path === '/login?m2-return=unsafe' && upstream.statusCode === 200) {
                    const state = JSON.stringify({ idx: 0, usr: { returnTo: '/\t/external.invalid' } });
                    body = body.replace('<head>', `<head><script>history.replaceState(${state}, '')</script>`);
                }
                response.writeHead(upstream.statusCode, replyHeaders).end(body);
            });
            return;
        }
        response.writeHead(upstream.statusCode, upstream.headers);
        upstream.pipe(response);
    });
    call.on('error', () => {
        if (!response.headersSent) response.writeHead(502);
        response.end();
    });
    if (isBooking) {
        let body = '';
        incoming.setEncoding('utf8');
        incoming.on('data', chunk => { body += chunk; });
        incoming.on('end', () => {
            bookings.push({ key: headers['idempotency-key'], body });
            call.end(body);
        });
    } else {
        incoming.pipe(call);
    }
});

let chrome;
async function runBrowser() {
    gateway.listen(Number(browserPort), '127.0.0.1');
    await once(gateway, 'listening');
    const profile = mode === 'm2-auth-regression' ? 'chrome-auth' : 'chrome';
    chrome = await startChrome(`${runDirectory}/${profile}`);
    const { evaluate, send } = chrome;

    async function go(tab, path) {
        const result = await send('Page.navigate', { url: origin + path }, tab);
        if (result.errorText) throw new Error(result.errorText);
    }

    function text(tab, value) {
        return waitFor(
            () => evaluate(tab, `document.body?.innerText.includes(${JSON.stringify(value)})`),
            value,
        );
    }

    function route(tab, path) {
        return waitFor(
            () => evaluate(tab, `location.pathname + location.search + location.hash === ${JSON.stringify(path)}`),
            path,
        );
    }

    function click(tab, selector) {
        return waitFor(() => evaluate(tab, `(() => {
            const element = document.querySelector(${JSON.stringify(selector)});
            if (!element || element.disabled) return false;
            element.click();
            return true;
        })()`), selector);
    }

    function button(tab, label) {
        return waitFor(() => evaluate(tab, `(() => {
            const button = [...document.querySelectorAll('button')].find(
                element => element.innerText.trim() === ${JSON.stringify(label)} && !element.disabled,
            );
            if (!button) return false;
            button.click();
            return true;
        })()`), label);
    }

    function field(tab, selector, value) {
        return evaluate(tab, `(() => {
            const input = document.querySelector(${JSON.stringify(selector)});
            const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set;
            setter.call(input, ${JSON.stringify(value)});
            input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        })()`);
    }

    async function login(tab, role) {
        await waitFor(() => evaluate(tab, "Boolean(document.querySelector('input[name=email]'))"), 'login form');
        await field(tab, 'input[name=email]', fixture.accounts[role]);
        await field(tab, 'input[name=password]', fixture.password);
        await click(tab, 'button[type=submit]');
    }

    async function logout(tab) {
        await click(tab, '.eh-account-trigger');
        await button(tab, 'ออกจากระบบ');
        await route(tab, '/');
        await text(tab, 'Contact Us');
    }

    async function pickTicket(tab, name) {
        await text(tab, name);
        const selected = await evaluate(tab, `(() => {
            const card = [...document.querySelectorAll('label')].find(label => label.innerText.includes(${JSON.stringify(name)}));
            const radio = card?.querySelector('input[type=radio]:not(:disabled)');
            if (!radio) return false;
            radio.click();
            return true;
        })()`);
        assert.equal(selected, true, 'Ticket must be selectable');
    }

    const eventPath = slug => '/events/' + slug;
    const ticketsPath = slug => eventPath(slug) + '/tickets';

    async function openWithinApp(tab, path, expectedPath = path) {
        await evaluate(tab, `(() => {
            history.pushState({ ...history.state, usr: null }, '', ${JSON.stringify(path)});
            window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
        })()`);
        await route(tab, expectedPath);
    }

    async function assertVisibility(tab, isVendor = false) {
        const visibleEvents = isVendor ? [...fixture.publicEvents, fixture.privateVendor] : fixture.publicEvents;
        const hiddenEvents = [fixture.draft, fixture.unpublishedCancellation, ...(!isVendor ? [fixture.privateVendor] : [])];
        for (const [events, status] of [[visibleEvents, 200], [hiddenEvents, 404]]) {
            for (const event of events) {
                const apiPath = '/api/events/by-slug/' + event.slug;
                const reads = eventReads.get(apiPath)?.length ?? 0;
                await openWithinApp(tab, eventPath(event.slug));
                await waitFor(() => (eventReads.get(apiPath)?.length ?? 0) > reads, 'event detail request');
                assert.equal(eventReads.get(apiPath).at(-1), status, 'Event visibility response status');
                await text(tab, status === 200 ? event.title : 'ไม่พบอีเวนต์');
            }
        }
    }

    if (mode === 'm7-booking-browser') {
        const test = createPublicVisitorFixtures(prisma, 'synthetic-no-login');
        try {
            const profile = await prisma.organizer_profiles.findUniqueOrThrow({ where: { id: (await prisma.events.findUniqueOrThrow({ where: { slug: fixture.paid.slug } })).organizer_profile_id } });
            const event = await test.event(profile, { title: 'M7 booking recovery fixture' });
            const type = await test.ticketType(event, { price: '250.00', name: 'General Admission (1-Day Pass)' });
            const bookingPath = ticketsPath(event.slug);
            const buyer = await chrome.tab(await chrome.context());
            await go(buyer, '/login');
            await login(buyer, 'visitor');
            await route(buyer, '/');
            await openWithinApp(buyer, bookingPath);
            await pickTicket(buyer, type.name);
            holdBookingResponse = { status: 500, code: 'INTERNAL_SERVER_ERROR' };
            await button(buyer, 'ยืนยันการสั่งซื้อ');
            await text(buyer, 'ยังไม่สามารถยืนยันผลการจองได้');
            const saved = `eventhub:ticket-booking:${fixture.visitorId}:${event.slug}`;
            const readSaved = () => evaluate(buyer, `JSON.parse(sessionStorage.getItem(${JSON.stringify(saved)}))`);
            const original = await readSaved();
            assert.equal(original.ticketTypeId, String(type.id));
            holdBookingResponse = { status: 409, code: 'REQUEST_IN_PROGRESS', headers: { 'Retry-After': '1' } };
            await button(buyer, 'ตรวจสอบผลการจองเดิม');
            await text(buyer, 'ระบบกำลังตรวจสอบคำขอนี้');
            assert.equal((await readSaved()).idempotencyKey, original.idempotencyKey);
            assert.equal(await prisma.ticket_orders.count({ where: { event_id: event.id } }), 0);
            await send('Page.reload', {}, buyer);
            await text(buyer, 'มีคำขอจองค้างอยู่');
            const lostDetail = `/api/ticket-orders/`;
            // Hide the detail response only, after the attempt has committed and returned its ID.
            browserControls.failBookingDetail = lostDetail;
            await button(buyer, 'ตรวจสอบผลการจองเดิม');
            await text(buyer, 'พบเลขคำสั่งซื้อแล้ว แต่ยังตรวจสอบสถานะล่าสุดไม่ได้');
            const pinned = await readSaved();
            assert.equal(pinned.idempotencyKey, original.idempotencyKey);
            assert.ok(pinned.orderId);
            const firstSaved = await prisma.ticket_orders.findUniqueOrThrow({ where: { id: BigInt(pinned.orderId) } });
            browserControls.failBookingDetail = null;
            const entered = Promise.withResolvers();
            const release = Promise.withResolvers();
            let detailEntered = false;
            entered.promise.then(() => { detailEntered = true; });
            browserControls.deferredRead = { path: `/api/ticket-orders/${pinned.orderId}`,
                entered: entered.resolve, ready: release.promise };
            try {
                await button(buyer, 'ตรวจสอบผลการจองเดิม');
                await waitFor(() => detailEntered, 'original scoped Order detail reached the gateway');
                await logout(buyer);
                await openWithinApp(buyer, '/login');
                await login(buyer, 'other');
                await route(buyer, '/');
                await openWithinApp(buyer, bookingPath);
                await pickTicket(buyer, type.name);
                assert.ok(!await evaluate(buyer, "document.body.innerText.includes('มีคำขอจองค้างอยู่')"));
            } finally {
                release.resolve();
                browserControls.deferredRead = null;
            }
            assert.equal((await readSaved()).idempotencyKey, original.idempotencyKey);
            await route(buyer, bookingPath);
            await logout(buyer);
            await openWithinApp(buyer, '/login');
            await login(buyer, 'visitor');
            await route(buyer, '/');
            await openWithinApp(buyer, '/events');
            await openWithinApp(buyer, bookingPath);
            await button(buyer, 'ตรวจสอบผลการจองเดิม');
            await route(buyer, `/orders/${pinned.orderId}`);
            await text(buyer, 'การชำระเงินค่าตั๋วปิดอยู่');
            assert.equal(await readSaved(), null);
            assert.equal(await prisma.ticket_orders.count({ where: { event_id: event.id } }), 1);
            assert.equal(await prisma.tickets.count({ where: { event_id: event.id } }), 0);
            assert.equal(firstSaved.total_amount.toFixed(2), '250.00');
            assert.deepEqual(await prisma.ticket_orders.findUniqueOrThrow({ where: { id: firstSaved.id } }), firstSaved);
            console.log('PASS M7 paid booking preserves one key and deadline through HTTP 500, in-progress, reload, detail failure and account switching');
            console.log('M7.0 booking browser checks: 1 passed');
        } finally {
            await test.cleanup();
        }
        return;
    }

    if (mode === 'm2-auth-regression') {
        const visitorContext = await chrome.context();
        const visitor = await chrome.tab(visitorContext);
        await go(visitor, '/login');
        await login(visitor, 'visitor');
        await route(visitor, '/');

        await openWithinApp(visitor, '/orders');
        await text(visitor, 'รายการ');
        refreshTimeline.length = 0;
        rejectOrderRead = true;
        const priorReads = orderReads;
        await field(visitor, 'select', 'CONFIRMED');
        await waitFor(() => orderReads - priorReads >= 2, 'token refresh and retried order request');
        assert.equal(orderReads - priorReads, 2);
        assert.deepEqual(refreshTimeline, ['refresh:received', 'refresh:200']);

        const firstTab = await chrome.tab(visitorContext);
        const secondTab = await chrome.tab(visitorContext);
        refreshTimeline.length = 0;
        await Promise.all([go(firstTab, '/profile'), go(secondTab, '/profile')]);
        await Promise.all([text(firstTab, 'โปรไฟล์ของฉัน'), text(secondTab, 'โปรไฟล์ของฉัน')]);
        assert.deepEqual(refreshTimeline, ['refresh:received', 'refresh:200', 'refresh:received', 'refresh:200']);

        const pendingTab = await chrome.tab(visitorContext);
        refreshTimeline.length = 0;
        await go(pendingTab, '/profile');
        await waitFor(() => refreshTimeline.includes('refresh:received'), 'in-flight refresh before logout');
        await logout(firstTab);
        await route(pendingTab, '/login');
        assert.deepEqual(refreshTimeline, ['refresh:received', 'refresh:200', 'logout:received', 'logout:204']);
        await send('Page.reload', {}, firstTab);
        await text(firstTab, 'Contact Us');
        console.log('PASS M1 StrictMode session restore, token refresh, multi-tab queue and logout during refresh');
        console.log('M2 auth browser checks: 1 passed');
        return;
    }

    if (suite !== 'm2') {
        const runSuite = { m3: runOrganizerVendorBrowser, m4: runReservationBrowser, m5: runPaymentBrowser, m6: runFinanceBrowser, 'm6-disabled': runFinanceBrowser, m7: runSupportingBrowser, 'm7-disabled': runSupportingBrowser }[suite];
        await runSuite({
            chrome, fixture, prisma, browserControls, go, text, route, click, button, field, login, logout, openWithinApp,
            pickTicket, runDirectory, apiPort, browserPort, disabled: suite.endsWith('-disabled'),
        });
        return;
    }

    const visitorContext = await chrome.context();
    const visitor = await chrome.tab(visitorContext);
    let passed = 0;

    function pass(label) {
        passed++;
        console.log(`PASS ${label}`);
    }

    await go(visitor, '/');
    await text(visitor, 'Contact Us');
    await field(visitor, '#home-search', fixture.free.slug);
    await evaluate(visitor, "document.getElementById('upcoming-events').scrollIntoView()");
    await waitFor(() => evaluate(visitor, "document.querySelector('.eh-public-search-trigger').dataset.docked === 'true'"), 'Home search docks');
    await click(visitor, '.eh-public-search-trigger');
    await waitFor(() => evaluate(visitor, `document.activeElement.id === 'nav-event-query' && document.activeElement.value === ${JSON.stringify(fixture.free.slug)}`), 'search dialog keeps the typed query and receives focus');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, visitor);
    await waitFor(() => evaluate(visitor, "!document.getElementById('nav-search-panel').open"), 'Escape closes Home search');
    await evaluate(visitor, 'window.scrollTo(0, 0)');
    await waitFor(() => evaluate(visitor, "!document.getElementById('home-search').closest('form').inert"), 'Home search returns to the Hero');
    await click(visitor, 'form:has(#home-search) button[type=submit]');
    await text(visitor, fixture.free.title);
    await click(visitor, 'a[href^="/events?q="]');
    await text(visitor, 'พบ 1 งาน');
    assert.equal(await evaluate(visitor, "document.querySelector('#events-title').textContent"), 'อีเวนต์ทั้งหมด');
    assert.equal(await evaluate(visitor, "document.querySelector('.eh-event-card a[href$=\"/tickets\"]')"), null);
    await click(visitor, `a[href="${eventPath(fixture.free.slug)}"]`);
    await route(visitor, eventPath(fixture.free.slug));
    await text(visitor, fixture.free.title);
    await send('Input.dispatchKeyEvent', {
        type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9,
    }, visitor);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab' }, visitor);
    await evaluate(visitor, `document.querySelector('a[href="${ticketsPath(fixture.free.slug)}"]').focus()`);
    assert.ok(await evaluate(visitor, "document.activeElement.matches('a:focus-visible')"));
    await send('Input.dispatchKeyEvent', {
        type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13,
    }, visitor);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' }, visitor);
    await route(visitor, '/login');
    await login(visitor, 'visitor');
    await route(visitor, ticketsPath(fixture.free.slug));
    await text(visitor, 'Browser free ticket');
    assert.equal(await evaluate(visitor, "document.body.innerText.includes('Contact Us')"), false);
    await go(visitor, '/profile');
    await text(visitor, fixture.accounts.visitor);
    pass('Guest search docking and keyboard behavior, booking action, Login return and authenticated profile');

    const purchasePath = '/events?intent=purchase';
    await click(visitor, `a[href="${purchasePath}"]`);
    await route(visitor, purchasePath);
    await text(visitor, 'การซื้อบัตร');
    await text(visitor, 'หน้า 1 จาก 2');
    await click(visitor, `a[href="${purchasePath}&page=2"]`);
    await route(visitor, `${purchasePath}&page=2`);
    await text(visitor, 'หน้า 2 จาก 2');
    await evaluate(visitor, 'history.back()');
    await route(visitor, purchasePath);
    await text(visitor, 'หน้า 1 จาก 2');
    await evaluate(visitor, 'history.forward()');
    await route(visitor, `${purchasePath}&page=2`);
    await text(visitor, 'หน้า 2 จาก 2');
    await waitFor(() => evaluate(visitor, `Boolean(document.querySelector('select[name=category] option[value="${fixture.categoryId}"]'))`), 'event categories');
    await field(visitor, 'select[name=category]', fixture.categoryId);
    await field(visitor, 'input[name=province]', 'Bangkok');
    await click(visitor, 'form[role=search][aria-label="ค้นหาในรายการอีเวนต์"] button[type=submit]');
    await text(visitor, 'ทั้งหมด 1 งาน');
    await text(visitor, fixture.free.title);
    assert.ok(await evaluate(visitor, "new URLSearchParams(location.search).get('intent') === 'purchase'"));
    await evaluate(visitor, `document.querySelector('a[href="${eventPath(fixture.free.slug)}"]').closest('article').scrollIntoView({ block: 'center' })`);
    await click(visitor, `a[href="${ticketsPath(fixture.free.slug)}"]`);
    await route(visitor, ticketsPath(fixture.free.slug));
    await text(visitor, 'Browser free ticket');
    pass('Distinct Visitor Purchase entry, existing ticket selection, real filters and browser history');

    if (mode === 'm89r-purchase-browser') {
        await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 1, mobile: false }, visitor);
        assert(await evaluate(visitor, `(() => {
            const logo = document.createRange();
            logo.selectNodeContents(document.querySelector('.eh-public-navbar .eh-brand'));
            const account = document.querySelector('.eh-public-navbar .eh-account');
            return logo.getBoundingClientRect().right < account.getBoundingClientRect().left
                && document.documentElement.scrollWidth <= window.innerWidth;
        })()`));
        await click(visitor, '.eh-public-navbar .eh-account-trigger');
        await text(visitor, 'โปรไฟล์ของฉัน');
        pass('Authenticated mobile header keeps the brand, menu and account controls usable');
        console.log(`M8.9R purchase browser checks: ${passed} passed`);
        return;
    }

    await openWithinApp(visitor, eventPath(fixture.free.slug));
    await text(visitor, fixture.free.title);
    const save = '[aria-label="บันทึกอีเวนต์ลงรายการโปรด"]';
    const remove = '[aria-label="นำออกจากรายการโปรด"]';
    failFavorite = 'PUT';
    await click(visitor, save);
    await text(visitor, 'ไม่สามารถจัดการรายการโปรดได้');
    failFavorite = undefined;
    const beforeSaves = favoriteMethods.length;
    await waitFor(() => evaluate(visitor, `(() => {
        const button = document.querySelector(${JSON.stringify(save)});
        if (!button || button.disabled) return false;
        button.click();
        button.click();
        return true;
    })()`), 'duplicate favorite clicks');
    await waitFor(() => evaluate(visitor, `Boolean(document.querySelector(${JSON.stringify(remove)}))`), 'favorite heart saved');
    assert.equal(favoriteMethods.length - beforeSaves, 1);
    await openWithinApp(visitor, '/favorites');
    await text(visitor, fixture.free.title);
    await send('Page.reload', {}, visitor);
    await text(visitor, fixture.free.title);
    failFavorite = 'DELETE';
    await click(visitor, remove);
    await waitFor(() => evaluate(visitor, "Array.from(document.querySelectorAll('[role=alert]')).some(alert => alert.innerText.includes('รายการโปรด'))"), 'favorite DELETE error');
    await text(visitor, fixture.free.title);
    failFavorite = undefined;
    await click(visitor, remove);
    await text(visitor, 'ยังไม่มีรายการโปรด');
    await send('Page.reload', {}, visitor);
    await text(visitor, 'ยังไม่มีรายการโปรด');
    pass('Favorite PUT/DELETE recovery, duplicate clicks and persistence across reloads');

    await openWithinApp(visitor, ticketsPath(fixture.free.slug));
    await pickTicket(visitor, 'Browser free ticket');
    loseBookingResponse = true;
    await button(visitor, 'ยืนยันการจองตั๋วฟรี');
    await text(visitor, 'ยังไม่สามารถยืนยันผลการจองได้');
    await send('Page.reload', {}, visitor);
    await text(visitor, 'ตั๋วหมด');
    await button(visitor, 'ตรวจสอบผลการจองเดิม');
    await route(visitor, '/my-tickets');
    await text(visitor, fixture.free.title);
    const replayed = bookings.slice(-2);
    assert.ok(replayed.length === 2 && replayed[0].key && replayed[0].key === replayed[1].key
        && replayed[0].body === replayed[1].body, 'Lost-response retry must preserve key and payload');

    const ownTicketPath = await waitFor(
        () => evaluate(visitor, "document.querySelector('a[href^=\"/my-tickets/\"]')?.pathname"),
        'issued ticket link',
    );
    await click(visitor, `a[href="${ownTicketPath}"]`);
    await route(visitor, ownTicketPath);
    await text(visitor, 'QR Code สำหรับเข้างาน');
    await send('Page.reload', {}, visitor);
    await text(visitor, 'QR Code สำหรับเข้างาน');
    await evaluate(visitor, 'history.back()');
    await route(visitor, '/my-tickets');
    await text(visitor, fixture.free.title);
    await evaluate(visitor, 'history.forward()');
    await route(visitor, ownTicketPath);
    await text(visitor, 'QR Code สำหรับเข้างาน');
    assert.ok(observedQr.size > 0, 'Eligible detail must include a QR credential');
    const browserPersistence = await evaluate(visitor, 'JSON.stringify({ localStorage, sessionStorage, url: location.href })');
    for (const credential of observedQr) {
        assert.ok(!browserPersistence.includes(credential), 'QR credential must stay out of storage and URL');
        assert.ok(!chrome.consoleMessages.some(message => message.includes(credential)), 'QR credential must stay out of browser logs');
    }
    pass('Free booking, lost-response replay, My Tickets, eligible QR and persistent storage privacy');

    await evaluate(visitor, `sessionStorage.setItem(
        ${JSON.stringify(`eventhub:ticket-booking:${fixture.visitorId}:${fixture.paid.slug}`)},
        JSON.stringify({
            eventId: ${JSON.stringify(fixture.paid.id)}, ticketTypeId: ${JSON.stringify(fixture.paid.ticketTypeId)},
            idempotencyKey: crypto.randomUUID(), requestedAt: Date.now() - 25 * 60 * 60 * 1000,
        }),
    )`);
    await openWithinApp(visitor, ticketsPath(fixture.paid.slug));
    const priorBookings = bookings.length;
    await button(visitor, 'ตรวจสอบผลการจองเดิม');
    await text(visitor, 'หมดเวลาตรวจสอบคำขอเดิม');
    assert.equal(bookings.length, priorBookings, 'A stale checkout key must not create a new booking');
    pass('Stale browser request key stops without submitting a different booking');
    await pickTicket(visitor, 'Browser paid ticket');
    await button(visitor, 'ยืนยันการสั่งซื้อ');
    await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่');
    const paidOrderPath = await evaluate(visitor, 'location.pathname');
    const timer = () => evaluate(visitor, "document.querySelector('.tabular-nums')?.innerText");
    const toSeconds = value => value.split(':').map(Number).reduce((minutes, part) => 60 * minutes + part, 0);
    const beforeTime = toSeconds(await waitFor(timer, 'reservation timer'));
    await send('Page.reload', {}, visitor);
    await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่');
    assert.ok(toSeconds(await waitFor(timer, 'reloaded reservation timer')) <= beforeTime);
    loseCancellationResponse = true;
    await button(visitor, 'ยกเลิกคำสั่งซื้อ');
    await text(visitor, 'ไม่สามารถดำเนินการได้');
    await send('Page.reload', {}, visitor);
    await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่');
    await button(visitor, 'ยกเลิกคำสั่งซื้อ');
    await text(visitor, 'คำสั่งซื้อนี้ถูกยกเลิกแล้ว');
    assert.ok(cancellationKeys.length === 2 && cancellationKeys[0]
        && cancellationKeys[0] === cancellationKeys[1], 'Cancellation retry must preserve its key across reload');
    await click(visitor, 'a[href^="/orders?eventId="]');
    await route(visitor, `/orders?eventId=${fixture.paid.id}`);
    await text(visitor, 'แสดงคำสั่งซื้อทุกอีเวนต์');
    await text(visitor, 'ยกเลิกแล้ว');
    pass('Paid countdown, cancellation retry across reload and event-filtered order history');

    await prisma.ticket_orders.update({
        where: { id: BigInt(fixture.expiredOrderId) },
        data: { payment_due_at: new Date(Date.now() + 5000) },
    });
    await go(visitor, `/orders/${fixture.expiredOrderId}`);
    await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่');
    await text(visitor, 'เวลาถือสิทธิ์หมดลง');
    assert.equal(await evaluate(visitor, "document.body.innerText.includes('ยกเลิกคำสั่งซื้อ')"), false);
    await openWithinApp(visitor, ticketsPath(fixture.reserved.slug));
    await pickTicket(visitor, 'Browser expiring ticket');
    await button(visitor, 'ยืนยันการสั่งซื้อ');
    await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่');
    await openWithinApp(visitor, ticketsPath(fixture.soldOut.slug));
    await text(visitor, 'ตั๋วหมด');
    assert.equal(await evaluate(visitor, "Boolean(document.querySelector('input[type=radio]:disabled'))"), true);
    pass('Expired reservation display, eligible rebooking and explicit SOLD_OUT remains closed');

    await go(visitor, `/orders/${fixture.otherOrderId}`);
    await text(visitor, 'Ticket order was not found');
    await go(visitor, `/my-tickets/${fixture.otherTicketId}`);
    await text(visitor, 'ไม่พบตั๋วที่ต้องการ');
    await go(visitor, eventPath(fixture.privateVendor.slug));
    await text(visitor, 'ไม่พบอีเวนต์');
    await openWithinApp(visitor, '/organizer/events/1', '/403');
    await assertVisibility(visitor);
    pass('Visitor denied other accounts’ orders/tickets, hidden event and Organizer route');

    await openWithinApp(visitor, eventPath(fixture.free.slug));
    await click(visitor, save);
    await waitFor(() => evaluate(visitor, `Boolean(document.querySelector(${JSON.stringify(remove)}))`), 'favorite before logout');
    await logout(visitor);
    await openWithinApp(visitor, '/favorites', '/login');
    await login(visitor, 'other');
    await route(visitor, '/favorites');
    await text(visitor, 'ยังไม่มีรายการโปรด');
    await openWithinApp(visitor, ticketsPath(fixture.paid.slug));
    await pickTicket(visitor, 'Browser paid ticket');
    await button(visitor, 'ยืนยันการสั่งซื้อ');
    await text(visitor, 'การชำระเงินค่าตั๋วปิดอยู่');
    assert.notEqual(await evaluate(visitor, 'location.pathname'), paidOrderPath);
    pass('Account switching clears favorite state and another Visitor can reserve released capacity');

    await send('Emulation.setDeviceMetricsOverride', {
        width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    }, visitor);
    await go(visitor, `/my-tickets/${fixture.otherTicketId}`);
    await text(visitor, 'QR Code สำหรับเข้างาน');
    assert.ok(await evaluate(visitor, `(() => {
        const qr = [...document.querySelectorAll('svg')].find(node => node.textContent.includes('QR Code สำหรับตรวจตั๋วเข้างาน'));
        return qr?.getBoundingClientRect().width >= 160 && document.documentElement.scrollWidth <= innerWidth + 2;
    })()`), 'QR remains readable without horizontal overflow at 390px');
    await send('Emulation.clearDeviceMetricsOverride', {}, visitor);
    pass('Chrome mobile viewport renders readable QR without horizontal overflow');

    const guest = await chrome.tab(await chrome.context());
    await go(guest, eventPath(fixture.draft.slug));
    await text(guest, 'ไม่พบอีเวนต์');
    await assertVisibility(guest);
    assert.equal(await evaluate(guest, `fetch('/api/events/${fixture.privateVendor.id}/booths').then(response => response.status)`), 404);
    assert.equal(await evaluate(guest, `fetch('/api/events/${fixture.draft.id}/ticket-types').then(response => response.status)`), 404);
    assert.equal(await evaluate(guest, "fetch('/api/events/bad-id').then(response => response.status)"), 422);
    await openWithinApp(guest, '/organizer/events/1', '/login');
    failDiscovery = true;
    await openWithinApp(guest, '/events?q=not-found-fixture');
    await text(guest, 'โหลดอีเวนต์ไม่สำเร็จ');
    failDiscovery = false;
    await button(guest, 'ลองอีกครั้ง');
    await text(guest, 'ไม่พบอีเวนต์');
    pass('Guest hidden resources, published cancellation, malformed ID and network retry');

    const vendor = await chrome.tab(await chrome.context());
    await go(vendor, '/login');
    await login(vendor, 'vendor');
    await route(vendor, '/vendor-search-event');
    await text(vendor, fixture.privateVendor.title);
    await click(vendor, `a[href="/vendor/events/${fixture.privateVendor.slug}"]`);
    await text(vendor, 'เลือกบูธสำหรับร้านค้า');
    assert.equal(await evaluate(vendor, "document.body.innerText.includes('โหลดรายการบูธไม่สำเร็จ')"), false);
    await assertVisibility(vendor, true);
    for (const path of ['/favorites', '/my-tickets', '/orders']) {
        await openWithinApp(vendor, path, '/403');
    }
    const organizer = await chrome.tab(await chrome.context());
    await go(organizer, '/login?m2-return=unsafe');
    await login(organizer, 'organizer');
    await route(organizer, '/');
    assert.equal(await evaluate(organizer, "document.body.innerText.includes('Contact Us')"), false);
    await openWithinApp(organizer, '/my-tickets', '/403');
    await assertVisibility(organizer);
    const unrelatedOrganizer = await chrome.tab(await chrome.context());
    await go(unrelatedOrganizer, '/login');
    await login(unrelatedOrganizer, 'otherOrganizer');
    await route(unrelatedOrganizer, '/');
    await assertVisibility(unrelatedOrganizer);
    await openWithinApp(organizer, '/organizer/events/1');
    await text(organizer, 'งานของฉัน');
    pass('Vendor eligibility discovery and booth details, cross-role guards and safe returnTo');

    const free = await prisma.events.findUniqueOrThrow({ where: { slug: fixture.free.slug } });
    const paid = await prisma.events.findUniqueOrThrow({ where: { slug: fixture.paid.slug } });
    const freeOrders = await prisma.ticket_orders.findMany({
        where: { event_id: free.id },
        include: { ticket_order_items_order_id_back: true, payments_ticket_order_id_back: true },
    });
    assert.equal(freeOrders.length, 1);
    assert.equal(freeOrders[0].status, 'CONFIRMED');
    assert.equal(freeOrders[0].ticket_order_items_order_id_back.length, 1);
    assert.equal(freeOrders[0].payments_ticket_order_id_back.length, 0);
    assert.equal(await prisma.tickets.count({ where: { event_id: free.id, status: 'ACTIVE' } }), 1);
    assert.equal(await prisma.tickets.count({ where: { event_id: paid.id } }), 0);
    assert.equal(await prisma.payments.count({ where: { ticket_order_relation: { event_id: paid.id } } }), 0);
    const statuses = (await prisma.ticket_orders.findMany({ where: { event_id: paid.id } }))
        .map(order => order.status).sort();
    assert.deepEqual(statuses, ['CANCELLED', 'PENDING_PAYMENT']);
    const expired = await prisma.ticket_orders.findUniqueOrThrow({ where: { id: BigInt(fixture.expiredOrderId) } });
    assert.equal(expired.status, 'PENDING_PAYMENT', 'Persisted expiration remains scoped to M4');
    assert.ok(expired.payment_due_at < new Date());
    const serverLog = await readFile(runDirectory + '/api.log', 'utf8');
    for (const credential of observedQr) {
        assert.ok(!serverLog.includes(credential), 'QR credential must stay out of server logs');
    }
    pass('Final database state: free issued once, no Payment rows, paid seat released and rebooked');
    console.log(`M2 browser checks: ${passed} passed`);
}

try {
    await runBrowser();
} finally {
    chrome?.close();
    gateway.closeAllConnections();
    gateway.close();
    try {
        await cleanup();
    } finally {
        await prisma.$disconnect();
    }
}
