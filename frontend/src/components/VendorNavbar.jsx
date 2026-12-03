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

            {vendorProfileId ? (
                <NavLink
                    to={`/vendors/${vendorProfileId}/reservation`}
                >
                    การจองบูธ
                </NavLink>
            ) : (
                <button type="button" disabled>
                    การจองบูธ
                </button>
            )}

            {vendorProfileId ? (
                <NavLink to={`/vendors/${vendorProfileId}`}>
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