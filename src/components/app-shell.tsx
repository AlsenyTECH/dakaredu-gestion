"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Banknote,
  Users,
  ReceiptText,
  FileSpreadsheet,
  Settings,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import type { SessionUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/domain/constants";

interface AppShellProps {
  user: SessionUser;
  schoolYearLabel: string;
  children: React.ReactNode;
}

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
};

const NAV_GROUPS: NavItem[][] = [
  [
    { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
    { href: "/caisse", label: "Encaissement", icon: Banknote },
    { href: "/recus", label: "Reçus", icon: ReceiptText },
  ],
  [{ href: "/eleves", label: "Élèves", icon: Users }],
  [
    { href: "/import-export", label: "Fichier Excel", icon: FileSpreadsheet },
    { href: "/parametres", label: "Paramètres", icon: Settings, adminOnly: true },
  ],
];

export function AppShell({ user, schoolYearLabel, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const navContent = (
    <div className="flex h-full flex-col">
      <Link
        href="/"
        onClick={() => setMobileOpen(false)}
        className="flex items-center gap-3 px-5 pb-5 pt-6"
      >
        <img
          src="/logo-dakaredu.jpg"
          alt=""
          className="h-9 w-9 shrink-0 object-contain"
        />
        <span className="min-w-0 leading-tight">
          <span className="block text-[15px] font-semibold text-slate-900">
            DakarEDU
          </span>
          <span className="block text-[12.5px] text-slate-500">
            Économat {schoolYearLabel}
          </span>
        </span>
      </Link>

      <nav className="flex-1 px-3" aria-label="Navigation principale">
        {NAV_GROUPS.map((group, gi) => {
          const items = group.filter(
            (item) => !item.adminOnly || user.role === "ADMIN"
          );
          if (!items.length) return null;
          return (
            <ul
              key={gi}
              className={gi > 0 ? "mt-3 border-t border-slate-200 pt-3" : ""}
            >
              {items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 rounded-md px-3 py-2 text-[14px] transition-colors ${
                        active
                          ? "bg-slate-100 font-medium text-slate-900"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden
                          className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r bg-brand"
                        />
                      )}
                      <Icon
                        className={`h-[17px] w-[17px] shrink-0 ${
                          active ? "text-brand" : "text-slate-400"
                        }`}
                        strokeWidth={1.75}
                      />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-5 py-4">
        <p className="truncate text-[13.5px] font-medium text-slate-900">
          {user.name}
        </p>
        <p className="truncate text-[12.5px] text-slate-500">
          {ROLE_LABELS[user.role]}
        </p>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 text-[13px] text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500"
        >
          Se déconnecter
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="no-print hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/25"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 bg-white">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-5 rounded-md p-1 text-slate-500 hover:bg-slate-100"
              aria-label="Fermer le menu"
            >
              <X className="h-5 w-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-slate-700 hover:bg-slate-100"
            aria-label="Ouvrir le menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-[15px] font-semibold text-slate-900">DakarEDU</span>
          <span className="ml-auto text-[13px] text-slate-500">
            {schoolYearLabel}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-7 sm:px-6 lg:px-10 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
