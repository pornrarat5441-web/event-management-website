const STATUS_CONFIG = {
    ACTIVE: {
        label: 'พร้อมใช้งาน',
        style: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },

    USED: {
        label: 'ใช้งานแล้ว',
        style: 'bg-blue-50 text-blue-700 border-blue-200',
    },

    CANCELLED: {
        label: 'ยกเลิกแล้ว',
        style: 'bg-red-50 text-red-700 border-red-200',
    },

    EXPIRED: {
        label: 'หมดอายุ',
        style: 'bg-slate-100 text-slate-600 border-slate-200',
    },

    REFUNDED: {
        label: 'คืนเงินแล้ว',
        style: 'bg-purple-50 text-purple-700 border-purple-200',
    },
};

export default function TicketStatusBadge({ status }) {
    const config = STATUS_CONFIG[status] ?? {
        label: 'ไม่ทราบสถานะ',
        style: 'bg-slate-100 text-slate-600 border-slate-200',
    };

    return (
        <span
            className={`
                inline-flex items-center gap-2 rounded-full
                border px-3 py-1 text-xs font-semibold
                ${config.style}
            `}
        >
            <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-current"
            />

            {config.label}
        </span>
    );
}