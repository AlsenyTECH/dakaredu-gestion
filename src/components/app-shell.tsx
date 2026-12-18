"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { ProfileMenu } from "./ui/profile-menu";
import { IdleLogout } from "./idle-logout";
import { ThemeToggle } from "./ui/theme-toggle";

const NAV: { group: string; items: { href: string; label: string }[] }[] = [
  {
    group: "Journée",
    items: [
      { href: "/", label: "Tableau de bord" },
      { href: "/caisse", label: "Encaisser" },
      { href: "/depenses", label: "Dépenses" },
      { href: "/autres-recettes", label: "Autres recettes" },
      { href: "/bilan", label: "Bilan du jour" },
    ],
  },
  {
    group: "Registre",
    items: [
      { href: "/recus", label: "Reçus" },
      { href: "/eleves", label: "Élèves" },
      { href: "/factures", label: "Factures" },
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
  hiddenHrefs = [],
  children,
}: {
  user: { name: string; username: string };
  schoolYearLabel: string;
  /** Rubriques masquées dans Paramètres (ex. « /situation »). */
  hiddenHrefs?: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Sur téléphone, le menu se replie ; il se referme après chaque changement de page.
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  return (
    <div className="shell">
      <aside className="sidebar" data-open={open}>
        <div className="sidebar-top">
          <Link href="/" className="sidebar-brand">
            <img src="/logo-dakaredu.jpg" alt="" />
            <div>
              <strong>Caisse DakarEDU</strong>
              <span>Année {schoolYearLabel}</span>
            </div>
          </Link>
          <button
            type="button"
            className="icon-btn nav-toggle"
            aria-expanded={open}
            aria-controls="nav-principale"
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
        <nav className="nav" id="nav-principale" aria-label="Navigation principale">
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="nav-group">{g.group}</div>
              {g.items.filter((it) => !hiddenHrefs.includes(it.href)).map((it) => (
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
      <IdleLogout />
    </div>
  );
}
