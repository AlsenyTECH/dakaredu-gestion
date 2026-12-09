"use client";

import { usePathname, useRouter } from "next/navigation";

export function DayPicker({ day, max, label = "Jour" }: { day: string; max: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="input"
        type="date"
        defaultValue={day}
        max={max}
        onChange={(e) => {
          const v = e.target.value;
          if (/^\d{4}-\d{2}-\d{2}$/.test(v)) router.push(`${pathname}?jour=${v}`);
        }}
      />
    </label>
  );
}
