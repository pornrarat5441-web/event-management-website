import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { publicContactEmail } from '../components/publicContact.js';

export default function About() {
    const { hash } = useLocation();
    const contact = useRef(null);
    useEffect(() => {
        if (hash === '#contact-admin') contact.current?.focus();
    }, [hash]);

    return (
        <div className="about-page">

            <section
                className="about-intro"
                aria-labelledby="about-title"
            >
                <div>
                    <p className="about-label">
                        เกี่ยวกับ EventHub
                    </p>

                    <h1 id="about-title">
                        เชื่อมทุกคนเข้ากับอีเวนต์ที่ใช่
                    </h1>

                    <p className="about-lead">
                        EventHub คือพื้นที่ที่เชื่อมผู้เข้าร่วมงาน
                        ร้านค้า และผู้จัดอีเวนต์เข้าด้วยกัน
                        เพื่อให้การค้นหางาน การจองพื้นที่ขายของ
                        และการจัดอีเวนต์เป็นเรื่องง่ายขึ้น
                    </p>
                </div>

                <figure className="about-ticket-wrap">

                    <div
                        className="about-ticket"
                        aria-hidden="true"
                    >
                        <div className="about-ticket-main">
                            <p>EventHub</p>

                            <strong>
                                YOUR NEXT EVENT
                            </strong>

                            <span>
                                ค้นพบประสบการณ์ใหม่ ๆ
                            </span>
                        </div>

                        <div className="about-ticket-stub">
                            <span>PASS</span>
                            <strong>01</strong>
                        </div>
                    </div>

                    <figcaption>
                        ทุกประสบการณ์เริ่มต้นจากอีเวนต์ที่ใช่
                    </figcaption>

                </figure>
            </section>

            <div className="about-stories">

                {/* Visitor */}
                <section className="about-story">
                    <p className="about-label">
                        สำหรับผู้เข้าร่วมงาน
                    </p>

                    <h2>
                        ค้นพบสิ่งที่คุณสนใจ
                    </h2>

                    <p>
                        ค้นหาอีเวนต์จากชื่อ หมวดหมู่ หรือสถานที่
                        และเลือกเข้าร่วมงานที่ตรงกับความสนใจของคุณ
                    </p>

                    <Link to="/?q=ดนตรี">
                        ลองค้นหางานดนตรี
                    </Link>
                </section>

                {/* Vendor */}
                <section className="about-story about-story-vendor">

                    <p className="about-label">
                        สำหรับร้านค้า
                    </p>

                    <h2>
                        พาร้านค้าของคุณไปเจอลูกค้าใหม่
                    </h2>

                    <p>
                        ค้นหาอีเวนต์และพื้นที่ขายของที่เหมาะกับร้านค้าของคุณ
                        เพื่อเพิ่มโอกาสในการพบลูกค้าใหม่
                    </p>

                    <Link to="/register/vendor">
                        สมัครบัญชีร้านค้า
                    </Link>
                </section>

                {/* Organizer */}
                <section className="about-story about-story-organizer">

                    <div>
                        <p className="about-label">
                            สำหรับผู้จัดงาน
                        </p>

                        <h2>
                            สร้างอีเวนต์ไปด้วยกัน
                        </h2>
                    </div>

                    <div>
                        <p>
                            ติดต่อทีม EventHub เพื่อวางแผนการจัดงาน
                            การจัดการพื้นที่บูธ และการเปิดขายบัตร
                        </p>

                        <a href="#contact-admin">
                            คุยกับเราเรื่องจัดงาน
                        </a>
                    </div>

                </section>
            </div>
            <section id="contact-admin" ref={contact} tabIndex={-1}
                className="eh-public-about-contact" aria-labelledby="contact-admin-title">
                <div>
                    <h2 id="contact-admin-title">Contact Admin</h2>
                    <p>ติดต่อทีม EventHub เพื่อขอจัดอีเวนต์</p>
                </div>
                <a className="eh-public-button" href={`mailto:${publicContactEmail}`}>{publicContactEmail}</a>
            </section>
        </div>
    );
}
