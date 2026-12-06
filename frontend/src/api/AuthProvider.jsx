import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';

import { restoreSession } from './authApi.js';

const AuthContext = createContext(null);

const API_URL = (
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000'
).replace(/\/+$/, '');

export function AuthProvider({ children }) {

    const [session, setSession] = useState(null);
    const [isCheckingSession, setIsCheckingSession] = useState(true);
    const [sessionError, setSessionError] = useState('');

    const sessionChanged = useRef(false);

    // เก็บ Session ล่าสุดสำหรับ API Request
    const sessionRef = useRef(null);

    // ป้องกัน Request ของบัญชีเก่ากระทบบัญชีใหม่
    const sessionVersion = useRef(0);
    const logoutChannelRef = useRef(null);


    // กู้ Session เมื่อเปิดหรือ Refresh เว็บไซต์
    useEffect(() => {

        let ignore = false;

        async function restore() {

            try {

                const restoredSession = await restoreSession();

                if (!ignore && !sessionChanged.current) {

                    sessionRef.current = restoredSession;

                    setSession(restoredSession);
                }

            } catch {

                if (!ignore && !sessionChanged.current) {

                    setSessionError(
                        'ตรวจสอบสถานะเข้าสู่ระบบไม่สำเร็จ กรุณาลองรีโหลดอีกครั้ง',
                    );
                }

            } finally {

                if (!ignore && !sessionChanged.current) {

                    setIsCheckingSession(false);
                }
            }
        }

        restore();

        return () => {
            ignore = true;
        };

    }, []);


    // เริ่ม Session หลัง Login สำเร็จ
    const startSession = useCallback(({ user, accessToken }) => {

        sessionChanged.current = true;
        sessionVersion.current += 1;

        const nextSession = {
            user,
            accessToken,
        };

        sessionRef.current = nextSession;

        setSession(nextSession);
        setSessionError('');
        setIsCheckingSession(false);

    }, []);


    // ล้าง Session เมื่อ Logout
    const clearSession = useCallback(() => {

        sessionChanged.current = true;
        sessionVersion.current += 1;

        sessionRef.current = null;

        setSession(null);
        setSessionError('');
        setIsCheckingSession(false);

    }, []);

    useEffect(() => {
        if (typeof BroadcastChannel === 'undefined') return undefined;

        const channel = new BroadcastChannel('eventhub-auth');
        logoutChannelRef.current = channel;
        channel.onmessage = ({ data }) => {
            if (data === 'logout') clearSession();
        };

        return () => {
            logoutChannelRef.current = null;
            channel.close();
        };
    }, [clearSession]);

    const completeLogout = useCallback(() => {
        clearSession();
        logoutChannelRef.current?.postMessage('logout');
    }, [clearSession]);

    // ส่ง API Request ที่ต้องใช้ Access Token
    const authenticatedFetch = useCallback(
        async (path, options = {}) => {

            if (
                typeof path !== 'string' ||
                !path.startsWith('/api/')
            ) {
                throw new Error('Invalid API path');
            }

            const currentSession = sessionRef.current;

            if (!currentSession?.accessToken) {

                throw new Error(
                    'กรุณาเข้าสู่ระบบก่อนใช้งาน',
                );
            }

            const version = sessionVersion.current;

            // ตรวจว่าบัญชีไม่ได้เปลี่ยนระหว่างส่ง Request
            function assertCurrentSession() {

                if (version !== sessionVersion.current) {

                    throw new DOMException(
                        'Session changed',
                        'AbortError',
                    );
                }
            }


            // Helper สำหรับส่ง Request พร้อม Token
            function sendRequest(accessToken) {

                const headers = new Headers(
                    options.headers,
                );

                headers.set(
                    'Authorization',
                    `Bearer ${accessToken}`,
                );

                return fetch(`${API_URL}${path}`, {
                    ...options,
                    headers,
                    credentials: 'omit',
                });
            }


            function notifySuccess(response) {
                if (response.ok && options.method === 'POST'
                    && /^\/api\/(ticket-orders|vendor-applications|payments)(?:$|\/)/.test(path)) {
                    window.dispatchEvent(new Event('eventhub:notifications:refresh'));
                }
                return response;
            }

            // ส่ง Request ครั้งแรก
            const response = await sendRequest(
                currentSession.accessToken,
            );

            assertCurrentSession();

            if (response.status !== 401) {
                return notifySuccess(response);
            }


            // ตรวจว่า 401 เกิดจาก Token หมดอายุหรือไม่
            const error = await response.clone()
                .json()
                .catch(() => null);

            assertCurrentSession();

            if (error?.error === 'SESSION_EXPIRED') {
                clearSession();
                return response;
            }

            if (error?.error !== 'TOKEN_EXPIRED') {
                return response;
            }

            options.signal?.throwIfAborted();


            // ตรวจว่า Request อื่น Refresh Token ไปแล้วหรือยัง
            let nextSession = sessionRef.current;

            if (
                nextSession.accessToken ===
                currentSession.accessToken
            ) {

                // ใช้ restoreSession เดิมที่ป้องกัน
                // การยิง Refresh พร้อมกันหลาย Request
                nextSession = await restoreSession();

                assertCurrentSession();

                if (
                    !nextSession ||
                    nextSession.user.id !== currentSession.user.id ||
                    nextSession.user.role !== currentSession.user.role
                ) {

                    clearSession();

                    return response;
                }

                sessionRef.current = nextSession;

                setSession(nextSession);
            }


            // ส่ง Request เดิมอีกครั้งด้วย Access Token ใหม่
            const retryResponse = await sendRequest(
                nextSession.accessToken,
            );

            assertCurrentSession();

            return notifySuccess(retryResponse);
        },

        [clearSession],
    );


    let authStatus = 'unauthenticated';

    if (isCheckingSession) {

        authStatus = 'checking';

    } else if (session) {

        authStatus = 'authenticated';
    }


    return (
        <AuthContext.Provider
            value={{
                user: session?.user ?? null,
                accessToken: session?.accessToken ?? null,
                authStatus,
                isCheckingSession,
                sessionError,
                startSession,
                clearSession,
                completeLogout,
                authenticatedFetch,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {

    const auth = useContext(AuthContext);

    if (auth === null) {

        throw new Error(
            'useAuth must be used inside AuthProvider',
        );
    }

    return auth;
}
