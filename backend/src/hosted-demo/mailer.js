import { z } from 'zod';

export function createHostedMailer(mailer, env = process.env) {
    const mode = env.EVENTHUB_HOSTED_SMTP_MODE ?? 'disabled';
    const recipients = (env.EVENTHUB_HOSTED_SMTP_RECIPIENTS ?? '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
    if (!['disabled', 'verify', 'approved'].includes(mode) || (mode === 'approved'
        && !z.array(z.email()).min(1).max(10).safeParse(recipients).success)) {
        throw new Error('Hosted Sandbox mail configuration refused');
    }
    if (mode !== 'disabled' && (env.SMTP_HOST !== 'smtp-relay.brevo.com' || env.SMTP_PORT !== '2525' || env.SMTP_SECURE !== 'false')) {
        throw new Error('Hosted Sandbox mail transport refused');
    }
    const allowlist = new Set(mode === 'approved' ? recipients : []);
    function send(method, payload) {
        if (!allowlist.has(payload.email.toLowerCase())) throw new Error('Hosted Sandbox recipient unavailable');
        return mailer[method](payload);
    }
    return {
        verifyTransport: mode === 'verify' ? mailer.verifyTransport : undefined,
        async sendVerificationOtp(payload) { return send('sendVerificationOtp', payload); },
        async sendPasswordReset(payload) { return send('sendPasswordReset', payload); },
    };
}
