"use client";

import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";

/** Recherche à mesure de la saisie : à partir de 2 lettres (ou champ vidé), les résultats se resserrent seuls. */
export const LIVE_SEARCH_MIN_CHARS = 2;
const DELAY_MS = 300;

export function liveSearchQuery(form: HTMLFormElement): string {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    const v = String(value).trim();
    if (v) params.set(key, v);
  }
  return params.toString();
}

export function LiveSearchForm({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pending, startTransition] = useTransition();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const apply = () => {
    if (!form.current) return;
    const qs = liveSearchQuery(form.current);
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <form
      ref={form}
      className={className}
      style={style}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        window.clearTimeout(timer.current);
        apply();
      }}
      onChange={(e) => {
        const el = e.target as unknown as HTMLInputElement | HTMLSelectElement;
        window.clearTimeout(timer.current);
        if (el.type === "search" || el.type === "text") {
          const n = el.value.trim().length;
          if (n > 0 && n < LIVE_SEARCH_MIN_CHARS) return;
          timer.current = window.setTimeout(apply, DELAY_MS);
        } else {
          apply();
        }
      }}
    >
      {children}
    </form>
  );
}
