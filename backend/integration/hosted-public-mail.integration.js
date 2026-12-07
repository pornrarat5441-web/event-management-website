import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { connectLocalTestDatabase } from './local-test-database.js';
import { createHostedMailer } from '../src/hosted-demo/mailer.js';
import { createAuthService } from '../src/auth/auth.service.js';
import { createAccessTokenService } from '../src/auth/access-token.js';
import { loadAuthConfig } from '../src/config/auth.js';
import { hashPassword } from '../src/auth/password.js';

let prisma;
beforeAll(async () => { prisma = await connectLocalTestDatabase(); });
afterAll(async () => prisma?.$disconnect());

it('limits concurrent public OTP and reset issuance using committed records and preserves pending registration', async () => {
    const delivery = { sendVerificationOtp: vi.fn(), sendPasswordReset: vi.fn(), verifyTransport: vi.fn() };
    const env = { SMTP_HOST: 'smtp-relay.brevo.com', SMTP_PORT: '2525', SMTP_SECURE: 'false',
        EVENTHUB_HOSTED_SMTP_MODE: 'public', EVENTHUB_HOSTED_SMTP_DAILY_LIMIT: '1' };
    const mailer = createHostedMailer(delivery, env);
    expect(() => createHostedMailer(delivery, { ...env, EVENTHUB_HOSTED_SMTP_RECIPIENTS: 'old@example.com' })).toThrow();
    expect(() => createHostedMailer(delivery, { ...env, EVENTHUB_HOSTED_SMTP_DAILY_LIMIT: '301' })).toThrow();
    await expect(mailer.sendVerificationOtp({ email: 'test@example.invalid' })).rejects.toThrow('recipient unavailable');
    const authConfig = loadAuthConfig({
        NODE_ENV: 'test', JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_ISSUER: 'public-mail-test', JWT_AUDIENCE: 'public-mail-client',
    });
    const password = 'Test-only-Pass-42!';
    const auth = createAuthService({ prisma, mailer, authConfig, accessTokenService: createAccessTokenService(authConfig),
        dummyPasswordHash: await hashPassword(password) });
    const category = await prisma.vendor_categories.create({ data: { name: 'Public mail test' } });
    const inputs = {
        visitor: { email: 'visitor@mail-fixture.invalid-domain.org', password, firstName: 'Visitor', lastName: 'Fixture', phone: null },
        vendor: { email: 'vendor@mail-fixture.invalid-domain.org', password, firstName: 'Vendor', lastName: 'Fixture', phone: null,
            shopName: 'Public mail fixture', categoryIds: [String(category.id)] },
    };
    // All messages use the in-memory transport, including realistic mailbox syntax.
    const users = await Promise.all([auth.registerVisitor(inputs.visitor), auth.registerVendor(inputs.vendor)]);
    expect(users.every(account => account.accountStatus === 'PENDING_EMAIL')).toBe(true);
    expect(await prisma.vendor_profiles.count()).toBe(1);
    expect(delivery.sendVerificationOtp).toHaveBeenCalledTimes(1);
    expect(await prisma.email_otps.count()).toBe(1);
    const firstMessage = delivery.sendVerificationOtp.mock.calls[0][0];
    const first = users.find(user => user.email === firstMessage.email);
    const deferred = users.find(user => user.email !== firstMessage.email);
    await auth.verifyEmail(firstMessage);
    const firstLogin = await auth.login({ email: first.email, password });
    expect(firstLogin.data.accessToken).toBeTruthy();
    await auth.resendVerificationOtp({ email: deferred.email });
    await auth.forgotPassword({ email: first.email });
    expect(delivery.sendVerificationOtp).toHaveBeenCalledTimes(1);
    expect(delivery.sendPasswordReset).not.toHaveBeenCalled();

    await prisma.email_otps.updateMany({ data: { created_at: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    await auth.resendVerificationOtp({ email: deferred.email });
    await auth.resendVerificationOtp({ email: deferred.email });
    expect(delivery.sendVerificationOtp).toHaveBeenCalledTimes(2);
    const resent = delivery.sendVerificationOtp.mock.calls[1][0];
    const verified = await auth.verifyEmail(resent);
    expect(verified.userId).toBe(deferred.userId);
    expect(verified.accountStatus).toBe('ACTIVE');

    await prisma.email_otps.updateMany({ data: { created_at: new Date(Date.now() - 25 * 60 * 60 * 1000) } });
    await auth.forgotPassword({ email: first.email });
    const reset = delivery.sendPasswordReset.mock.calls[0][0];
    await auth.resetPassword({ token: reset.token, newPassword: 'Replacement-pass-43!' });
    expect(await prisma.auth_sessions.count({ where: { user_id: BigInt(first.userId), revoked_at: null } })).toBe(0);
    await expect(auth.login({ email: first.email, password })).rejects.toThrow();
    await expect(auth.login({ email: first.email, password: 'Replacement-pass-43!' })).resolves.toBeTruthy();
});
