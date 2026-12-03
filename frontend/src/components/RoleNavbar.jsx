import { Link } from 'react-router-dom';

import { useAuth } from '../api/AuthProvider.jsx';

import SiteNavbar from './SiteNavbar.jsx';
import VisitorNavbar from './VisitorNavbar.jsx';
import VendorNavbar from './VendorNavbar.jsx';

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

    // Guest และ Role ที่ยังไม่มี Navbar เฉพาะ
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