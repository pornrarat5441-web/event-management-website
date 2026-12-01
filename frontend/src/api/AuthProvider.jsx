// ทุกหน้าอยู่ใต้ AuthProvider
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';

import { restoreSession } from './authApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);
    const [isCheckingSession, setIsCheckingSession] = useState(true);
    const [sessionError, setSessionError] = useState('');
    const sessionChanged = useRef(false);   //ช่วยกันผลจากการกู้ session ที่มาช้าเขียนทับ Login หรือการล้าง session ใน React

    useEffect(() => {
        let ignore = false;

        async function restore() {
            try {
                const restoredSession = await restoreSession();

                if (!ignore && !sessionChanged.current) {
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

    function startSession({ user, accessToken }) {
        sessionChanged.current = true;
        setSession({ user, accessToken });
        setSessionError('');
        setIsCheckingSession(false);
    }

    function clearSession() {
        sessionChanged.current = true;
        setSession(null);
        setSessionError('');
        setIsCheckingSession(false);
    }

    let authStatus = 'unauthenticated';  //คำนวณจากสถานะที่มีอยู่เลย จึงไม่ต้องคอยอัปเดตแยกอีกตัว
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
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const auth = useContext(AuthContext);

    if (auth === null) {
        throw new Error('useAuth must be used inside AuthProvider');
    }

    return auth;
}