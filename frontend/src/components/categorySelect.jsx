import { categoryLabel } from './categoryLabel.js';
// src/components/CategorySelect.jsx
export default function CategorySelect({
  label = "หมวดหมู่ร้านค้า",
  value,
  onChange,
  options = [],
  placeholder = "-- กรุณาเลือกหมวดหมู่ --",
}) {
  return (
    <div className="w-full">
      {label && (
        <label className="block text-sm font-medium">
          {label}
        </label>
      )}

      <div className="relative">
        <select
          value={value}
          onChange={onChange}
          className="text-sm mt-1 w-full appearance-none rounded-lg border border-slate-300 bg-white p-2 pr-8 text-gray-900 focus:border-[#1242A3] focus:outline-none"
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((item) => (
            <option key={item.id} value={item.id}>
              {categoryLabel(item.name)}
            </option>
          ))}
        </select>

        {/* ไอคอนลูกศรชี้ลง (ปรับขนาดให้พอดีกับกล่อง p-2) */}
        <div className="pointer-events-none absolute inset-y-0 right-2.5 mt-1 flex items-center text-gray-500">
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
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}