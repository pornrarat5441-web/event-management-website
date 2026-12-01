export function CapacityBar({ max, current, label }) {
  const safeMax = Math.max(0, max);
  const safeCurrent = Math.max(0, current);
  const displayedCurrent = Math.min(safeCurrent, safeMax);
  const percentage = safeMax > 0
    ? (displayedCurrent / safeMax) * 100
    : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm text-gray-700">
        <span>{label}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={displayedCurrent}
        className="h-2 overflow-hidden rounded-full bg-gray-200"
      >
        <div
          className="h-full rounded-full bg-indigo-600 transition-[width]"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
