import { once } from 'node:events';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { createApp } from '../src/app.js';

let server;
let baseUrl;
let authService;
let vendorProfilesService;

beforeEach(async () => {
    authService = {
        authenticateAccessToken: vi.fn().mockResolvedValue({
            sessionId: '10',
            user: {
                id: '42',
                role: 'VENDOR',
                accountStatus: 'ACTIVE',
            },
        }),
    };
    vendorProfilesService = {
        getMine: vi.fn().mockResolvedValue({
            id: '201',
            shopName: 'Roast & Brew Studio',
        }),
    };

    const app = createApp({
        authService,
        vendorProfilesService,
    });

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
    if (server) {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) reject(error);
                else resolve();
            });
            server.closeAllConnections();
        });
    }

    vi.restoreAllMocks();
});

describe('GET /api/me/vendor-profile', () => {
    it('requires an authenticated vendor', async () => {
        const response = await fetch(
            `${baseUrl}/api/me/vendor-profile`,
        );

        expect(response.status).toBe(401);
        expect(vendorProfilesService.getMine).not.toHaveBeenCalled();
    });

    it('returns the authenticated vendor profile', async () => {
        const response = await fetch(
            `${baseUrl}/api/me/vendor-profile`,
            {
                headers: {
                    Authorization: 'Bearer test-token',
                },
            },
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            data: {
                id: '201',
                shopName: 'Roast & Brew Studio',
            },
        });
        expect(vendorProfilesService.getMine).toHaveBeenCalledWith('42');
    });

    it('rejects non-vendor users', async () => {
        authService.authenticateAccessToken.mockResolvedValue({
            sessionId: '10',
            user: {
                id: '42',
                role: 'VISITOR',
                accountStatus: 'ACTIVE',
            },
        });

        const response = await fetch(
            `${baseUrl}/api/me/vendor-profile`,
            {
                headers: {
                    Authorization: 'Bearer test-token',
                },
            },
        );

        expect(response.status).toBe(403);
        expect(vendorProfilesService.getMine).not.toHaveBeenCalled();
    });
});
