import { describe, expect, it } from 'vitest';
import { databaseFingerprint, loadRuntimeConfig } from '../src/config/runtime.js';

const production = {
    NODE_ENV: 'production', FRONTEND_URL: 'https://demo.example.invalid',
    PASSWORD_RESET_URL: 'https://demo.example.invalid/reset-password',
    DATABASE_URL: 'postgresql://runtime@database.example.invalid/eventhub?sslmode=verify-full',
};
const pin = databaseFingerprint(new URL(production.DATABASE_URL));

describe('release runtime configuration', () => {
    it('requires an explicit matching database identity in production', () => {
        expect(loadRuntimeConfig(production).databaseIdentityMatches).toBe(false);
        expect(loadRuntimeConfig({ ...production, EVENTHUB_EXPECTED_DATABASE_FINGERPRINT: pin }))
            .toMatchObject({ production: true, frontendUrl: production.FRONTEND_URL, databaseName: 'eventhub', databaseIdentityMatches: true });
        expect(loadRuntimeConfig({ ...production, DATABASE_URL: production.DATABASE_URL.replace('/eventhub?', '/other?'),
            EVENTHUB_EXPECTED_DATABASE_FINGERPRINT: pin }).databaseIdentityMatches).toBe(false);
    });

    it('rejects invalid production origin, the wrong reset page, and a cross-origin reset link', () => {
        expect(() => loadRuntimeConfig({ ...production, FRONTEND_URL: 'http://demo.example.invalid' })).toThrow(/FRONTEND_URL/);
        expect(() => loadRuntimeConfig({ ...production, PASSWORD_RESET_URL: 'https://demo.example.invalid/auth-reset' })).toThrow(/PASSWORD_RESET_URL/);
        expect(() => loadRuntimeConfig({ ...production, PASSWORD_RESET_URL: 'https://other.example.invalid/reset-password' })).toThrow(/PASSWORD_RESET_URL/);
    });

    it('refuses PostgreSQL identity overrides and disallows weaker or ambiguous TLS', () => {
        expect(() => loadRuntimeConfig({ ...production, DATABASE_URL: `${production.DATABASE_URL}&host=other.example.invalid` })).toThrow(/one PostgreSQL endpoint/);
        expect(() => loadRuntimeConfig({ ...production, DATABASE_URL: production.DATABASE_URL.replace('verify-full', 'require') })).toThrow(/verify-full/);
        expect(() => loadRuntimeConfig({ ...production, DATABASE_URL: `${production.DATABASE_URL}&sslmode=disable` })).toThrow(/verify-full/);
    });

    it('preserves explicit local development and test origins and connections', () => {
        expect(loadRuntimeConfig({ NODE_ENV: 'test', PORT: '55468',
            DATABASE_URL: 'postgresql://fixture@127.0.0.1:55467/eventhub_test',
            PASSWORD_RESET_URL: 'http://localhost:5173/reset-password' }))
            .toMatchObject({ production: false, port: 55468, databaseName: 'eventhub_test', databaseIdentityMatches: true });
    });

    it('opts into the combined production service and checks its Render origin', () => {
        const render = { ...production, EVENTHUB_SERVE_FRONTEND: 'true', RENDER: 'true',
            RENDER_EXTERNAL_URL: production.FRONTEND_URL };
        expect(loadRuntimeConfig(render).serveFrontend).toBe(true);
        expect(() => loadRuntimeConfig({ ...render, RENDER_EXTERNAL_URL: 'https://other.example.invalid' })).toThrow(/Render service origin/);
        expect(() => loadRuntimeConfig({ ...render, NODE_ENV: 'test' })).toThrow(/requires NODE_ENV=production/);
    });
});
