export function readReservationRequest(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

export function saveReservationRequest(key, value) {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Continue with in-memory state when browser storage is unavailable.
  }
}

export const requestRetentionMs = 24 * 60 * 60 * 1000;
