import { Link, NavLink } from 'react-router-dom';

import SiteNavbar from './SiteNavbar.jsx';
import { useAuth } from '../api/AuthProvider.jsx';

export default function OrganizerNavbar({ organizerProfileId, headerRef, searchButton }) {

    const { user } = useAuth();

    // ผู้ที่ยังไม่ได้เข้าสู่ระบบเป็น Organizer
    if (user?.role !== 'ORGANIZER') {
        return (
            <SiteNavbar className="eh-organizer-nav">
                <Link to="/">หน้าหลัก</Link>

                {organizerProfileId ? (
                    <Link to={`/organizer/events/${organizerProfileId}`}>
                        ค้นหางาน
                    </Link>
                ) : (
                    <button type="button" disabled>
                        ค้นหางาน
                    </button>
                )}

                <Link to="/about">เกี่ยวกับ</Link>
            </SiteNavbar>
        );
    }

    return (
        <SiteNavbar headerRef={headerRef} className="eh-nav">

            <NavLink to="/">
                หน้าหลัก
            </NavLink>

            {searchButton}

            {organizerProfileId ? (
                <NavLink
                    to={`/organizer/events/${organizerProfileId}`}
                >
                    งานของฉัน
                </NavLink>
            ) : (
                <button type="button" disabled>
                    งานของฉัน
                </button>
            )}

            {organizerProfileId ? (
                <NavLink to={`/organizer/dashboard/${organizerProfileId}`}>
                    Dashboard รวม
                </NavLink>
            ) : (
                <button type="button" disabled>
                    Dashboard รวม
                </button>
            )}

        </SiteNavbar>
    );
}
