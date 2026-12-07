import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../api/AuthProvider.jsx";
import {
  createVendorProduct,
  deleteVendorProduct,
  getMyVendorProducts,
  updateVendorProduct,
} from "../../api/vendorApi.js";
import SidebarLayout from "../../components/sidebarLayout";

const priceFormatter = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
});

const emptyForm = {
  name: "",
  description: "",
  price: "",
  imageUrl: "",
  isActive: true,
};

function ProductImage({ product }) {
  const [failedImage, setFailedImage] = useState(null);
  if (!product.imageUrl?.startsWith("https://") || failedImage === product.imageUrl) {
    return <p className="grid aspect-square w-full place-items-center bg-gradient-to-br from-[#DAE8FF] to-[#DED9F2] p-4 text-sm text-[#62627B]">ไม่มีรูปภาพ</p>;
  }
  return <img className="aspect-square w-full object-cover" src={product.imageUrl} alt={product.name}
    onError={() => setFailedImage(product.imageUrl)} />;
}

export default function VendorProducts() {
  const { user } = useAuth();
  return <VendorProductList key={user.id} />;
}

function VendorProductList() {
  const { authenticatedFetch } = useAuth();

  const [products, setProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [filter, setFilter] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [mutationError, setMutationError] = useState("");
  const pending = useRef(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async (signal) => {
    setIsLoading(true);
    setError("");
    try {
      const { data, meta } = await getMyVendorProducts(authenticatedFetch, { signal, page, isActive: filter || undefined });
      if (!signal?.aborted) {
        setProducts(data);
        setTotalPages(meta.totalPages);
        if (page > 1 && page > meta.totalPages) setPage(Math.max(1, meta.totalPages));
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(err.message || "โหลดรายการสินค้าไม่สำเร็จ");
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [authenticatedFetch, page, filter]);

  useEffect(() => {
    const controller = new AbortController();
    loadProducts(controller.signal);
    return () => controller.abort();
  }, [loadProducts, attempt]);

  function openAddForm() {
    setEditingId(null);
    setForm(emptyForm);
    setFormError("");
    setShowForm(true);
  }

  function handleEditProduct(product) {
    setEditingId(product.id);
    setForm({
      name: product.name ?? "",
      description: product.description ?? "",
      price: product.price != null ? String(product.price) : "",
      imageUrl: product.imageUrl ?? "",
      isActive: Boolean(product.isActive),
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (pending.current) return;
    setFormError("");

    if (!form.name.trim()) {
      setFormError("กรุณากรอกชื่อสินค้า");
      return;
    }

    let parsedPrice = null;
    if (form.price.trim() !== "") {
      parsedPrice = Number(form.price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        setFormError("ราคาต้องเป็นตัวเลขที่ไม่ติดลบ");
        return;
      }
    }

    pending.current = true;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: parsedPrice,
        imageUrl: form.imageUrl.trim() || null,
        isActive: form.isActive,
      };

      if (editingId) {
        await updateVendorProduct(authenticatedFetch, editingId, payload);
      } else {
        await createVendorProduct(authenticatedFetch, payload);
      }

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      setAttempt(value => value + 1);
    } catch (err) {
      setFormError(err.message || "บันทึกสินค้าไม่สำเร็จ");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  async function updateList(action, fallback) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setMutationError("");
    try {
      await action();
      setAttempt(value => value + 1);
    } catch (err) {
      setMutationError(err.message || fallback);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function handleToggleActive(product) {
    return updateList(() => updateVendorProduct(authenticatedFetch, product.id, {
      isActive: !product.isActive,
    }), "อัปเดตสถานะสินค้าไม่สำเร็จ");
  }

  function handleDeleteProduct(productId) {
    if (!window.confirm("ต้องการลบสินค้านี้ใช่หรือไม่?")) return;
    return updateList(() => deleteVendorProduct(authenticatedFetch, productId), "ลบสินค้าไม่สำเร็จ");
  }

  return (
    <SidebarLayout>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-8 text-[#222544] sm:px-6 lg:py-10">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E1EF] bg-gradient-to-br from-[#EEF3FF] to-[#EAE5F8] p-5 sm:p-7">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#272459] sm:text-4xl">สินค้าของฉัน</h1>
            <p className="text-sm text-[#62627B]">จัดการรายการสินค้า ราคา และการแสดงสินค้าในร้านของคุณ</p>
          </div>
          <button
            type="button"
            onClick={openAddForm}
            className="eh-primary shrink-0 text-sm font-semibold"
          >
            + เพิ่มสินค้าใหม่
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSaveProduct}
            className="mb-8 rounded-2xl border border-[#E2E1EF] bg-white p-5 shadow-sm sm:p-6"
          >
            <h2 className="mb-4 text-xl font-bold text-[#222544]">
              {editingId ? "แก้ไขสินค้า" : "เพิ่มสินค้าใหม่"}
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="vendor-product-name" className="mb-1 block text-sm font-medium text-[#454568]">
                  ชื่อสินค้า *
                </label>
                <input
                  id="vendor-product-name"
                  type="text"
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="เช่น Cold Brew Coffee"
                />
              </div>

              <div>
                <label htmlFor="vendor-product-price" className="mb-1 block text-sm font-medium text-[#454568]">
                  ราคา (บาท) — เว้นว่างหากให้สอบถามที่ร้าน
                </label>
                <input
                  id="vendor-product-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="120"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="vendor-product-description" className="mb-1 block text-sm font-medium text-[#454568]">
                  รายละเอียดสินค้า
                </label>
                <textarea
                  id="vendor-product-description"
                  rows={2}
                  maxLength={5000}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="vendor-product-image" className="mb-1 block text-sm font-medium text-[#454568]">
                  URL รูปภาพสินค้า (HTTPS)
                </label>
                <input
                  id="vendor-product-image"
                  type="url"
                  maxLength={2048}
                  value={form.imageUrl}
                  onChange={(e) =>
                    setForm({ ...form, imageUrl: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="https://example.com/product.jpg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#454568]">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#373785]"
                  />
                  เปิดแสดงสินค้าให้ผู้เข้าชมเห็น
                </label>
              </div>
            </div>

            {formError && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {formError}
              </p>
            )}

            <div className="mt-5 flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="eh-primary disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกสินค้า"}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-full border border-[#DCDCED] px-5 py-2 text-sm font-medium text-[#373785] hover:bg-[#F0EEF9]"
              >
                ยกเลิก
              </button>
            </div>
          </form>
        )}

        <label className="mb-5 grid max-w-xs gap-1 text-sm font-medium">การแสดงสินค้า
          <select value={filter} className="rounded-xl border border-[#DCDCED] bg-white p-2.5 outline-none focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40" onChange={event => { setFilter(event.target.value); setPage(1); }}>
            <option value="">ทุกสินค้า</option><option value="true">แสดงอยู่</option><option value="false">ซ่อนอยู่</option>
          </select>
        </label>
        {mutationError && <p role="alert" className="mb-3 text-red-700">{mutationError}</p>}
        {isLoading ? (
          <p role="status" className="text-[#62627B]">
            กำลังโหลดรายการสินค้า...
          </p>
        ) : error ? (
          <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
            <p>{error}</p>
            <button type="button" className="underline" onClick={() => setAttempt(value => value + 1)}>ลองอีกครั้ง</button>
          </div>
        ) : products.length === 0 ? (
          <p role="status" className="rounded-2xl border border-[#E2E1EF] bg-white p-6 text-[#62627B]">
            {filter ? "ไม่พบสินค้าตามตัวกรอง" : "ร้านนี้ยังไม่มีสินค้า"}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <article
                key={product.id}
                className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E2E1EF] bg-white shadow-sm ${
                  !product.isActive ? "opacity-70" : ""
                }`}
              >
                <ProductImage product={product} />

                <div className="flex-1 p-4 pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-[#222544]">
                      {product.name}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        product.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-gray-200 text-[#62627B]"
                      }`}
                    >
                      {product.isActive ? "แสดงอยู่" : "ซ่อนอยู่"}
                    </span>
                  </div>
                  {product.description && (
                    <p className="mt-1 text-sm text-[#62627B]">
                      {product.description}
                    </p>
                  )}
                  <p className="mt-3 font-bold text-[#373785]">
                    {product.price == null
                      ? "สอบถามราคาที่ร้าน"
                      : priceFormatter.format(product.price)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#EFEDF7] p-4 mt-4">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleEditProduct(product)}
                    className="flex-1 rounded-full border border-[#DCDCED] bg-white py-2 text-center text-sm font-medium text-[#222544] transition hover:bg-[#F0EEF9]"
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleToggleActive(product)}
                    className="rounded-full border border-[#DCDCED] bg-white px-3 py-2 text-xs font-medium text-[#454568] transition hover:bg-[#F0EEF9]"
                  >
                    {product.isActive ? "ซ่อน" : "แสดง"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleDeleteProduct(product.id)}
                    aria-label="ลบสินค้า"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700 transition hover:bg-red-100"
                  >
                    <svg
                      className="h-4 w-4"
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
        {(page > 1 || page < totalPages) && (
          <nav aria-label="แบ่งหน้า" className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm text-[#373785]">
            <button type="button" className="underline" disabled={page <= 1 || isLoading} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
            <span>หน้า {page}</span>
            <button type="button" className="underline" disabled={page >= totalPages || isLoading} onClick={() => setPage(page + 1)}>ถัดไป</button>
          </nav>
        )}
      </main>
    </SidebarLayout>
  );
}
