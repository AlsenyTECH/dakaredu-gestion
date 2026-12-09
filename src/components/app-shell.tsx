"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProfileMenu } from "./ui/profile-menu";
import { ThemeToggle } from "./ui/theme-toggle";

const NAV: { group: string; items: { href: string; label: string }[] }[] = [
  {
    group: "Journée",
    items: [
      { href: "/", label: "Tableau de bord" },
      { href: "/caisse", label: "Encaisser" },
      { href: "/depenses", label: "Dépenses" },
      { href: "/bilan", label: "Bilan du jour" },
    ],
  },
  {
    group: "Registre",
    items: [
      { href: "/recus", label: "Reçus" },
      { href: "/eleves", label: "Élèves" },
      { href: "/situation", label: "Situation" },
      { href: "/transport", label: "Transport" },
      { href: "/fiche", label: "Fiche Excel" },
    ],
  },
  {
    group: "Administration",
    items: [
      { href: "/comptes", label: "Comptes" },
      { href: "/parametres", label: "Paramètres" },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  user,
  schoolYearLabel,
  children,
}: {
  user: { name: string; username: string };
  schoolYearLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/" className="sidebar-brand">
          <img src="/logo-dakaredu.jpg" alt="" />
          <div>
            <strong>Caisse DakarEDU</strong>
            <span>Année {schoolYearLabel}</span>
          </div>
        </Link>
        <nav className="nav" aria-label="Navigation principale">
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="nav-group">{g.group}</div>
              {g.items.map((it) => (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={isActive(pathname, it.href) ? "page" : undefined}
                >
                  {it.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <ProfileMenu user={user} />
          <ThemeToggle />
        </div>
      </aside>
      <main className="main" id="contenu">
        {children}
      </main>
    </div>
  );
}
