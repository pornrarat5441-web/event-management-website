import React, {useState, useEffect} from "react";
import {
  mockEvents,
  mockVendorApplications,
  mockVendorProducts,
} from "../../../../backend/src/mocks/vendorMock"

export default function vendorEvent() {
  const [event, setEvent] = useState(null);
  const [confirmedVendors, setConfirmedVendors] = useState([]);
  const [selectedVendorProducts, setSelectedVendorProducts] = useState([]);

  useEffect(() => {
    // 1. จำลองการดึงข้อมูล Event ID "101"
    const foundEvent = mockEvents.find((e) => e.id === "101");
    setEvent(foundEvent);

    // 2. จำลองการดึงรายชื่อ Vendor ที่ได้รับการอนุมัติ (CONFIRMED) ในงานนี้
    const approvedApps = mockVendorApplications.filter(
      (app) => app.eventId === "101" && app.status === "CONFIRMED"
    );
    setConfirmedVendors(approvedApps);
  }, []);

  // ฟังก์ชันจำลองเมื่อกดดูสินค้าของร้านค้านั้นๆ
  const handleSelectVendor = (vendorProfileId) => {
    const products = mockVendorProducts.filter(
      (prod) => prod.vendorProfileId === vendorProfileId && prod.isActive
    );
    setSelectedVendorProducts(products);
  };

  if (!event) return <div>กำลังโหลดข้อมูล...</div>;

return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* ส่วนแสดงข้อมูล Event และ Organizer */}
      <img src={event.coverImageUrl} alt={event.title} className="w-full rounded-lg mb-4" />
      <h1 className="text-3xl font-bold">{event.title}</h1>
      <p className="text-gray-600">จัดโดย: {event.organizerProfile.organizationName}</p>
      <p className="mt-2">{event.description}</p>

      {/* ส่วนแสดงร้านค้า (Vendor) ที่เข้าร่วมงาน */}
      <h2 className="text-2xl font-semibold mt-8 mb-4">ร้านค้าภายในงาน</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {confirmedVendors.map((app) => (
          <div key={app.id} className="border p-4 rounded-lg shadow-sm">
            <div className="flex items-center gap-3">
              <img
                src={app.vendorProfile.logoUrl}
                alt={app.vendorProfile.shopName}
                className="w-12 h-12 rounded-full"
              />
              <div>
                <h3 className="font-bold">{app.vendorProfile.shopName}</h3>
                <span className="text-sm bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                  บูธ {app.boothCode}
                </span>
              </div>
            </div>
            <p className="text-sm text-gray-600 mt-2">{app.vendorProfile.shopDescription}</p>
            <button
              onClick={() => handleSelectVendor(app.vendorProfile.id)}
              className="mt-3 text-sm text-indigo-600 hover:underline"
            >
              ดูสินค้าของร้านนี้
            </button>
          </div>
        ))}
      </div>

      {/* ส่วนแสดงสินค้าของร้านที่เลือก */}
      {selectedVendorProducts.length > 0 && (
        <div className="mt-8 border-t pt-6">
          <h3 className="text-xl font-semibold mb-4">รายการสินค้าแนะนำ</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {selectedVendorProducts.map((product) => (
              <div key={product.id} className="border p-3 rounded">
                <img src={product.imageUrl} alt={product.name} className="w-full h-32 object-cover mb-2" />
                <h4 className="font-medium">{product.name}</h4>
                <p className="text-green-600 font-bold">฿{product.price.toFixed(2)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}