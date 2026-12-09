"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

export function PasswordForm({ minLength, forced = false }: { minLength: number; forced?: boolean }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (next !== confirm) {
      setError("Les deux saisies du nouveau mot de passe ne sont pas identiques.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/password", { body: { currentPassword: current, newPassword: next } });
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ maxWidth: "26rem" }}>
      <label className="field">
        <span>{forced ? "Mot de passe provisoire" : "Mot de passe actuel"}</span>
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Nouveau mot de passe</span>
        <input
          className="input"
          type="password"
          autoComplete="new-password"
          minLength={minLength}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          required
        />
        <span className="hint">
          Au moins {minLength} caractères. Une phrase courte que vous retenez facilement est idéale.
        </span>
      </label>
      <label className="field">
        <span>Confirmer le nouveau mot de passe</span>
        <input
          className="input"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
      </label>
      {error && <p className="error-text" role="alert">{error}</p>}
      {done && <p className="notice notice-ok" role="status">Mot de passe modifié.</p>}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? "Enregistrement…" : "Changer le mot de passe"}
      </button>
    </form>
  );
}
