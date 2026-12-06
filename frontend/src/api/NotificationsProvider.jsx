import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthProvider.jsx";

const NotificationsContext = createContext(null);
export const useNotifications = () => useContext(NotificationsContext);

export function NotificationsProvider({ children }) {
  const { user, authenticatedFetch } = useAuth();
  const userId = user?.id;
  const initial = { data: null, unreadCount: null, pending: true };
  const request = useRef(null);
  const patch = useRef(null);
  const lastFetch = useRef(0);
  const currentQuery = useRef({ page: 1, unread: false });
  const [feed, setFeed] = useState(initial);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState("");

  const refresh = useCallback(({ page, unread } = currentQuery.current) => {
    if (!userId) return;
    const key = `${userId}:${page}:${unread}`;
    if (request.current?.key === key) return;
    request.current?.controller.abort();
    const controller = new AbortController();
    lastFetch.current = Date.now();
    request.current = { key, controller };
    currentQuery.current = { page, unread };
    const params = new URLSearchParams({ page, pageSize: 10 });
    if (unread) params.set("isRead", "false");
    setFeed(previous => ({ ...(previous.owner === userId ? previous : { unreadCount: null }), owner: userId, data: null, error: "", pending: true }));
    authenticatedFetch(`/api/me/notifications?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Failed to load notices");
        const body = await response.json();
        if (!controller.signal.aborted) setFeed({ owner: userId, data: body, unreadCount: body.meta.unreadCount, pending: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeed(previous => ({ ...previous, data: null,
          pending: false, error: "โหลดการแจ้งเตือนไม่สำเร็จ" }));
      })
      .finally(() => {
        if (request.current?.controller === controller) request.current = null;
      });
  }, [authenticatedFetch, userId]);

  useEffect(() => {
    currentQuery.current = { page: 1, unread: false };
    setMarking(false);
    setMarkError("");
    refresh();
    function restore(event) {
      if (document.hidden) return;
      if (event.type === "visibilitychange" && Date.now() - lastFetch.current < 30_000) return;
      refresh();
    }
    document.addEventListener("visibilitychange", restore);
    window.addEventListener("eventhub:notifications:refresh", restore);
    return () => {
      document.removeEventListener("visibilitychange", restore);
      window.removeEventListener("eventhub:notifications:refresh", restore);
      request.current?.controller.abort();
      request.current = null;
      patch.current?.abort();
      patch.current = null;
    };
  }, [refresh]);

  async function markRead(id) {
    if (patch.current) return;
    const controller = new AbortController();
    patch.current = controller;
    setMarking(true);
    setMarkError("");
    try {
      const response = await authenticatedFetch(`/api/me/notifications/${encodeURIComponent(id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isRead: true }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Failed to mark read");
      if (!controller.signal.aborted) {
        request.current?.controller.abort();
        request.current = null;
        refresh();
      }
    } catch {
      if (!controller.signal.aborted) setMarkError("บันทึกสถานะอ่านไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      if (patch.current === controller) patch.current = null;
      if (!controller.signal.aborted) setMarking(false);
    }
  }

  const summary = feed.owner === userId ? feed : initial;
  const value = user ? { ...summary, refresh, markRead, marking, markError, user } : null;
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
