// src/components/SidebarLayout.jsx
import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import SiteFooter from "./SiteFooter.jsx";

// รายการเมนูฝั่ง Vendor (สามารถปรับเปลี่ยนตาม Role ได้)
const organizerMenus = [
  {
    name: "งานของฉันทั้งหมด",
    path: (organizerProfileId) =>
      organizerProfileId
        ? `/organizer/events/${organizerProfileId}`
        : null,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 011 1v13H4V6a1 1 0 011-1z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 15 2 2 4-4" />
      </svg>
    ),
  },
  {
    name: "Dashboard รวม",
    path: (organizerProfileId) =>
      organizerProfileId
        ? `/organizer/dashboard/${organizerProfileId}`
        : null,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z" />
      </svg>
    ),
  },
  {
    name: "ประวัติงานทั้งหมด",
    path: (organizerProfileId) =>
      organizerProfileId
        ? `/organizer/history/${organizerProfileId}`
        : null,    
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 109-9 9 9 0 00-6.36 2.64L3 8" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v5h5m4-1v5l3 2" />
      </svg>
    ),
  },
  {
    name: "โปรไฟล์",
    path: (organizerProfileId) =>
      organizerProfileId
        ? `/organizer/profile/${organizerProfileId}`
        : null,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="8" r="4" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
];

export default function ogSidebarLayout({
  children,
  menus = organizerMenus,
  organizerProfileId,
}) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      {/* ฉากหลังสีดำโปร่งแสงเมื่อเปิด Sidebar บนมือถือ */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs lg:hidden"
        />
      )}

      <div className="flex flex-1">
        {/* แถบ Sidebar ด้านซ้าย */}
        <aside
          className={`fixed inset-y-0 left-0 z-20 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
            isMobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* รายการเมนู */}
          <nav className="flex-1 space-y-1.5 overflow-y-auto px-4 py-6">

            {menus.map((item) => {
              const path =
                typeof item.path === "function"
                  ? item.path(organizerProfileId)
                  : item.path;
              const linkClassName = ({ isActive } = {}) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#1242A3] text-white shadow-sm"
                    : "text-gray-600 hover:bg-slate-100 hover:text-gray-900"
                }`;

              return path ? (
                <NavLink
                  key={item.name}
                  to={path}
                  onClick={() => setIsMobileOpen(false)}
                  className={linkClassName}
                >
                  {item.icon}
                  <span>{item.name}</span>
                </NavLink>
              ) : (
                <span
                  key={item.name}
                  aria-disabled="true"
                  className={`${linkClassName()} cursor-not-allowed opacity-50`}
                >
                  {item.icon}
                  <span>{item.name}</span>
                </span>
              );
            })}
          </nav>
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

      <div className="relative z-30">
        <SiteFooter showContact={false} />
      </div>
    </div>
  );
}