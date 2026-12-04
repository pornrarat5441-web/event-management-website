import { Link } from 'react-router-dom';

import {
    useFavorites,
} from '../api/FavoritesProvider.jsx';

import EventCard from '../components/EventCard.jsx';

export default function Favorites() {

    const {
        favorites,
        favoriteCount,
        status,
        error,
        reloadFavorites,
    } = useFavorites();


    return (
        <section className="mx-auto w-full max-w-7xl px-6 py-10">

            {/* Page Header */}
            <header className="mb-8">

                <div className="flex items-center gap-3">

                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        width="28"
                        height="28"
                        fill="#f91880"
                        stroke="#f91880"
                        strokeWidth="1.5"
                        aria-hidden="true"
                    >
                        <path d="
                            M20.84 4.61
                            a5.5 5.5 0 0 0-7.78 0
                            L12 5.67
                            l-1.06-1.06
                            a5.5 5.5 0 0 0-7.78 7.78
                            L12 21.23
                            l8.84-8.84
                            a5.5 5.5 0 0 0 0-7.78
                            Z
                        " />
                    </svg>

                    <h1 className="text-3xl font-semibold">
                        รายการโปรดของฉัน
                    </h1>

                </div>

                <p className="mt-2 text-slate-500">
                    รวมอีเวนต์ที่คุณสนใจและบันทึกไว้
                </p>

                {status === 'ready' && (

                    <p
                        className="mt-4 text-sm text-slate-500"
                        aria-live="polite"
                    >
                        ทั้งหมด {favoriteCount} อีเวนต์
                    </p>

                )}

            </header>


            {/* Loading State */}
            {(status === 'loading' ||
                status === 'idle') && (

                <div
                    role="status"
                    className="py-20 text-center"
                >

                    <div
                        className="
                            mx-auto mb-4
                            h-8 w-8
                            animate-spin
                            rounded-full
                            border-2
                            border-indigo-600
                            border-t-transparent
                        "
                        aria-hidden="true"
                    />

                    <p className="text-slate-500">
                        กำลังโหลดรายการโปรด...
                    </p>

                </div>

            )}


            {/* Error State */}
            {status === 'error' && (

                <div className="
                    rounded-2xl
                    border border-slate-200
                    bg-white
                    px-6 py-12
                    text-center
                ">

                    <p
                        role="alert"
                        className="text-red-600"
                    >
                        {error}
                    </p>

                    <button
                        type="button"
                        onClick={reloadFavorites}
                        className="
                            eh-primary
                            mt-5
                            inline-flex
                            items-center
                            justify-center
                            rounded-full
                            px-6 py-3
                        "
                    >
                        ลองอีกครั้ง
                    </button>

                </div>

            )}


            {/* Empty State */}
            {status === 'ready' &&
                favorites.length === 0 && (

                    <div className="
                        flex flex-col
                        items-center
                        rounded-3xl
                        border border-slate-200
                        bg-white
                        px-6 py-20
                        text-center
                    ">

                        <div className="
                            mb-6
                            flex h-20 w-20
                            items-center justify-center
                            rounded-full
                            bg-rose-50
                        ">

                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                width="38"
                                height="38"
                                fill="none"
                                stroke="#f91880"
                                strokeWidth="1.5"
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
                                    L12 21.23
                                    l8.84-8.84
                                    a5.5 5.5 0 0 0 0-7.78
                                    Z
                                " />
                            </svg>

                        </div>

                        <h2 className="text-xl font-semibold">
                            ยังไม่มีรายการโปรด
                        </h2>

                        <p className="
                            mt-3 max-w-sm
                            text-slate-500
                        ">
                            ค้นหาอีเวนต์ที่คุณสนใจ
                            แล้วกดหัวใจเพื่อบันทึกไว้ที่นี่
                        </p>

                        <Link
                            to="/events"
                            className="
                                eh-primary
                                mt-6
                                inline-flex
                                items-center
                                justify-center
                                rounded-full
                                px-6 py-3
                            "
                        >
                            สำรวจอีเวนต์
                        </Link>

                    </div>

                )}


            {/* Favorites Grid */}
            {status === 'ready' &&
                favorites.length > 0 && (

                    <div className="
                        grid grid-cols-1
                        gap-6
                        sm:grid-cols-2
                        lg:grid-cols-3
                    ">

                        {favorites.map((event) => (

                            <EventCard
                                key={event.id}
                                event={event}
                            />

                        ))}

                    </div>

                )}

        </section>
    );
}