import { Link, NavLink } from 'react-router-dom';

import SiteNavbar from './SiteNavbar.jsx';
import { useAuth } from '../api/AuthProvider.jsx';

export default function VendorNavbar({ vendorProfileId }) {

    const { user } = useAuth();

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

        </SiteNavbar>
    );
}