// src/components/SidebarLayout.jsx
import { useState } from "react";
import { NavLink, Link } from "react-router-dom";

// รายการเมนูฝั่ง Vendor (สามารถปรับเปลี่ยนตาม Role ได้)
const organizerMenus = [
  {
    name: "งานของฉัน",
    path: "/vendor/search",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 011 1v13H4V6a1 1 0 011-1z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 15 2 2 4-4" />
      </svg>
    ),
  },
  {
    name: "Dashboard",
    path: "/vendor/products",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z" />
      </svg>
    ),
  },
  {
    name: "Analytic",
    path: "/vendor/search",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18h18" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 15v3m4-8v8m4-12v12" />
      </svg>
    ),
  },
  {
    name: "ประวัติงานทั้งหมด",
    path: "/vendor/search",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 109-9 9 9 0 00-6.36 2.64L3 8" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v5h5m4-1v5l3 2" />
      </svg>
    ),
  },
  {
    name: "การตั้งค่า",
    path: "/vendor/applications",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M2 14h4m4-6h4m4 8h4" />
      </svg>
    ),
  },
];

export default function ogSidebarLayout({ children, menus = organizerMenus }) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* ฉากหลังสีดำโปร่งแสงเมื่อเปิด Sidebar บนมือถือ */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* แถบ Sidebar ด้านซ้าย */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* ส่วนหัว Logo / ชื่อระบบ */}
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#1242A3] to-[#A99DD0] font-bold text-white shadow-sm">
              EH
            </div>
            <span className="text-xl font-bold tracking-tight text-gray-900">
              Event<span className="text-[#1242A3]">Hub</span>
            </span>
          </Link>

          {/* ปุ่มปิดบนมือถือ */}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-slate-100 lg:hidden"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* รายการเมนู */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-4 py-6">

          {menus.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setIsMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#1242A3] text-white shadow-sm"
                    : "text-gray-600 hover:bg-slate-100 hover:text-gray-900"
                }`
              }
            >
              {item.icon}
              <span>{item.name}</span>
            </NavLink>
          ))}
        </nav>

        {/* ส่วนท้าย Sidebar: โปรไฟล์ผู้ใช้และปุ่มออกจากระบบ */}
        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <img
              src="https://placehold.co/100x100?text=Shop"
              alt="Shop Avatar"
              className="h-10 w-10 rounded-full object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900">
                Roast & Brew Studio
              </p>
              <p className="truncate text-xs text-gray-500">Vendor Account</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => console.log("Logout")}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            ออกจากระบบ
          </button>
        </div>
      </aside>

      {/* พื้นที่เนื้อหาหลักทางด้านขวา */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar เฉพาะหน้าจอมือถือ (แสดงปุ่ม Hamburger เปิดเมนู) */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="rounded-lg p-2 text-gray-600 hover:bg-slate-100"
          >
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="text-lg font-bold text-[#1242A3]">EventHub</span>
          <div className="w-8" />
        </header>

        {/* เนื้อหาของแต่ละหน้า (Children) */}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}