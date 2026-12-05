import VendorNavbar from './VendorNavbar.jsx';
import SiteFooter from './SiteFooter.jsx';

export default function VendorPageLayout({ children, showFooter = false }) {
    return (
        <div className="eh-vendor-shell flex min-h-screen flex-col">
            <VendorNavbar />
            <div className="flex-1">{children}</div>
            {showFooter && <SiteFooter showContact={false} />}
        </div>
    );
}
