import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

export async function waitFor(condition, label) {
    const deadline = Date.now() + 12_000;
    do {
        try {
            const result = await condition();
            if (result) return result;
        } catch (error) {
            // Navigation can replace the execution context while assertions poll.
            if (!/context|navigat|target was closed|ENOENT/i.test(error.message)) throw error;
        }
        await delay(40);
    } while (Date.now() < deadline);
    throw new Error(`Browser check timed out: ${label}`);
}

export async function startChrome(profile, { trustedCertificateSpki } = {}) {
    const executable = process.env.EVENTHUB_CHROME_BIN || [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
    ].find(path => existsSync(path));
    if (!executable) throw new Error('Set EVENTHUB_CHROME_BIN to a Chrome or Chromium executable');

    const browser = spawn(executable, [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
        '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
        ...(trustedCertificateSpki ? [`--ignore-certificate-errors-spki-list=${trustedCertificateSpki}`] : []),
        'about:blank',
    ], { stdio: 'ignore' });

    let socket;
    let startupError;
    browser.on('error', error => { startupError = error; });
    const consoleMessages = [];
    const pending = new Map();
    let id = 0;

    function send(method, params = {}, sessionId) {
        return new Promise((resolve, reject) => {
            const messageId = ++id;
            pending.set(messageId, { resolve, reject });
            socket.send(JSON.stringify({ id: messageId, method, params, sessionId }));
        });
    }

    try {
        const [port, debugPath] = await waitFor(async () => {
            if (startupError) throw startupError;
            if (browser.exitCode !== null) throw new Error('Chrome exited before its debugging endpoint was available');
            const descriptor = await readFile(profile + '/DevToolsActivePort', 'utf8');
            return descriptor.trim().split('\n');
        }, 'Chrome debugging endpoint');
        socket = new WebSocket(`ws://127.0.0.1:${port}${debugPath}`);
        await new Promise((resolve, reject) => {
            socket.addEventListener('open', resolve, { once: true });
            socket.addEventListener('error', reject, { once: true });
        });
        socket.addEventListener('message', ({ data }) => {
            const message = JSON.parse(data);
            const command = pending.get(message.id);
            if (command) {
                pending.delete(message.id);
                if (message.error) command.reject(new Error(message.error.message));
                else command.resolve(message.result);
            } else if (message.method === 'Page.javascriptDialogOpening') {
                send('Page.handleJavaScriptDialog', { accept: true }, message.sessionId).catch(() => {});
            } else if (message.method === 'Runtime.consoleAPICalled') {
                consoleMessages.push(message.params.args.map(arg => String(arg.value ?? arg.description ?? '')).join(' '));
            }
        });
    } catch (error) {
        socket?.close();
        browser.kill();
        throw error;
    }

    async function context() {
        return (await send('Target.createBrowserContext')).browserContextId;
    }

    async function tab(browserContextId) {
        const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
        const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
        await send('Page.enable', {}, sessionId);
        await send('Runtime.enable', {}, sessionId);
        return sessionId;
    }

    async function evaluate(tabId, expression) {
        const result = await send('Runtime.evaluate', {
            expression, returnByValue: true, awaitPromise: true,
        }, tabId);
        if (result.exceptionDetails) {
            throw new Error(result.exceptionDetails.exception?.description || 'Browser evaluation failed');
        }
        return result.result.value;
    }

    function close() {
        socket.close();
        browser.kill();
    }

    return { send, context, tab, evaluate, close, consoleMessages };
}
