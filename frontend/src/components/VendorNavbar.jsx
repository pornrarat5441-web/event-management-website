import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';

import SiteNavbar from './SiteNavbar.jsx';
import { useAuth } from '../api/AuthProvider.jsx';
import { getMyVendorProfile } from '../api/vendorApi.js';
import { mockVendorProfiles } from '../../../backend/src/mocks/vendorMock.js';

export default function VendorNavbar({ vendorProfileId }) {
    const { user, accessToken } = useAuth();
    const mockProfileId =
        mockVendorProfiles.find(
            (profile) => profile.userId === String(user?.id),
        )?.id;
    const [loadedProfileId, setLoadedProfileId] = useState(null);
    const [profileError, setProfileError] = useState('');
    const profileId =
        vendorProfileId ??
        user?.vendorProfileId ??
        loadedProfileId ??
        mockProfileId;

    useEffect(() => {
        if (
            user?.role !== 'VENDOR' ||
            !accessToken ||
            vendorProfileId ||
            user?.vendorProfileId
        ) {
            return undefined;
        }

        let isCurrent = true;

        getMyVendorProfile(accessToken)
            .then((profile) => {
                if (isCurrent) {
                    setLoadedProfileId(profile.id);
                    setProfileError('');
                }
            })
            .catch((error) => {
                console.error('Unable to load current vendor profile:', error);
                if (isCurrent) {
                    setProfileError(
                        'โหลดข้อมูลร้านไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
                    );
                }
            });

        return () => {
            isCurrent = false;
        };
    }, [accessToken, user?.role, user?.vendorProfileId, vendorProfileId]);

    // ผู้ที่ยังไม่ได้เข้าสู่ระบบเป็น Vendor
    if (user?.role !== 'VENDOR') {
        return (
            <SiteNavbar>
                <Link to="/">หน้าหลัก</Link>

                <Link to="/vendor-search-event">
                    ค้นหางาน
                </Link>

                <Link to="/about">เกี่ยวกับ</Link>
            </SiteNavbar>
        );
    }

    return (
        <SiteNavbar>

            <NavLink to="/vendor-search-event">
                ค้นหางาน
            </NavLink>

            {profileId ? (
                <NavLink
                    to={`/vendors/${profileId}/reservation`}
                >
                    การจองบูธ
                </NavLink>
            ) : (
                <button type="button" disabled>
                    การจองบูธ
                </button>
            )}

            {profileError && (
                <span role="alert" className="text-sm text-red-700">
                    {profileError}
                </span>
            )}

            {profileId ? (
                <NavLink to={`/vendors/${profileId}`}>
                    ร้านของฉัน
                </NavLink>
            ) : (
                <button type="button" disabled>
                    ร้านของฉัน
                </button>
            )}

        </SiteNavbar>
    );
}