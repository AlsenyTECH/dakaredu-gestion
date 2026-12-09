"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronsUpDown, LogOut, UserRound } from "lucide-react";

export function initials(name: string): string {
  const parts = name.replace(/^(M\.|Mme|Mlle)\s+/i, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : (parts[0][1] ?? "");
  return (first + last).toUpperCase();
}

/** Bouton compact en bas de la barre latérale : il ouvre le profil et la déconnexion. */
export function ProfileMenu({ user }: { user: { name: string; username: string } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        wrap.current?.querySelector<HTMLButtonElement>(".me")?.focus();
      }
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    wrap.current?.querySelector<HTMLElement>(".menu-item")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    setLeaving(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div ref={wrap} className="me-wrap" style={{ flex: 1, minWidth: 0, display: "flex" }}>
      <button
        type="button"
        className="me"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="avatar" aria-hidden>
          {initials(user.name)}
        </span>
        <span className="me-name">{user.name}</span>
        <ChevronsUpDown size={16} aria-hidden style={{ marginLeft: "auto", flex: "none", opacity: 0.7 }} />
      </button>
      {open && (
        <div className="menu" role="menu" id={menuId} aria-label="Mon compte">
          <div className="menu-head">
            <strong>{user.name}</strong>
            <small>Identifiant : {user.username}</small>
          </div>
          <Link href="/profil" role="menuitem" className="menu-item" onClick={() => setOpen(false)}>
            <UserRound size={18} aria-hidden />
            Mon profil et mot de passe
          </Link>
          <button type="button" role="menuitem" className="menu-item is-danger" onClick={logout} disabled={leaving}>
            <LogOut size={18} aria-hidden />
            {leaving ? "Déconnexion…" : "Se déconnecter"}
          </button>
        </div>
      )}
    </div>
  );
}
