export async function organizerRequest(authenticatedFetch, path, options) {
  const response = await authenticatedFetch(path, options);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    const error = new Error(body?.message || "โหลดข้อมูลผู้จัดงานไม่สำเร็จ");
    error.status = response.status;
    error.code = body?.error;
    error.details = body?.details;
    throw error;
  }
  return body;
}

export function organizerEventPath(id, section = "") {
  return `/api/organizer/events/${encodeURIComponent(id)}${section ? "/" + section : ""}`;
}
