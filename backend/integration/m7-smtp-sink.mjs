import { createServer } from 'node:tls';
import { readFileSync, writeFileSync } from 'node:fs';

const [directory] = process.argv.slice(2);
const server = createServer({
    key: readFileSync(`${directory}/smtp-key.pem`), cert: readFileSync(`${directory}/smtp-cert.pem`),
}, socket => {
    let fragments = '';
    let data = null;
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.write('220 EventHub local fixture\r\n');
    socket.on('data', chunk => {
        fragments += chunk;
        let boundary;
        while ((boundary = fragments.indexOf('\r\n')) !== -1) {
            const line = fragments.slice(0, boundary);
            fragments = fragments.slice(boundary + 2);
            if (data && line === '.') {
                writeFileSync(`${directory}/smtp-message.eml`, data.join('\r\n'), { mode: 0o600 });
                data = null;
                socket.write('250 2.0.0 Captured locally\r\n');
            } else if (data) {
                data.push(line);
            } else if (/^EHLO\s/i.test(line)) {
                socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
            } else if (/^AUTH PLAIN\s/i.test(line)) {
                socket.write('235 2.7.0 Fixture authenticated\r\n');
            } else if (/^MAIL FROM:/i.test(line) || /^RCPT TO:<[^>]+@example\.invalid>/i.test(line)) {
                socket.write('250 2.1.0 Fixture address accepted\r\n');
            } else if (line === 'DATA') {
                data = [];
                socket.write('354 End with dot\r\n');
            } else if (line === 'QUIT') {
                socket.end('221 Goodbye\r\n');
            } else {
                socket.write('550 Fixture accepts local test mail only\r\n');
            }
        }
    });
});
server.on('tlsClientError', () => {});
server.listen(0, '127.0.0.1', () => writeFileSync(`${directory}/smtp-port`, String(server.address().port) + '\n', { mode: 0o600 }));
