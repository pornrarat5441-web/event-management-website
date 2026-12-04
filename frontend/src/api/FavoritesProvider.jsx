import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';

import { useAuth } from './AuthProvider.jsx';

import {
    getFavorites,
    saveFavorite,
    removeFavorite,
} from './favoritesApi.js';

const FavoritesContext = createContext(null);


// สถานะเริ่มต้นของ Favorites
function createState(ownerId) {

    return {
        ownerId,
        favorites: [],
        status: ownerId ? 'loading' : 'idle',
        error: '',
        pendingEventId: null,
        mutationError: null,
    };
}


// โหลดรายการโปรดให้ครบทุกหน้า
async function loadAllFavorites(
    authenticatedFetch,
    signal,
) {

    const events = new Map();

    let page = 1;

    while (true) {

        const result = await getFavorites(
            authenticatedFetch,
            {
                page,
                pageSize: 100,
                signal,
            },
        );

        for (const event of result.data) {

            events.set(
                String(event.id),
                event,
            );
        }

        if (page >= result.meta.totalPages) {
            break;
        }

        page += 1;
    }

    return [...events.values()];
}


export function FavoritesProvider({ children }) {

    const {
        user,
        authStatus,
        authenticatedFetch,
    } = useAuth();


    // Favorites ใช้ได้เฉพาะ Visitor ที่ Login แล้ว
    const ownerId =
        authStatus === 'authenticated' &&
        user?.role === 'VISITOR'
            ? String(user.id)
            : null;


    const [store, setStore] = useState(
        () => createState(ownerId),
    );

    const [attempt, setAttempt] = useState(0);

    const scopeRef = useRef(null);


    // ล้างข้อมูลทันทีเมื่อเปลี่ยนบัญชี
    if (store.ownerId !== ownerId) {

        setStore(createState(ownerId));
    }

    const current = store.ownerId === ownerId
        ? store
        : createState(ownerId);


    // ========================================
    // โหลด Favorites จาก Backend
    // ========================================

    useEffect(() => {

        if (!ownerId) {
            return;
        }

        const controller = new AbortController();

        const scope = {
            ownerId,
            controller,
            items: [],
            ready: false,
            busy: false,
        };

        scopeRef.current = scope;


        async function load() {

            try {

                const items = await loadAllFavorites(
                    authenticatedFetch,
                    controller.signal,
                );

                if (controller.signal.aborted) {
                    return;
                }

                scope.items = items;
                scope.ready = true;

                setStore({
                    ...createState(ownerId),
                    favorites: items,
                    status: 'ready',
                });

            } catch (error) {

                if (
                    controller.signal.aborted ||
                    error.name === 'AbortError'
                ) {
                    return;
                }

                setStore({
                    ...createState(ownerId),
                    status: 'error',

                    error: error.message ||
                        'โหลดรายการโปรดไม่สำเร็จ',
                });
            }
        }

        load();


        // ยกเลิก Request ของบัญชีเดิม
        return () => {

            controller.abort();

            if (scopeRef.current === scope) {

                scopeRef.current = null;
            }
        };

    }, [
        ownerId,
        authenticatedFetch,
        attempt,
    ]);


    // ========================================
    // ตรวจสอบว่า Event เป็นรายการโปรดหรือไม่
    // ========================================

    function isFavorite(eventId) {

        return current.favorites.some(
            (event) =>
                String(event.id) === String(eventId),
        );
    }


    // ========================================
    // เพิ่มหรือลบรายการโปรด
    // ========================================

    async function toggleFavorite(event) {

        const scope = scopeRef.current;

        if (
            !ownerId ||
            !scope ||
            scope.ownerId !== ownerId ||
            !scope.ready ||
            scope.busy ||
            event?.id == null
        ) {
            return false;
        }

        const eventId = String(event.id);

        // ป้องกันการกดซ้ำขณะกำลังส่ง Request
        scope.busy = true;

        setStore((previous) => ({
            ...previous,
            pendingEventId: eventId,
            mutationError: null,
        }));


        try {

            const alreadySaved = scope.items.some(
                (item) =>
                    String(item.id) === eventId,
            );


            if (alreadySaved) {

                await removeFavorite(
                    authenticatedFetch,
                    eventId,
                    scope.controller.signal,
                );

            } else {

                await saveFavorite(
                    authenticatedFetch,
                    eventId,
                    scope.controller.signal,
                );
            }


            // ไม่อัปเดตข้อมูลหากเปลี่ยนบัญชีแล้ว
            if (
                scope.controller.signal.aborted ||
                scopeRef.current !== scope
            ) {
                return false;
            }


            // อัปเดตเมื่อ Backend ทำงานสำเร็จเท่านั้น
            const nextFavorites = alreadySaved
                ? scope.items.filter(
                    (item) =>
                        String(item.id) !== eventId,
                )
                : [
                    {
                        ...event,
                        id: eventId,
                    },
                    ...scope.items,
                ];

            scope.items = nextFavorites;


            setStore((previous) => ({
                ...previous,
                favorites: nextFavorites,
            }));

            return true;

        } catch (error) {

            if (
                scope.controller.signal.aborted ||
                scopeRef.current !== scope ||
                error.name === 'AbortError'
            ) {
                return false;
            }

            setStore((previous) => ({
                ...previous,

                mutationError: {
                    eventId,

                    message: error.message ||
                        'จัดการรายการโปรดไม่สำเร็จ',
                },
            }));

            return false;

        } finally {

            scope.busy = false;

            if (
                !scope.controller.signal.aborted &&
                scopeRef.current === scope
            ) {

                setStore((previous) => ({
                    ...previous,
                    pendingEventId: null,
                }));
            }
        }
    }


    // ========================================
    // โหลดรายการโปรดใหม่
    // ========================================

    function reloadFavorites() {

        const scope = scopeRef.current;

        if (
            !ownerId ||
            !scope ||
            scope.ownerId !== ownerId ||
            scope.busy ||
            current.status === 'loading'
        ) {
            return;
        }

        scope.ready = false;

        setStore(createState(ownerId));

        setAttempt((previous) => previous + 1);
    }


    return (
        <FavoritesContext.Provider
            value={{
                favorites: current.favorites,

                favoriteCount:
                    current.favorites.length,

                status: current.status,
                error: current.error,

                pendingEventId:
                    current.pendingEventId,

                mutationError:
                    current.mutationError,

                isFavorite,
                toggleFavorite,
                reloadFavorites,
            }}
        >
            {children}
        </FavoritesContext.Provider>
    );
}


export function useFavorites() {

    const context = useContext(FavoritesContext);

    if (context === null) {

        throw new Error(
            'useFavorites must be used inside FavoritesProvider',
        );
    }

    return context;
}