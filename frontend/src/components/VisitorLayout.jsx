import { Link, Outlet } from 'react-router-dom';
import SiteNavbar from './SiteNavbar.jsx';
import SiteFooter from './SiteFooter.jsx';

export default function VisitorLayout() {
    return (
        <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
            <SiteNavbar>
                <Link to="/events">ค้นหาอีเวนต์</Link>
            </SiteNavbar>

            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
                <Outlet />
            </main>

            <SiteFooter showContact={false} />
        </div>
    );
}