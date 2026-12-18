"use client";

import { useEffect, useRef, useState } from "react";

/** Déconnexion après 1 heure sans utilisation (clic, frappe, défilement), avec un avertissement 5 minutes avant. */
const IDLE_MS = 60 * 60 * 1000;
const WARN_MS = 55 * 60 * 1000;
/** Tant qu'on travaille sans changer de page (ex. saisie d'un formulaire), la session est prolongée toutes les 5 minutes. */
const KEEPALIVE_MS = 5 * 60 * 1000;
const STORAGE_KEY = "dakaredu-last-activity";
const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

function readShared(): number {
  // Un autre onglet ouvert sur la caisse compte aussi comme une utilisation.
  const v = Number(window.localStorage.getItem(STORAGE_KEY));
  return Number.isFinite(v) ? v : 0;
}

export function IdleLogout() {
  const lastActivity = useRef(0);
  const lastPing = useRef(0);
  const leaving = useRef(false);
  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);

  useEffect(() => {
    const now = Date.now();
    lastActivity.current = now;
    lastPing.current = now;
    window.localStorage.setItem(STORAGE_KEY, String(now));

    let lastWrite = 0;
    const onActivity = () => {
      const t = Date.now();
      lastActivity.current = t;
      if (t - lastWrite > 5000) {
        lastWrite = t;
        window.localStorage.setItem(STORAGE_KEY, String(t));
      }
    };

    const leave = (reason: "inactivite" | "expiree") => {
      if (leaving.current) return;
      leaving.current = true;
      fetch("/api/auth/logout", { method: "POST" })
        .catch(() => null)
        // Rechargement complet voulu : rien de la session précédente ne reste en mémoire dans le navigateur.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        .finally(() => window.location.assign(`/login?raison=${reason}`));
    };

    const check = () => {
      if (leaving.current) return;
      const t = Date.now();
      const last = Math.max(lastActivity.current, readShared());
      const idle = t - last;
      if (idle >= IDLE_MS) {
        leave("inactivite");
        return;
      }
      setMinutesLeft(idle >= WARN_MS ? Math.max(1, Math.ceil((IDLE_MS - idle) / 60000)) : null);
      if (last > lastPing.current && t - lastPing.current >= KEEPALIVE_MS) {
        lastPing.current = t;
        fetch("/api/auth/me", { cache: "no-store" })
          .then((res) => {
            if (res.status === 401) leave("expiree");
          })
          .catch(() => null);
      }
    };

    for (const e of EVENTS) window.addEventListener(e, onActivity, { passive: true });
    // Au retour sur l'onglet (ou au réveil de l'ordinateur), on vérifie tout de suite.
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, 20000);
    return () => {
      for (const e of EVENTS) window.removeEventListener(e, onActivity);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, []);

  if (minutesLeft === null) return null;
  return (
    <div className="idle-warning" role="alertdialog" aria-live="assertive" aria-label="Déconnexion imminente">
      <p>
        Sans utilisation, vous serez déconnecté dans {minutesLeft} minute{minutesLeft > 1 ? "s" : ""}.
      </p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          // Le clic compte comme une utilisation ; on prolonge aussi la session tout de suite.
          lastPing.current = Date.now();
          fetch("/api/auth/me", { cache: "no-store" }).catch(() => null);
          setMinutesLeft(null);
        }}
      >
        Rester connecté
      </button>
    </div>
  );
}
