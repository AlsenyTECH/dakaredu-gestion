"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function DayPicker({ day, max, label = "Jour" }: { day: string; max: string; label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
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
          if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
          // Garde les autres réglages de la page (aperçu choisi, filtres).
          const params = new URLSearchParams(searchParams.toString());
          params.set("jour", v);
          router.push(`${pathname}?${params.toString()}`);
        }}
      />
    </label>
  );
}
