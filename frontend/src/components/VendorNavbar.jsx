import { NavLink } from 'react-router-dom';

import SiteNavbar from './SiteNavbar.jsx';

export default function VendorNavbar({
    vendorProfileId,
    headerRef,
    searchButton,
}) {
    return (
        <SiteNavbar headerRef={headerRef}>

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