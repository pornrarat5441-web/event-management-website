import { NavLink } from 'react-router-dom';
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
    return (
        <SiteNavbar headerRef={headerRef} publicDesign searchAction={searchButton}>

            {/* ค้นหาอีเวนต์ */}
            {!searchButton && (
                <NavLink
                    to="/events"
                    className={getNavClass}
                >
                    ค้นหาอีเวนต์
                </NavLink>
            )}

            {/* เริ่มซื้อบัตรโดยเลือกอีเวนต์ */}
            <NavLink
                to="/events?intent=purchase"
                className="rounded-full px-4 py-2 hover:bg-indigo-50"
            >
                การซื้อ
            </NavLink>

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
