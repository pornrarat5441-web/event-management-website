import { createContext, useContext, useState } from 'react';
//ทุกหน้าอยู่ใต้ AuthProvider
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);

    function startSession({ user, accessToken }) {       //เก็บ user และ accessToken ในหน่วยความจำของ React เมื่อ Login เปลี่ยนหน้าไป Home ทั้งสองหน้าจะยังใช้ข้อมูลชุดเดียวกันได้
        setSession({ user, accessToken });
    }

    return (
        <AuthContext.Provider
            value={{
                user: session?.user ?? null,
                accessToken: session?.accessToken ?? null,
                startSession,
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