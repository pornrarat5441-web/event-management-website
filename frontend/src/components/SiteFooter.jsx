import { Link } from 'react-router-dom';
import { useAuth } from '../api/AuthProvider.jsx';
import { publicContactEmail } from './publicContact.js';

export default function SiteFooter() {
    const { authStatus, sessionError } = useAuth();
    if (authStatus !== 'unauthenticated' || sessionError) {
        return <footer className="eh-short-footer"><Link to="/" className="eh-brand">EventHub</Link></footer>;
    }

    return (
        <footer className="eh-public-footer">
            <div className="eh-content eh-public-footer-inner">
                <Link to="/" className="eh-brand">EventHub</Link>
                <nav aria-label="อีเวนต์">
                    <h2>อีเวนต์</h2>
                    <Link to="/events">ค้นหาอีเวนต์</Link>
                    <Link to="/?view=events">อีเวนต์ที่กำลังจะถึง</Link>
                </nav>
                <nav aria-label="ร้านค้า">
                    <h2>ร้านค้า</h2>
                    <Link to="/register/vendor">สมัครร้านค้า</Link>
                </nav>
                <nav aria-label="เกี่ยวกับ EventHub">
                    <h2>Contact Us</h2>
                    <Link to="/about">เกี่ยวกับ EventHub</Link>
                    <a href={`mailto:${publicContactEmail}`}>{publicContactEmail}</a>
                </nav>
            </div>
        </footer>
    );
}
