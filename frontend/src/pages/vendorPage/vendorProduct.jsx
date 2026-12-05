import { useCallback, useEffect, useState } from "react";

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

export default function VendorProducts() {
  const { authenticatedFetch } = useAuth();

  const [products, setProducts] = useState([]);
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
      const data = await getMyVendorProducts(authenticatedFetch, { signal });
      if (!signal?.aborted) {
        setProducts(data);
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
  }, [authenticatedFetch]);

  useEffect(() => {
    const controller = new AbortController();
    loadProducts(controller.signal);
    return () => controller.abort();
  }, [loadProducts]);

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
      await loadProducts();
    } catch (err) {
      setFormError(err.message || "บันทึกสินค้าไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(product) {
    try {
      await updateVendorProduct(authenticatedFetch, product.id, {
        isActive: !product.isActive,
      });
      await loadProducts();
    } catch (err) {
      setError(err.message || "อัปเดตสถานะสินค้าไม่สำเร็จ");
    }
  }

  async function handleDeleteProduct(productId) {
    if (!window.confirm("ต้องการลบสินค้านี้ใช่หรือไม่?")) return;
    try {
      await deleteVendorProduct(authenticatedFetch, productId);
      setProducts((prev) => prev.filter((p) => p.id !== productId));
    } catch (err) {
      setError(err.message || "ลบสินค้าไม่สำเร็จ");
    }
  }

  return (
    <SidebarLayout>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-gray-900">My Products</h1>
            <p className="text-sm text-gray-600">สินค้าของฉัน</p>
          </div>
          <button
            type="button"
            onClick={openAddForm}
            className="rounded-xl bg-[#1242A3] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900"
          >
            + เพิ่มสินค้าใหม่
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSaveProduct}
            className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-md"
          >
            <h2 className="mb-4 text-xl font-bold text-gray-900">
              {editingId ? "แก้ไขสินค้า" : "เพิ่มสินค้าใหม่"}
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  ชื่อสินค้า *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                  placeholder="เช่น Cold Brew Coffee"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  ราคา (บาท) — เว้นว่างหากให้สอบถามที่ร้าน
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                  placeholder="120"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  รายละเอียดสินค้า
                </label>
                <textarea
                  rows={2}
                  maxLength={5000}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  URL รูปภาพสินค้า (HTTPS)
                </label>
                <input
                  type="url"
                  maxLength={2048}
                  value={form.imageUrl}
                  onChange={(e) =>
                    setForm({ ...form, imageUrl: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                  placeholder="https://example.com/product.jpg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#1242A3]"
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
                className="rounded-xl bg-[#1242A3] px-5 py-2 text-sm font-medium text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกสินค้า"}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                ยกเลิก
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p role="status" className="text-gray-600">
            กำลังโหลดรายการสินค้า...
          </p>
        ) : error ? (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
            {error}
          </p>
        ) : products.length === 0 ? (
          <p role="status" className="rounded-xl bg-white p-6 text-gray-600">
            ร้านนี้ยังไม่มีสินค้า กดปุ่ม &ldquo;+ เพิ่มสินค้าใหม่&rdquo; เพื่อเริ่มต้น
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <article
                key={product.id}
                className={`overflow-hidden rounded-xl bg-white shadow ${
                  !product.isActive ? "opacity-70" : ""
                }`}
              >
                {product.imageUrl ? (
                  <img
                    className="aspect-square w-full object-cover"
                    src={product.imageUrl}
                    alt={product.name}
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center bg-slate-100 text-sm text-slate-400">
                    ไม่มีรูปภาพ
                  </div>
                )}

                <div className="p-4 pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-gray-900">
                      {product.name}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        product.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {product.isActive ? "แสดงอยู่" : "ซ่อนอยู่"}
                    </span>
                  </div>
                  {product.description && (
                    <p className="mt-1 text-sm text-gray-600">
                      {product.description}
                    </p>
                  )}
                  <p className="mt-3 font-bold text-green-700">
                    {product.price == null
                      ? "สอบถามราคาที่ร้าน"
                      : priceFormatter.format(product.price)}
                  </p>
                </div>

                <div className="flex items-center gap-2 p-4">
                  <button
                    type="button"
                    onClick={() => handleEditProduct(product)}
                    className="flex-1 rounded-full border border-gray-300 bg-white py-2 text-center text-sm font-medium text-gray-900 transition hover:bg-gray-50"
                  >
                    แก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(product)}
                    className="rounded-full border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50"
                  >
                    {product.isActive ? "ซ่อน" : "แสดง"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(product.id)}
                    aria-label="ลบสินค้า"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EB1414] text-white shadow-sm transition hover:bg-red-700"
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
      </main>
    </SidebarLayout>
  );
}
