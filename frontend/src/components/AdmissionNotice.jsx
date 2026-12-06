export default function AdmissionNotice({ record }) {
  const refund = {
    PENDING: "รับเรื่องคืนเงินจำลองแล้ว",
    PROCESSING: "กำลังคืนเงินจำลอง",
    FAILED: "การคืนเงินจำลองต้องตรวจสอบ",
    COMPLETED: "คืนเงินจำลองสำเร็จแล้ว",
  }[record.refundStatus];
  const cancelled = record.eventStatus === "CANCELLED";
  if (!cancelled && !refund && !record.admissionSuspended) return null;
  return (
    <div className="my-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950" role="status">
      {cancelled && <p>อีเวนต์ถูกยกเลิก</p>}
      {refund && <p>{refund}</p>}
      {record.admissionSuspended && <p>ระงับสิทธิ์เข้างานแล้ว</p>}
    </div>
  );
}
