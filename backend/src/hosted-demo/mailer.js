import { z } from 'zod';

function publicRecipient(email) {
    if (!z.email().safeParse(email).success) return false;
    const domain = email.toLowerCase().split('@').at(-1);
    return !/(^|\.)(example\.(com|net|org)|invalid|test|example|localhost)$/.test(domain);
}

export function createHostedMailer(mailer, env = process.env) {
    const mode = env.EVENTHUB_HOSTED_SMTP_MODE ?? 'disabled';
    const recipients = (env.EVENTHUB_HOSTED_SMTP_RECIPIENTS ?? '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
    const publicDelivery = mode === 'public';
    const limit = Number(env.EVENTHUB_HOSTED_SMTP_DAILY_LIMIT);
    if (!['disabled', 'verify', 'approved', 'public'].includes(mode) || (mode === 'approved'
        && !z.array(z.email()).min(1).max(10).safeParse(recipients).success)
        || (publicDelivery && (recipients.length || !Number.isInteger(limit) || limit < 1 || limit > 250))) {
        throw new Error('Hosted Sandbox mail configuration refused');
    }
    if (mode !== 'disabled' && (env.SMTP_HOST !== 'smtp-relay.brevo.com' || env.SMTP_PORT !== '2525' || env.SMTP_SECURE !== 'false')) {
        throw new Error('Hosted Sandbox mail transport refused');
    }
    const allowlist = new Set(mode === 'approved' ? recipients : []);
    async function send(method, payload) {
        if (publicDelivery ? !publicRecipient(payload.email) : !allowlist.has(payload.email.toLowerCase())) {
            throw new Error('Hosted Sandbox recipient unavailable');
        }
        const result = await mailer[method](payload);
        if (publicDelivery) {
            console.info(JSON.stringify({ event: 'hosted_smtp_send', outcome: 'accepted', kind: method }));
        }
        return result;
    }

    async function reserveDelivery(tx, email) {
        if (!publicRecipient(email)) return false;

        // Issuance is durable and the caller inserts one OTP or reset record in this transaction.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(1920710)`;
        const [budget] = await tx.$queryRaw`
            WITH quota_window AS (SELECT (clock_timestamp() AT TIME ZONE 'UTC') - INTERVAL '24 hours' AS since)
            SELECT (
                (SELECT count(*) FROM email_otps, quota_window WHERE purpose = 'VERIFY_EMAIL' AND created_at >= since) +
                (SELECT count(*) FROM password_reset_tokens, quota_window WHERE created_at >= since)
            ) AS issued
        `;
        if (budget.issued >= BigInt(limit)) {
            console.warn(JSON.stringify({ event: 'hosted_smtp_quota_reached' }));
            return false;
        }
        return true;
    }

    return {
        verifyTransport: mode === 'verify' || publicDelivery ? mailer.verifyTransport : undefined,
        ...(publicDelivery && { reserveDelivery }),
        async sendVerificationOtp(payload) { return send('sendVerificationOtp', payload); },
        async sendPasswordReset(payload) { return send('sendPasswordReset', payload); },
    };
}
