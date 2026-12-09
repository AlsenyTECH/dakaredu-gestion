import Link from "next/link";

/** Bascule entre deux aperçus d'un même document (impression / fichier Excel). */
export function ViewSwitch({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; active: boolean }[];
}) {
  return (
    <nav className="seg" aria-label={label}>
      {items.map((it) => (
        <Link key={it.href} href={it.href} className="seg-item" aria-current={it.active ? "page" : undefined} scroll={false}>
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
