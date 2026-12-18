"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client/api";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/login", { body: { username: username.trim().toLowerCase(), password } });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-side">
        <img src="/logo-dakaredu.jpg" alt="Complexe académique DakarEDU" />
        <div>
          <p className="h1" style={{ maxWidth: "22rem" }}>Caisse du Complexe académique DakarEDU</p>
          <p className="lead" style={{ maxWidth: "26rem" }}>
            Encaissements, reçus, dépenses et bilan du jour.
          </p>
        </div>
        <div>
          <ThemeToggle />
        </div>
      </div>
      <div className="auth-form">
        <form onSubmit={submit} className="stack">
          <h1 className="h2">Connexion</h1>
          <Suspense fallback={null}>
            <LogoutReason />
          </Suspense>
          <label className="field">
            <span>Identifiant</span>
            <input
              className="input input-lg"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
            />
          </label>
          <label className="field">
            <span>Mot de passe</span>
            <input
              className="input input-lg"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-lg" type="submit" disabled={busy} style={{ width: "100%" }}>
            {busy ? "Connexion…" : "Se connecter"}
          </button>
          <p className="small faint">
            Mot de passe oublié : un autre compte de la comptabilité peut le réinitialiser depuis « Comptes ».
          </p>
        </form>
      </div>
    </div>
  );
}

/** Message après une déconnexion automatique. */
function LogoutReason() {
  const reason = useSearchParams().get("raison");
  if (reason !== "inactivite" && reason !== "expiree") return null;
  return (
    <p className="notice" role="status" style={{ margin: 0 }}>
      {reason === "inactivite"
        ? "Vous avez été déconnecté après 1 heure sans utilisation. Reconnectez-vous pour continuer."
        : "Votre session a expiré. Reconnectez-vous pour continuer."}
    </p>
  );
}
