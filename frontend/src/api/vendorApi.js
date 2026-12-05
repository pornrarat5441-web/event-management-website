const apiUrl = (
    import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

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

export async function fetchMyVendorProfile(authenticatedFetch, signal) {
    const response = await authenticatedFetch('/api/me/vendor-profile', { signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data) {
        throw new Error('โหลดข้อมูลร้านค้าไม่สำเร็จ');
    }
    return result.data;
}

export async function updateMyVendorProfile(authenticatedFetch, payload) {
    const response = await authenticatedFetch('/api/me/vendor-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data) {
        throw new Error(
            result?.message || 'บันทึกข้อมูลร้านค้าไม่สำเร็จ',
        );
    }
    return result.data;
}

export async function getVendorCategories(signal) {
    const response = await fetch(`${apiUrl}/api/vendor-categories`, { signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.data)) {
        throw new Error('โหลดหมวดหมู่ร้านค้าไม่สำเร็จ');
    }
    return result.data;
}

export async function getVendorApplicationsDetail(authenticatedFetch, signal) {
    const response = await authenticatedFetch('/api/vendor/applications', { signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result)) {
        throw new Error('โหลดรายการจองบูธไม่สำเร็จ');
    }
    return result;
}

export async function getMyVendorProducts(authenticatedFetch, { isActive, signal } = {}) {
    const params = new URLSearchParams({ page: '1', pageSize: '100' });
    if (isActive !== undefined) {
        params.set('isActive', String(isActive));
    }
    const response = await authenticatedFetch(`/api/me/vendor-products?${params}`, { signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(result?.data)) {
        throw new Error('โหลดรายการสินค้าไม่สำเร็จ');
    }
    return result.data;
}

export async function createVendorProduct(authenticatedFetch, payload) {
    const response = await authenticatedFetch('/api/me/vendor-products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data) {
        throw new Error(result?.message || 'เพิ่มสินค้าไม่สำเร็จ');
    }
    return result.data;
}

export async function updateVendorProduct(authenticatedFetch, productId, payload) {
    const response = await authenticatedFetch(
        `/api/me/vendor-products/${encodeURIComponent(productId)}`,
        {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        },
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.data) {
        throw new Error(result?.message || 'แก้ไขสินค้าไม่สำเร็จ');
    }
    return result.data;
}

export async function deleteVendorProduct(authenticatedFetch, productId) {
    const response = await authenticatedFetch(
        `/api/me/vendor-products/${encodeURIComponent(productId)}`,
        { method: 'DELETE' },
    );
    if (!response.ok) {
        throw new Error('ลบสินค้าไม่สำเร็จ');
    }
}
