import { useState } from "react";
import { NavLink, useParams } from "react-router-dom";
import SiteFooter from "./SiteFooter.jsx";

const vendorMenus = [
  {
    name: "การจองบูธ",
    path: (vendorProfileId) =>
      vendorProfileId
        ? `/vendors/${vendorProfileId}/reservation`
        : null,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 011 1v13H4V6a1 1 0 011-1z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 15 2 2 4-4" />
      </svg>
    ),
  },
  {
    name: "สินค้าของฉัน",
    path: (vendorProfileId) =>
      vendorProfileId ? `/vendors/${vendorProfileId}` : null,
    end: true,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
  },
  {
    name: "ประวัติการจองบูธ",
    path: (vendorProfileId) =>
      vendorProfileId ? `/vendors/${vendorProfileId}/history` : null,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
  },
  {
    name: "ข้อมูลร้านค้า",
    path: (vendorProfileId) =>
      vendorProfileId ? `/vendors/${vendorProfileId}/edit` : null,
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
  },
  {
    name: "การชำระเงิน",
    path: (vendorProfileId) =>
      vendorProfileId ? `/vendors/${vendorProfileId}/payment` : null,    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2 7h20M4 5h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 15h4" />
      </svg>
    ),
  },
];

export default function SidebarLayout({
  children,
  menus = vendorMenus,
  vendorProfileId,
}) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { id } = useParams();
  const currentVendorProfileId = vendorProfileId ?? id;

  const vendorTheme = menus === vendorMenus;

  return (
    <div className={`flex min-h-screen flex-col ${vendorTheme ? "bg-[#FAFAFF] text-[#222544]" : "bg-slate-100"}`}>
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs lg:hidden"
        />
      )}

      <div className="flex flex-1">
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-white transition-transform duration-300 ease-in-out lg:static lg:z-auto lg:translate-x-0 ${vendorTheme ? "border-[#E2E1EF]" : "border-slate-200"} ${
            isMobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <nav aria-label="เมนูจัดการ" className="flex-1 space-y-1.5 overflow-y-auto px-4 py-6">
            {vendorTheme && <p className="mb-4 px-3.5 text-xs font-semibold text-[#62627B]">จัดการร้านค้าของฉัน</p>}
            {menus.map((item) => {
              const path =
                typeof item.path === "function"
                  ? item.path(currentVendorProfileId)
                  : item.path;
              const linkClassName = ({ isActive } = {}) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? (vendorTheme ? "bg-[#373785] text-white shadow-sm" : "bg-[#1242A3] text-white shadow-sm")
                    : (vendorTheme ? "text-[#454568] hover:bg-[#EEEBF8] hover:text-[#373785]" : "text-gray-600 hover:bg-slate-100 hover:text-gray-900")
                }`;

              return path ? (
                <NavLink
                  key={item.name}
                  to={path}
                  end={item.end}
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

        <div className="flex min-w-0 flex-1 flex-col">
          <header className={`sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white px-4 lg:hidden ${vendorTheme ? "border-[#E2E1EF]" : "border-slate-200"}`}>
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              aria-label="เปิดเมนูจัดการ"
              aria-expanded={isMobileOpen}
              className="rounded-lg p-2 text-gray-600 hover:bg-slate-100"
            >
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className={`text-lg font-bold ${vendorTheme ? "text-[#373785]" : "text-[#1242A3]"}`}>EventHub</span>
            <div className="w-8" />
          </header>

          <main className="flex-1">{children}</main>
        </div>
      </div>

      <div className="relative z-30">
        <SiteFooter showContact={false} />
      </div>
    </div>
  );
}
