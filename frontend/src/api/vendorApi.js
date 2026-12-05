const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export async function getMyVendorProfile(accessToken) {
    const response = await fetch(`${apiUrl}/api/me/vendor-profile`, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (!response.ok) {
        throw new Error(
            `Loading vendor profile failed: HTTP ${response.status}`,
        );
    }

    const { data } = await response.json();
    return data;
}
