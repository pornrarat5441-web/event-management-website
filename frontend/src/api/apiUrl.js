const configuredUrl = import.meta.env.VITE_API_URL?.trim();

export const apiUrl = configuredUrl
    ? configuredUrl.replace(/\/+$/, '')
    : (import.meta.env.DEV ? 'http://localhost:3000' : '');
