import { categoryLabel } from '../../components/categoryLabel.js';
import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../api/AuthProvider.jsx";
import {
  fetchMyVendorProfile,
  getVendorCategories,
  updateMyVendorProfile,
} from "../../api/vendorApi.js";
import SidebarLayout from "../../components/sidebarLayout";

export default function VendorShopEdit() {
  const { user } = useAuth();
  return <VendorShopForm key={user.id} />;
}

function VendorShopForm() {
  const { authenticatedFetch } = useAuth();

  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedCategories, setSavedCategories] = useState([]);
  const [savedImages, setSavedImages] = useState({ logoUrl: "", coverImageUrl: "" });
  const [brokenLogo, setBrokenLogo] = useState(null);
  const pending = useRef(false);

  const [shopName, setShopName] = useState("");
  const [shopDescription, setShopDescription] = useState("");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState([]);
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [province, setProvince] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [businessRegistrationNo, setBusinessRegistrationNo] = useState("");
  const [taxId, setTaxId] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError("");

    Promise.all([
      fetchMyVendorProfile(authenticatedFetch, controller.signal),
      getVendorCategories(controller.signal),
    ])
      .then(([profile, allCategories]) => {
        if (controller.signal.aborted) return;
        setCategories(allCategories);
        setSavedCategories(profile.categories ?? []);
        setSavedImages({ logoUrl: profile.logoUrl ?? "", coverImageUrl: profile.coverImageUrl ?? "" });
        setShopName(profile.shopName ?? "");
        setShopDescription(profile.shopDescription ?? "");
        setSelectedCategoryIds((profile.categories ?? []).map((c) => c.id));
        setContactEmail(profile.contactEmail ?? "");
        setContactPhone(profile.contactPhone ?? "");
        setProvince(profile.province ?? "");
        setAddressLine(profile.addressLine ?? "");
        setLogoUrl(profile.logoUrl ?? "");
        setCoverImageUrl(profile.coverImageUrl ?? "");
        setBusinessRegistrationNo(profile.businessRegistrationNo ?? "");
        setTaxId(profile.taxId ?? "");
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setLoadError(err.message || "โหลดข้อมูลร้านค้าไม่สำเร็จ");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [authenticatedFetch, attempt]);

  function toggleCategory(catId) {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId],
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (pending.current) return;
    setSaveError("");
    setSaveSuccess("");

    if (!shopName.trim()) {
      setSaveError("กรุณากรอกชื่อร้าน");
      return;
    }
    if (selectedCategoryIds.length < 1 || selectedCategoryIds.length > 20) {
      setSaveError("เลือกหมวดหมู่ร้านค้า 1–20 หมวดหมู่");
      return;
    }

    pending.current = true;
    setSaving(true);
    const categoriesChanged = selectedCategoryIds.length !== savedCategories.length
      || savedCategories.some(category => !selectedCategoryIds.includes(category.id));
    try {
      const updated = await updateMyVendorProfile(authenticatedFetch, {
        shopName: shopName.trim(),
        shopDescription: shopDescription.trim() || null,
        ...(categoriesChanged && { categoryIds: selectedCategoryIds }),
        contactEmail: contactEmail.trim() || null,
        contactPhone: contactPhone.trim() || null,
        province: province.trim() || null,
        addressLine: addressLine.trim() || null,
        ...(logoUrl.trim() !== savedImages.logoUrl && { logoUrl: logoUrl.trim() || null }),
        ...(coverImageUrl.trim() !== savedImages.coverImageUrl && { coverImageUrl: coverImageUrl.trim() || null }),
        businessRegistrationNo: businessRegistrationNo.trim() || null,
        taxId: taxId.trim() || null,
      });

      setShopName(updated.shopName ?? "");
      setSavedCategories(updated.categories ?? []);
      setSavedImages({ logoUrl: updated.logoUrl ?? "", coverImageUrl: updated.coverImageUrl ?? "" });
      setSelectedCategoryIds((updated.categories ?? []).map((c) => c.id));
      setSaveSuccess("บันทึกข้อมูลร้านค้าเรียบร้อยแล้ว");
    } catch (err) {
      setSaveError(err.message || "บันทึกข้อมูลร้านค้าไม่สำเร็จ");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const categoryChoices = new Map(categories.map(category => [category.id, category]));
  savedCategories.forEach(category => { if (!categoryChoices.has(category.id)) categoryChoices.set(category.id, category); });
  const selectedCategoryObjects = selectedCategoryIds.map(id => categoryChoices.get(id)).filter(Boolean);

  return (
    <SidebarLayout>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-8 text-[#222544] sm:px-6 lg:py-10">
        <div className="mb-7 rounded-2xl border border-[#E2E1EF] bg-gradient-to-br from-[#EEF3FF] to-[#EAE5F8] p-5 sm:p-7">
          <h1 className="text-3xl font-bold tracking-tight text-[#272459] sm:text-4xl">ข้อมูลร้านค้าของฉัน</h1>
          <p className="text-sm text-[#62627B]">จัดการโปรไฟล์ร้านค้า หมวดหมู่ และช่องทางติดต่อ</p>
        </div>

        {isLoading ? (
          <p role="status" className="text-[#62627B]">
            กำลังโหลดข้อมูลร้านค้า...
          </p>
        ) : loadError ? (
          <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
            <p>{loadError}</p>
            <button type="button" className="underline" onClick={() => setAttempt(attempt + 1)}>ลองอีกครั้ง</button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="w-full space-y-6 rounded-2xl border border-[#E2E1EF] bg-white p-5 shadow-sm sm:p-8"
          >
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#E2E1EF] bg-gradient-to-br from-[#F1F5FF] to-[#F0EAF9] p-5">
              {logoUrl.startsWith("https://") && brokenLogo !== logoUrl ? (
                <img
                  src={logoUrl}
                  alt={shopName}
                  onError={() => setBrokenLogo(logoUrl)}
                  className="mr-3 h-24 w-24 shrink-0 rounded-full border border-[#E2E1EF] object-cover"
                />
              ) : (
                <div
                  aria-label="โลโก้ร้าน"
                  className="mr-3 flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-dashed border-[#DCDCED] bg-[#E5DFF5] text-2xl font-bold text-[#373785]"
                >
                  {shopName.trim().charAt(0).toUpperCase() || "S"}
                </div>
              )}

              <div>
                <div className="mb-2 break-words text-2xl font-bold text-[#272459] sm:text-3xl">
                  {shopName || "ชื่อร้าน"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedCategoryObjects.map((cat) => (
                    <span
                      key={cat.id}
                      className="inline-block rounded-full bg-[#E7E3F6] px-3 py-1 text-sm font-medium text-[#373785]"
                    >
                      {categoryLabel(cat.name)}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="shopName"
                className="mb-1.5 block text-sm font-medium text-[#373785]"
              >
                ชื่อร้าน *
              </label>
              <input
                type="text"
                id="shopName"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                maxLength={200}
                className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                placeholder="ชื่อร้านของคุณ"
                required
              />
            </div>

            <div>
              <span className="mb-2 block text-sm font-medium text-[#373785]">
                หมวดหมู่ร้านค้า * (เลือกได้มากกว่า 1 หมวดหมู่)
              </span>
              <div className="flex flex-wrap gap-2">
                {[...categoryChoices.values()].filter(cat => !cat.parentId || savedCategories.some(saved => saved.id === cat.id)).map((cat) => {
                  const active = selectedCategoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      disabled={saving || (!active && (!categories.some(category => category.id === cat.id) || selectedCategoryIds.length >= 20))}
                      onClick={() => toggleCategory(cat.id)}
                      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                        active
                          ? "border-[#373785] bg-[#373785] text-white"
                          : "border-[#E2E1EF] bg-[#F1EEF9] text-[#373785] hover:bg-[#E7E3F6]"
                      }`}
                    >
                      {categoryLabel(cat.name)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="shopDes"
                className="mb-1.5 block text-sm font-medium text-[#373785]"
              >
                รายละเอียดร้าน
              </label>
              <textarea
                id="shopDes"
                rows={4}
                maxLength={5000}
                value={shopDescription}
                onChange={(e) => setShopDescription(e.target.value)}
                className="mt-1 min-h-28 w-full resize-y rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                placeholder="อธิบายร้านค้าของคุณ"
              />
            </div>

            <hr className="my-6 border-t border-[#E2E1EF]" />

            <h2 className="text-xl font-semibold text-[#272459]">ข้อมูลติดต่อและรายละเอียดธุรกิจ</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="contactEmail"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  อีเมลติดต่อร้าน
                </label>
                <input
                  type="email"
                  id="contactEmail"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  maxLength={255}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="shop@example.com"
                />
              </div>

              <div>
                <label
                  htmlFor="contactPhone"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  เบอร์โทรติดต่อ
                </label>
                <input
                  type="text"
                  id="contactPhone"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  maxLength={30}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="0812345678"
                />
              </div>

              <div>
                <label
                  htmlFor="province"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  จังหวัด
                </label>
                <input
                  type="text"
                  id="province"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  maxLength={100}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="กรุงเทพมหานคร"
                />
              </div>

              <div>
                <label
                  htmlFor="addressLine"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  ที่อยู่ร้านค้า
                </label>
                <input
                  type="text"
                  id="addressLine"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  maxLength={5000}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="ที่อยู่"
                />
              </div>

              <div>
                <label
                  htmlFor="logoUrl"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  URL โลโก้ร้าน (HTTPS)
                </label>
                <input
                  type="url"
                  id="logoUrl"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  maxLength={2048}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="https://example.com/logo.jpg"
                />
              </div>

              <div>
                <label
                  htmlFor="coverImageUrl"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  URL รูปปกร้าน (HTTPS)
                </label>
                <input
                  type="url"
                  id="coverImageUrl"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  maxLength={2048}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                  placeholder="https://example.com/cover.jpg"
                />
              </div>

              <div>
                <label
                  htmlFor="businessRegistrationNo"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  เลขทะเบียนพาณิชย์
                </label>
                <input
                  type="text"
                  id="businessRegistrationNo"
                  value={businessRegistrationNo}
                  onChange={(e) => setBusinessRegistrationNo(e.target.value)}
                  maxLength={100}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                />
              </div>

              <div>
                <label
                  htmlFor="taxId"
                  className="mb-1.5 block text-sm font-medium text-[#373785]"
                >
                  เลขประจำตัวผู้เสียภาษี
                </label>
                <input
                  type="text"
                  id="taxId"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  maxLength={30}
                  className="mt-1 w-full rounded-xl border border-[#DCDCED] bg-[#FAFAFF] p-2.5 text-sm outline-none transition focus:border-[#373785] focus:ring-2 focus:ring-[#A99DD0]/40"
                />
              </div>
            </div>

            {saveError && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {saveError}
              </p>
            )}

            {saveSuccess && (
              <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                {saveSuccess}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="eh-primary disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลร้าน"}
              </button>
            </div>
          </form>
        )}
      </main>
    </SidebarLayout>
  );
}
