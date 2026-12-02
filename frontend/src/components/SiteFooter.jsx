import { Link } from 'react-router-dom';

export default function SiteFooter({ showContact = true }) {

    const contactRecipient =
        import.meta.env.VITE_ORGANIZER_CONTACT_EMAIL?.trim();

    function handleOrganizerContact(event) {
        event.preventDefault();

        if (!contactRecipient) return;

        const form = new FormData(event.currentTarget);
        const email = String(form.get('email')).trim();

        const subject = encodeURIComponent(
            'สนใจจัดอีเวนต์กับ EventHub'
        );

        const body = encodeURIComponent(
            `สนใจจัดอีเวนต์กับ EventHub\nอีเมลสำหรับติดต่อกลับ: ${email}\n\nรายละเอียดงาน:\n`
        );

        window.location.href =
            `mailto:${contactRecipient}?subject=${subject}&body=${body}`;
    }

    return (
        <footer
            id="organizer-contact"
            className="eh-contact"
        >
            <div className="eh-footer-inner">

                {showContact && (
                    <div>
                        <h2>Contact Us</h2>

                        <p className="mt-2">
                            สนใจจัดงานกับเรา? ใส่อีเมลที่สะดวกให้ทีมงานติดต่อกลับ
                        </p>

                        <form
                            className="eh-contact-form"
                            onSubmit={handleOrganizerContact}
                        >
                            <label
                                htmlFor="organizer-email"
                                className="sr-only"
                            >
                                อีเมลสำหรับติดต่อกลับ
                            </label>

                            <input
                                id="organizer-email"
                                type="email"
                                name="email"
                                autoComplete="email"
                                placeholder="อีเมลของคุณ"
                                required
                                disabled={!contactRecipient}
                            />

                            <button
                                type="submit"
                                className="eh-primary"
                                disabled={!contactRecipient}
                            >
                                {contactRecipient
                                    ? 'เปิดอีเมลเพื่อติดต่อ'
                                    : 'ส่งเลย'}
                            </button>
                        </form>
                    </div>
                )}

                <nav
                    aria-label="เมนูท้ายหน้า"
                    className="eh-footer-links"
                >
                    <h3>EventHub</h3>

                    <Link to="/">
                        หน้าหลัก
                    </Link>

                    <Link to="/?view=events">
                        อีเวนต์ที่กำลังจะถึง
                    </Link>

                    <Link to="/register/vendor">
                        สมัครร้านค้า
                    </Link>
                </nav>

            </div>
        </footer>
    );
}