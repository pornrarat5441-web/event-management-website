import { useEffect, useState } from 'react';
import {
    useLocation,
    useNavigate,
} from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';
import { useFavorites } from '../api/FavoritesProvider.jsx';
import './FavoriteButton.css';

// สีและทิศทางของอนุภาครอบหัวใจ
const particles = [
    { angle: 0, color: '#f9bf54' },
    { angle: 40, color: '#a78bfa' },
    { angle: 80, color: '#60a5fa' },
    { angle: 120, color: '#6ee7b7' },
    { angle: 160, color: '#f472b6' },
    { angle: 200, color: '#60a5fa' },
    { angle: 240, color: '#a78bfa' },
    { angle: 280, color: '#f472b6' },
    { angle: 320, color: '#f9bf54' },
];

export default function FavoriteButton({
    event,
    className = '',
}) {

    const navigate = useNavigate();
    const location = useLocation();

    const [burst, setBurst] = useState(null);

    const {
        user,
        authStatus,
    } = useAuth();

    const {
        status,
        isFavorite,
        toggleFavorite,
        pendingEventId,
        mutationError,
        reloadFavorites,
    } = useFavorites();


    // ล้าง Animation หลังเล่นจบ
    // รวมถึงกรณี reduced motion
    useEffect(() => {

        if (!burst) {
            return;
        }

        const timeout = window.setTimeout(() => {

            setBurst(null);

        }, 800);

        return () => window.clearTimeout(timeout);

    }, [burst]);


    // ไม่แสดงปุ่มระหว่างตรวจสอบ Session
    if (
        authStatus === 'checking' ||
        event?.id == null
    ) {
        return null;
    }


    // Vendor และ Organizer ไม่มีสิทธิ์ใช้ Favorites
    if (
        authStatus === 'authenticated' &&
        user?.role !== 'VISITOR'
    ) {
        return null;
    }


    const isGuest =
        authStatus === 'unauthenticated';

    const eventId = String(event.id);

    const saved =
        !isGuest && isFavorite(eventId);

    const isPending =
        pendingEventId === eventId;

    const isDisabled =
        !isGuest &&
        (
            pendingEventId !== null ||
            status === 'loading' ||
            status === 'idle'
        );

    const errorMessage =
        mutationError?.eventId === eventId
            ? mutationError.message
            : '';


    // ตรวจสอบว่าควรเล่น Animation หรือไม่
    const celebrate = Boolean(
        burst &&
        !isGuest &&
        saved &&
        !isPending &&
        burst.eventId === eventId &&
        burst.userId === String(user?.id)
    );


    // ========================================
    // จัดการการกดปุ่ม Favorites
    // ========================================

    async function handleClick() {

        // Guest ต้องเข้าสู่ระบบก่อน
        if (isGuest) {

            navigate('/login', {
                state: {
                    returnTo:
                        location.pathname +
                        location.search,
                },
            });

            return;
        }


        // โหลดรายการโปรดใหม่เมื่อเกิด Error
        if (status === 'error') {

            reloadFavorites();

            return;
        }


        setBurst(null);

        const success = await toggleFavorite(event);


        // เล่น Animation เฉพาะเมื่อบันทึกสำเร็จ
        // ไม่เล่นตอนนำออกจากรายการโปรด
        if (success && !saved) {

            setBurst({
                eventId,
                userId: String(user.id),
            });
        }
    }


    const label = isGuest
        ? 'เข้าสู่ระบบเพื่อบันทึกอีเวนต์'
        : status === 'error'
            ? 'ลองโหลดรายการโปรดใหม่'
            : saved
                ? 'นำออกจากรายการโปรด'
                : 'บันทึกอีเวนต์ลงรายการโปรด';


    return (
        <div className={className}>

            <button
                type="button"
                onClick={handleClick}
                disabled={isDisabled}
                aria-label={label}
                aria-pressed={
                    !isGuest ? saved : undefined
                }
                aria-busy={isPending}
                title={label}
                className={`
                    eh-favorite-button

                    ${
                        celebrate
                            ? 'eh-favorite-pop'
                            : ''
                    }

                    inline-flex h-10 w-10
                    items-center justify-center
                    rounded-full
                    border border-slate-200
                    bg-white
                    shadow-sm

                    transition-colors
                    duration-200

                    hover:bg-rose-50

                    focus-visible:outline-2
                    focus-visible:outline-offset-2
                    focus-visible:outline-indigo-600

                    disabled:cursor-not-allowed
                    disabled:opacity-60

                    ${
                        saved
                            ? 'text-[#f91880]'
                            : 'text-slate-600'
                    }
                `}
            >

                {isPending ? (

                    // Loading Spinner
                    <span
                        className="
                            eh-favorite-spinner
                            h-5 w-5
                            animate-spin
                            rounded-full
                            border-2
                            border-current
                            border-t-transparent
                        "
                        aria-hidden="true"
                    />

                ) : (

                    // Heart Icon
                    <svg
                        className="eh-favorite-heart"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        width="21"
                        height="21"
                        fill={
                            saved
                                ? 'currentColor'
                                : 'none'
                        }
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="
                            M20.84 4.61
                            a5.5 5.5 0 0 0-7.78 0
                            L12 5.67
                            l-1.06-1.06
                            a5.5 5.5 0 0 0-7.78 7.78
                            l1.06 1.06
                            L12 21.23
                            l7.78-7.78
                            1.06-1.06
                            a5.5 5.5 0 0 0 0-7.78
                            Z
                        " />
                    </svg>

                )}


                {/* Twitter-style Heart Animation */}
                {celebrate && (

                    <>

                        {/* Ripple Ring */}
                        <span
                            className="eh-favorite-ring"
                            aria-hidden="true"
                        />


                        {/* Particle Burst */}
                        {particles.map((particle) => (

                            <span
                                key={particle.angle}
                                className="eh-favorite-particle"
                                aria-hidden="true"
                                style={{
                                    '--angle':
                                        `${particle.angle}deg`,

                                    '--color':
                                        particle.color,
                                }}
                            />

                        ))}

                    </>

                )}

            </button>


            {/* แสดงข้อความเมื่อเกิด Error */}
            {errorMessage && (

                <p
                    role="alert"
                    className="
                        mt-1
                        max-w-48
                        rounded-md
                        bg-white
                        p-2
                        text-xs
                        text-red-600
                        shadow-sm
                    "
                >
                    {errorMessage}
                </p>

            )}

        </div>
    );
}