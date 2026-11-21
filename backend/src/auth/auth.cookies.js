//ตัวจัดการ refresh cookie
export function setRefreshCookie(       //ส่ง refresh token ผ่าน Set-Cookie โดยใช้อายุที่เหลือของ session
    res,
    token,
    sessionExpiresAt,
    config,
) {
    const maxAge = sessionExpiresAt.getTime() - Date.now();

    if (maxAge <= 0) {
        throw new Error('Cannot set a cookie for an expired session');
    }

    res.cookie(config.refreshCookieName, token, {
        ...config.cookieOptions,
        maxAge,
    });
}

export function clearRefreshCookie(res, config) {      //ล้าง cookie ตอน Logout หรือพบ session ใช้ไม่ได้
    res.clearCookie(
        config.refreshCookieName,
        config.cookieOptions,
    );
}