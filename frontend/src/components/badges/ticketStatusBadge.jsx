const STATUS_CONFIG = {
  DRAFT: {
    label: "Not sale",
    className: "bg-slate-100 text-slate-700 border-slate-200",
    dotColor: "bg-slate-500",
  },
  ON_SALE: {
    label: "On Sale",
    className: "bg-[#EAF1FF] text-[#1242A3] border-[#C9D8F4]",
    dotColor: "bg-[#1242A3]",
  },
  SOLD_OUT: {
    label: "Sold Out",
    className: "bg-[#A99DD0]/25 text-[#3C5DA0] border-[#A99DD0]",
    dotColor: "bg-[#3C5DA0]",
  },
  CLOSED: {
    label: "Close",
    className: "bg-[#EEF0F4] text-[#4B5563] border-[#D7DBE2]",
    dotColor: "bg-[#737B8C]",
  },
};

export default function TicketBadge({ status, showDot = true, customLabel }) {
  // ดึงค่า config ตาม status ที่ส่งมา (ถ้าไม่ตรงกับที่มี ให้ใช้ค่า fallback)
  const config = STATUS_CONFIG[status] || {
    label: status || "ไม่ทราบสถานะ",
    className: "bg-gray-100 text-gray-700 border-gray-200",
    dotColor: "bg-gray-400",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${config.className}`}
    >
      {showDot && (
        <span className={`h-1.5 w-1.5 rounded-full ${config.dotColor}`} />
      )}
      {customLabel || config.label}
    </span>
  );
}