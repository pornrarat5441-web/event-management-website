import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';

import { getMyVendorProfile } from '../api/vendorApi.js';
import { useAuth } from '../api/AuthProvider.jsx';
import SiteNavbar from './SiteNavbar.jsx';

export default function VendorNavbar({
    vendorProfileId,
    headerRef,
    searchButton,
}) {
    const { accessToken } = useAuth();
    const [profileId, setProfileId] = useState(vendorProfileId ?? null);
    const [profileError, setProfileError] = useState('');

    useEffect(() => {
        let ignore = false;

        setProfileError('');

        if (vendorProfileId) {
            setProfileId(vendorProfileId);
            return () => {
                ignore = true;
            };
        }

        if (!accessToken) {
            setProfileId(null);
            return () => {
                ignore = true;
            };
        }

        setProfileId(null);

        getMyVendorProfile(accessToken)
            .then((profile) => {
                if (!ignore) {
                    setProfileId(profile.id);
                }
            })
            .catch((error) => {
                if (!ignore) {
                    console.error('Loading vendor profile failed:', error);
                    setProfileError('โหลดข้อมูลร้านค้าไม่สำเร็จ');
                }
            });

        return () => {
            ignore = true;
        };
    }, [accessToken, vendorProfileId]);

    return (
        <SiteNavbar vendorProfileId={profileId} headerRef={headerRef}>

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

            {searchButton}

        </SiteNavbar>
    );
}