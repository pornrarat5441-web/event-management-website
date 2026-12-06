import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider.jsx";
import { organizerRequest } from "./organizerApi.js";

export function useOrganizerResource(path, revision = 0) {
  const { authenticatedFetch, user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(null);
  const key = JSON.stringify([user?.id, path, attempt, revision]);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    organizerRequest(authenticatedFetch, path, { signal: controller.signal }).then(
      result => { if (!controller.signal.aborted) setState({ key, result }); },
      error => { if (!controller.signal.aborted) setState({ key, error }); },
    );
    return () => controller.abort();
  }, [path, key, authenticatedFetch]);

  return { ...(state?.key === key ? state : null), retry: () => setAttempt(value => value + 1) };
}
