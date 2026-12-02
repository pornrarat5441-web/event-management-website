import { Link, useParams } from "react-router-dom";

import {
  mockVendorProfiles,
  mockVendorProducts,
} from "../../../../backend/src/mocks/vendorMock.js";

import SidebarLayout from "../../components/sidebarLayout";

const priceFormatter = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
});

export default function VendorProducts() {
  const { id } = useParams();
  const vendor = mockVendorProfiles.find((profile) => profile.id === id);

  if (!vendor) {
    return (
      <main className="min-h-screen bg-slate-100 px-4 py-8">
        <div className="mx-auto max-w-6xl rounded-xl bg-white p-6">
          <p role="alert">ไม่พบข้อมูลร้านค้า</p>
          <Link
            to="/vendor-search-event"
            className="mt-4 inline-block text-indigo-700 hover:underline"
          >
            กลับไปหน้าค้นหาอีเวนต์
          </Link>
        </div>
      </main>
    );
  }

  const products = mockVendorProducts.filter(
    (product) => product.vendorProfileId === vendor.id && product.isActive,
  );

  return (
    <SidebarLayout>
    <main className="min-h-screen bg-slate-100 px-4">
      <div className="mx-auto max-w-6xl">
        <section className="mt-8">
          <div>
            <h2 className="text-4xl font-bold text-gray-900">
              My Products
            </h2>
            <p className="text-sm text-gray-600">
                  สินค้าของฉัน
            </p>
          </div>
          <div className="mb-4 flex justify-end p-7">
            <button
              className="rounded-full border bg-blue-800 py-2 px-5 text-center text-sm font-medium text-white transition hover:bg-gray-50 active:scale-[0.99]"
            >
              บันทึกข้อมูลร้าน
            </button>
          </div>
          {products.length === 0 ? (
            <p role="status" className="rounded-xl bg-white p-6 text-gray-600">
              ร้านนี้ยังไม่มีสินค้า
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="overflow-hidden rounded-xl bg-white shadow"
                >
                  <img
                    className="aspect-square w-full object-cover"
                    src={product.imageUrl}
                    alt={product.name}
                  />
                  <div className="p-4 pb-0">
                    <h3 className="font-semibold text-gray-900">
                      {product.name}
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                      {product.description}
                    </p>
                    <p className="mt-3 font-bold text-green-700">
                      {priceFormatter.format(product.price)}
                    </p>
                  </div>
                  {/* แถวปุ่มแก้ไขและลบ */}
                  <div className="flex items-center gap-3 p-4">
                    {/* ปุ่มแก้ไข (ทรงแคปซูลยาวด้านซ้าย) */}
                    <button
                      type="button"
                      onClick={() => handleEditProduct(product)}
                      className="flex-1 rounded-full border border-gray-300 bg-white py-2.5 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50 active:scale-[0.99]"
                    >
                      แก้ไข
                    </button>

                    {/* ปุ่มลบ (วงกลมสีแดงด้านขวา) */}
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(product.id)}
                      aria-label="ลบสินค้า"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EB1414] text-white shadow-sm transition hover:bg-red-700 active:scale-95"
                    >
                      {/* ไอคอนถังขยะ */}
                      <svg
                        className="h-5 w-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
    </SidebarLayout>
  );
}
