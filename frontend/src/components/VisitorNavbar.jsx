import { Link, NavLink, useLocation } from 'react-router-dom';
import SiteNavbar from './SiteNavbar.jsx';

function getNavClass({ isActive }) {
    return isActive
        ? 'rounded-full bg-indigo-50 px-4 py-2 font-medium text-indigo-700'
        : 'rounded-full px-4 py-2 hover:bg-indigo-50';
}

export default function VisitorNavbar({
    headerRef,
    searchButton,
}) {
    const { pathname, search } = useLocation();
    const browsing = pathname === '/events' && new URLSearchParams(search).get('intent') !== 'purchase';
    const purchasing = pathname === '/events' && !browsing;

    return (
        <SiteNavbar headerRef={headerRef} publicDesign searchAction={searchButton}>

            {/* ค้นหาอีเวนต์ */}
            {!searchButton && (
                <Link
                    to="/events"
                    aria-current={browsing ? 'page' : undefined}
                    className={getNavClass({ isActive: browsing })}
                >
                    ค้นหาอีเวนต์
                </Link>
            )}

            {/* เริ่มซื้อบัตรโดยเลือกอีเวนต์ */}
            <Link
                to="/events?intent=purchase"
                aria-current={purchasing ? 'page' : undefined}
                className={getNavClass({ isActive: purchasing })}
            >
                การซื้อ
            </Link>

            {/* ตั๋วของฉัน */}
            <NavLink
                to="/my-tickets"
                className={getNavClass}
            >
                ตั๋วของฉัน
            </NavLink>

            {/* อีเวนต์โปรด */}
            <NavLink
                to="/favorites"
                className={getNavClass}
            >
                อีเวนต์โปรด
            </NavLink>

            {/* ประวัติการสั่งซื้อ */}
            <NavLink
                to="/orders"
                className={getNavClass}
            >
                ประวัติการสั่งซื้อ
            </NavLink>

        </SiteNavbar>
    );
}
