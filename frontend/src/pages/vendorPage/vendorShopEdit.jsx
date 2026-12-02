import { useState } from "react";
import CategorySelect from "../../../dist/src/components/categorySelect";
import SidebarLayout from "../../components/sidebarLayout";

export default function VendorShopEdit() {
const [categoryId, setCategoryId] = useState("");

  // ข้อมูลตัวเลือก (สามารถดึงมาจากไฟล์ Mock Data หรือ API ได้)
  const mockVendorCategories = [
    { id: "1", name: "อาหารและเครื่องดื่ม" },
    { id: "2", name: "งานคราฟต์และแฮนด์เมด" },
    { id: "3", name: "ศิลปะและภาพวาดประกอบ" },
    { id: "4", name: "แฟชั่นและเครื่องประดับ" },
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    console.log("หมวดหมู่ที่เลือก ID:", categoryId);
  };

  return (
    <SidebarLayout>
    <div className="mx-auto max-w-6xl pt-6">
      <div className="mb-7">
        <h1 className="text-4xl font-bold text-gray-900">
          My Profile
        </h1>
        <p className="text-sm text-gray-600">ข้อมูลร้านค้าของฉัน</p>
      </div>
    </div>
    <main class="flex min-h-screen bg-slate-100 px-6">
        <form action="#" className="w-full max-w-4xl space-y-5 rounded-2xl bg-white p-8 shadow-lg">
            <div className="flex items-center gap-4">
              <div
                aria-label="พื้นที่สำหรับใส่รูปโลโก้ร้าน"
                className="h-28 w-28 shrink-0 rounded-full border border-dashed border-gray-300 bg-gray-100 mr-3"
              />

              <div>
                <div className="mb-2 text-4xl font-bold text-gray-900">ชื่อร้าน</div>
                <div>
                  <div className="inline-block rounded-full bg-gray-200/90 px-3 py-1 text-sm font-semibold text-gray-700 mr-2">
                    Drinks
                  </div>
                  <div className="inline-block rounded-full bg-gray-200/90 px-3 py-1 text-sm font-semibold text-gray-700 mr-2">
                    Coffee
                  </div>
                  <div className="inline-block rounded-full bg-gray-200/90 px-3 py-1 text-sm font-semibold text-gray-700 mr-2">
                    Nature
                  </div>
                </div>
              </div>
            </div>


            <div class="mb-4">
                <label for="shopName" class="block mb-2.5 text-sm font-medium text-heading">ชื่อร้าน</label>
                <input type="text" id="shopName" class="text-sm mt-1 w-full rounded-lg border border-slate-300 p-2 placeholder:text-body" placeholder="ชื่อร้านของคุณ" required />
            </div>
            <CategorySelect
                    label="เลือกหมวดหมู่ร้านค้าของคุณ"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    options={mockVendorCategories}
                  />
            <div>
                <label
                  htmlFor="shopDes"
                  className="block mb-2.5 text-sm font-medium text-heading"
                >
                  รายละเอียดร้าน
                </label>
                <textarea
                  id="shopDes"
                  rows={4}
                  className="mt-1 min-h-32 w-full resize-y rounded-lg border border-slate-300 p-2 text-sm placeholder:text-body"
                  placeholder="อธิบายร้านค้าของคุณด้วยสโลแกนสุดเก๋"
                  required
                />
                <hr class="border-t border-gray-300 my-7" />
                <div class="mb-4">
                    <label for="shopName" class="block mb-2.5 text-sm font-medium text-heading">ชื่อเจ้าของร้าน</label>
                    <input type="text" id="shopName" class="text-sm mt-1 w-full rounded-lg border border-slate-300 p-2 placeholder:text-body" placeholder="ชื่อผู้ลงชื่อขาย" required />
                </div>
                <div class="mb-4">
                    <label for="shopName" class="block mb-2.5 text-sm font-medium text-heading">อีเมล</label>
                    <input type="text" id="shopName" class="text-sm mt-1 w-full rounded-lg border border-slate-300 p-2 placeholder:text-body" placeholder="อีเมลของร้านค้า" required />
                </div>
                <div class="mb-4">
                    <label for="shopName" class="block mb-2.5 text-sm font-medium text-heading">เบอร์โทรติดต่อ</label>
                    <input type="text" id="shopName" class="text-sm mt-1 w-full rounded-lg border border-slate-300 p-2 placeholder:text-body" placeholder="เบอร์ติดต่อของร้านค้า" required />
                </div>
            </div>
            <div class="mx-y flex justify-end">
              <button class="rounded-full border bg-blue-800 py-2 px-5 text-center text-sm font-medium text-white transition hover:bg-gray-50 active:scale-[0.99]">บันทึกข้อมูลร้าน</button>
            </div>
        </form>
    </main>
    </SidebarLayout>
  )
}