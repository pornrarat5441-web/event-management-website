//ทดสอบผ่าน HTTP จริงกับ Express แต่จำลอง authService
//ตรวจ HttpOnly, Secure, SameSite, Path, การล้าง cookie และการปฏิเสธ Origin ที่ไม่อนุญาต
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
import { AppError } from '../src/utils/app-error.js';

describe('Auth HTTP: login, refresh and logout', () => {
    const frontendUrl = 'http://localhost:5173';
    const cookieName = 'eventhub_refresh';
    const oldToken = 'a'.repeat(64);
    const newToken = 'b'.repeat(64);

    const loginInput = {
        email: 'vendor@example.com',
        password: 'StrongPassword123!',
    };

    let server;
    let baseUrl;
    let authService;
    let loginResult;
    let refreshResult;

    beforeEach(async () => {
        loginResult = {
            refreshToken: oldToken,
            sessionExpiresAt: new Date(Date.now() + 3_600_000),
            data: {
                accessToken: 'login-access-token',
                tokenType: 'Bearer',
                expiresIn: 900,
                user: {
                    id: '10',
                    role: 'VENDOR',
                    accountStatus: 'ACTIVE',
                },
            },
        };

        refreshResult = {
            refreshToken: newToken,
            sessionExpiresAt: loginResult.sessionExpiresAt,
            data: {
                accessToken: 'new-access-token',
                tokenType: 'Bearer',
                expiresIn: 900,
            },
        };

        authService = {
            login: vi.fn().mockResolvedValue(loginResult),
            refresh: vi.fn().mockResolvedValue(refreshResult),
            logout: vi.fn().mockResolvedValue(undefined),
        };

        const app = createApp({
            checkDatabase: vi.fn().mockResolvedValue(undefined),
            frontendUrl,
            authService,
            authConfig: {
                refreshCookieName: cookieName,
                cookieOptions: {
                    httpOnly: true,
                    secure: true,
                    sameSite: 'lax',
                    path: '/api/auth',
                },
            },
        });

        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');

        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    afterEach(async () => {
        try {
            if (server) {
                await new Promise((resolve, reject) => {
                    server.close((error) => {
                        if (error) reject(error);
                        else resolve();
                    });

                    server.closeAllConnections();
                });
            }
        } finally {
            server = undefined;
            vi.restoreAllMocks();
        }
    });

    function post(path, body = {}, options = {}) {
        const headers = {
            'Content-Type': 'application/json',
            Origin: frontendUrl,
        };

        if (options.cookie) {
            headers.Cookie = options.cookie;
        }

        if (options.origin !== undefined) {
            headers.Origin = options.origin;
        }

        return fetch(`${baseUrl}/api/auth${path}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
        });
    }

    function expectCookieOptions(cookie) {
        expect(cookie).toContain('Path=/api/auth');
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('Secure');
        expect(cookie).toContain('SameSite=Lax');
    }

    function expectClearedCookie(response) {
        const cookie = response.headers.get('set-cookie');

        expect(cookie).not.toBeNull();
        expect(cookie).toMatch(/^eventhub_refresh=;/);
        expectCookieOptions(cookie);

        const expires = /Expires=([^;]+)/i.exec(cookie);

        expect(expires).not.toBeNull();
        expect(Date.parse(expires[1])).toBeLessThan(Date.now());
    }

    it('Login: ส่ง refresh token ใน cookie และไม่ใส่ใน JSON', async () => {
        const response = await post('/login', loginInput);
        const body = await response.json();

        expect(response.status).toBe(200);
        expect(authService.login).toHaveBeenCalledWith(loginInput);
        expect(body).toEqual({ data: loginResult.data });
        expect(JSON.stringify(body)).not.toContain(oldToken);
        expect(response.headers.get('cache-control')).toBe('no-store');

        const cookie = response.headers.get('set-cookie');

        expect(cookie).toContain(`${cookieName}=${oldToken}`);
        expectCookieOptions(cookie);

        const maxAge = /Max-Age=(\d+)/i.exec(cookie);

        expect(maxAge).not.toBeNull();
        expect(Number(maxAge[1])).toBeGreaterThan(0);
        expect(Number(maxAge[1])).toBeLessThanOrEqual(3600);
    });

    it('Login ผิด: ส่ง 401 และไม่ตั้ง refresh cookie', async () => {
        authService.login.mockRejectedValue(
            new AppError(
                401,
                'INVALID_EMAIL_OR_PASSWORD',
                'Invalid email or password',
            ),
        );

        const response = await post('/login', loginInput);
        const body = await response.json();

        expect(response.status).toBe(401);
        expect(body.error).toBe('INVALID_EMAIL_OR_PASSWORD');
        expect(response.headers.get('set-cookie')).toBeNull();
    });

    it.each([
        ['/login', loginInput, 'login'],
        ['/refresh', {}, 'refresh'],
        ['/logout', {}, 'logout'],
    ])('%s: Origin ที่ไม่อนุญาตต้องเข้าไม่ถึง service', async (
        path,
        body,
        method,
    ) => {
        const response = await post(path, body, {
            origin: 'https://untrusted.example',
        });

        await response.text();

        expect(response.status).toBe(403);
        expect(authService[method]).not.toHaveBeenCalled();
        expect(response.headers.get('set-cookie')).toBeNull();
    });

    it('Refresh: อ่าน cookie และตั้ง token ใหม่โดยไม่ต้องมี Authorization', async () => {
        const response = await post('/refresh', {}, {
            cookie: `${cookieName}=${oldToken}`,
        });

        const body = await response.json();

        expect(response.status).toBe(200);
        expect(authService.refresh).toHaveBeenCalledWith(oldToken);
        expect(body).toEqual({ data: refreshResult.data });
        expect(JSON.stringify(body)).not.toContain(newToken);
        expect(response.headers.get('cache-control')).toBe('no-store');

        const cookie = response.headers.get('set-cookie');

        expect(cookie).toContain(`${cookieName}=${newToken}`);
        expectCookieOptions(cookie);
    });

    it.each([
        [401, 'SESSION_EXPIRED'],
        [403, 'ACCOUNT_NOT_ACTIVE'],
    ])('Refresh ตอบ %s / %s: ล้าง cookie', async (status, code) => {
        authService.refresh.mockRejectedValue(
            new AppError(status, code, 'Session cannot be used'),
        );

        const response = await post('/refresh', {}, {
            cookie: `${cookieName}=${oldToken}`,
        });

        const body = await response.json();

        expect(response.status).toBe(status);
        expect(body.error).toBe(code);
        expectClearedCookie(response);
    });

    it('Refresh เกิด error ภายใน: ตอบ 500 โดยไม่ล้าง cookie', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        authService.refresh.mockRejectedValue(
            new Error('Private database details'),
        );

        const response = await post('/refresh', {}, {
            cookie: `${cookieName}=${oldToken}`,
        });

        const body = await response.json();

        expect(response.status).toBe(500);
        expect(response.headers.get('set-cookie')).toBeNull();
        expect(JSON.stringify(body)).not.toContain('Private database details');
    });

    it('Logout: ส่ง token ให้ service ล้าง cookie และตอบ 204 ไม่มี body', async () => {
        const response = await post('/logout', {}, {
            cookie: `${cookieName}=${oldToken}`,
        });

        expect(response.status).toBe(204);
        expect(await response.text()).toBe('');
        expect(authService.logout).toHaveBeenCalledWith(oldToken);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expectClearedCookie(response);
    });

    it('Logout ไม่มี cookie: ยังตอบ 204 และส่งคำสั่งล้าง cookie', async () => {
        const response = await post('/logout');

        expect(response.status).toBe(204);
        expect(await response.text()).toBe('');
        expect(authService.logout).toHaveBeenCalledWith(undefined);
        expectClearedCookie(response);
    });

    it.each([
        ['/refresh', 'refresh'],
        ['/logout', 'logout'],
    ])('%s: ไม่อนุญาตให้ส่ง token ผ่าน JSON body', async (path, method) => {
        const response = await post(path, {
            refreshToken: oldToken,
        });

        const body = await response.json();

        expect(response.status).toBe(422);
        expect(body.error).toBe('VALIDATION_ERROR');
        expect(authService[method]).not.toHaveBeenCalled();
    });
});
//กำหนด secure: true เพื่อเช็กว่า header มี Secure ตาม config ที่ส่งเข้าไป แต่ ยังไม่ได้ตรวจ config production จริง หรือพฤติกรรมเก็บ cookie ของเบราว์เซอร์ เพราะ Node fetch ในชุดนี้ส่ง Cookie เอง