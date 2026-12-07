import { getPublicEvents } from './eventsApi.js';

export function loadUpcomingEvents(query, signal, { categoryId, size = 3 } = {}) {
    const now = new Date().toISOString();
    return getPublicEvents({
        pageSize: size,
        status: 'PUBLISHED',
        ...(query ? { endFrom: now } : { startFrom: now }),
        q: query,
        categoryId,
        signal,
    });
}
