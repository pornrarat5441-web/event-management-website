import { Link } from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';

import SiteNavbar from './SiteNavbar.jsx';
import VisitorNavbar from './VisitorNavbar.jsx';
import VendorNavbar from './VendorNavbar.jsx';
import OrganizerNavbar from './OrganizerNavbar.jsx';
import { useOrganizerResource } from '../api/useOrganizerResource.js';

function OrganizerHomeNavbar(props) {
    const profile = useOrganizerResource('/api/me/organizer-profile');
    return <OrganizerNavbar {...props} organizerProfileId={profile.result?.data.id} />;
}

export default function RoleNavbar({
    headerRef,
    searchButton,
}) {
    const {
        user,
        authStatus,
        isCheckingSession,
        sessionError,
    } = useAuth();

    // รอให้ตรวจสอบบัญชีเสร็จก่อนแสดงเมนูตาม Role
    if (
        isCheckingSession ||
        authStatus === 'checking' ||
        sessionError
    ) {
        return (
            <SiteNavbar headerRef={headerRef} />
        );
    }

    // Visitor
    if (user?.role === 'VISITOR') {
        return (
            <VisitorNavbar
                headerRef={headerRef}
                searchButton={searchButton}
            />
        );
    }

    // Vendor
    if (user?.role === 'VENDOR') {
        return (
            <VendorNavbar
                headerRef={headerRef}
                searchButton={searchButton}
            />
        );
    }

    if (user?.role === 'ORGANIZER') {
        return <OrganizerHomeNavbar headerRef={headerRef} searchButton={searchButton} />;
    }

    // Guest
    return (
        <SiteNavbar headerRef={headerRef}>

            <Link to="/">
                หน้าหลัก
            </Link>

            {searchButton}

            <Link to="/about">
                เกี่ยวกับ
            </Link>

        </SiteNavbar>
    );
}
