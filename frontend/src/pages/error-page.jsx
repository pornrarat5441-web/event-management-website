import { Link } from 'react-router-dom';

import RoleNavbar from '../components/RoleNavbar.jsx';
import SiteFooter from '../components/SiteFooter.jsx';

const errorContent = {
    403: {
        title: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้',
        description:
            'บัญชีของคุณไม่มีสิทธิ์ใช้งานส่วนนี้ กรุณากลับหน้าหลักหรือเข้าสู่ระบบด้วยบัญชีที่เหมาะสม',
    },

    404: {
        title: 'ไม่พบหน้าที่คุณต้องการ',
        description:
            'หน้านี้อาจถูกย้าย ถูกลบ หรือที่อยู่เว็บไซต์ไม่ถูกต้อง',
    },
};

export default function ErrorPage({ code }) {
    const content = errorContent[code];

    return (
        <div className="flex min-h-screen flex-col bg-slate-50">

            <RoleNavbar
                searchButton={
                    <Link to="/events">
                        ค้นหาอีเวนต์
                    </Link>
                }
            />

            <main className="flex flex-1 items-center justify-center px-6 py-20">

                <section className="max-w-lg text-center">

                    <p className="text-8xl font-bold tracking-tight text-indigo-600">
                        {code}
                    </p>

                    <h1 className="mt-6 text-3xl font-semibold text-slate-900">
                        {content.title}
                    </h1>

                    <p className="mt-4 leading-7 text-slate-600">
                        {content.description}
                    </p>

                    <Link
                        to="/"
                        className="mt-8 inline-flex rounded-full bg-indigo-700 px-7 py-3 font-medium text-white transition hover:bg-indigo-800"
                    >
                        กลับหน้าหลัก
                    </Link>

                </section>

            </main>

            <SiteFooter showContact={false} />

        </div>
    );
}