import { useEffect } from "react";

export function useFinancialRefresh(increment) {
  useEffect(() => {
    function refresh() {
      if (!document.hidden) increment(value => value + 1);
    }
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [increment]);
}
