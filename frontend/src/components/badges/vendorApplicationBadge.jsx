const STATUS_CONFIG = {
PENDING_PAYMENT: {
    label: "รอชำระเงิน",
    className: "bg-amber-50 text-amber-700 border-amber-200",
    dotColor: "bg-amber-500",
  },
  PAYMENT_EXPIRED: {
    label: "เกินกำหนดชำระ",
    className: "bg-slate-100 text-slate-600 border-slate-200",
    dotColor: "bg-slate-400",
  },
  PAID_PENDING_REVIEW: {
    label: "รอผู้จัดตรวจสอบ",
    className: "bg-[#A99DD0]/25 text-[#3C5DA0] border-[#A99DD0]",
    dotColor: "bg-[#3C5DA0]",
  },
  CONFIRMED: {
    label: "อนุมัติแล้ว",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotColor: "bg-emerald-500",
  },
  REJECTED: {
    label: "ไม่ผ่านการอนุมัติ",
    className: "bg-red-50 text-red-700 border-red-200",
    dotColor: "bg-red-500",
  },
  CANCELLED: {
    label: "ยกเลิกแล้ว",
    className: "bg-gray-100 text-gray-600 border-gray-200",
    dotColor: "bg-gray-400",
  },
};

export default function StatusBadge({ status, showDot = true, customLabel }) {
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