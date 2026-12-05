import { getPublicEvents } from './eventsApi.js';

export function loadUpcomingEvents(query, signal) {
    return getPublicEvents({
        pageSize: 3,
        status: 'PUBLISHED',
        endFrom: new Date().toISOString(),
        q: query,
        signal,
    });
}
