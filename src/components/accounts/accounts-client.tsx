"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

interface Account {
  id: string;
  username: string;
  name: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

function fmt(iso: string | null) {
  if (!iso) return "Jamais connecté";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dakar" }).format(
    new Date(iso)
  );
}

export function AccountsClient({ meId, minLength, users }: { meId: string; minLength: number; users: Account[] }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState<Account | null>(null);
  const [resetPwd, setResetPwd] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    setBusy(true);
    try {
      await api("/api/users", { body: { username, name, password } });
      setOk(`Compte « ${username.trim().toLowerCase()} » créé. Communiquez le mot de passe provisoire à son titulaire : il le changera à la première connexion.`);
      setUsername("");
      setName("");
      setPassword("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(u: Account) {
    setError(null);
    try {
      await api(`/api/users/${u.id}`, { method: "PATCH", body: { isActive: !u.isActive } });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetFor) return;
    setResetError(null);
    try {
      await api(`/api/users/${resetFor.id}`, { method: "PATCH", body: { resetPassword: resetPwd } });
      dialog.current?.close();
      setOk(`Mot de passe de « ${resetFor.username} » réinitialisé. Il devra le changer à sa prochaine connexion.`);
      setResetPwd("");
      router.refresh();
    } catch (err) {
      setResetError((err as Error).message);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Comptes</h1>
          <p className="lead">Chaque compte a les mêmes accès. Un compte désactivé est déconnecté aussitôt.</p>
        </div>
      </header>

      {ok && (
        <p className="notice notice-ok" role="status" style={{ marginBottom: "1.5rem" }}>
          {ok}
        </p>
      )}

      <div className="cols-side">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Identifiant</th>
                <th>Dernière connexion</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={!u.isActive ? "is-cancelled" : undefined}>
                  <td>
                    <span className="strong">{u.name}</span>
                    {u.id === meId && <span className="small muted"> (vous)</span>}
                    {!u.isActive && (
                      <span className="st st-neutral" style={{ marginLeft: "0.5rem" }}>
                        Désactivé
                      </span>
                    )}
                    {u.isActive && u.mustChangePassword && (
                      <span className="st st-warn" style={{ marginLeft: "0.5rem" }}>
                        Mot de passe provisoire
                      </span>
                    )}
                  </td>
                  <td className="num">{u.username}</td>
                  <td className="small muted">{fmt(u.lastLoginAt)}</td>
                  <td className="r" style={{ whiteSpace: "nowrap" }}>
                    {u.id !== meId && (
                      <>
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          onClick={() => {
                            setResetFor(u);
                            setResetError(null);
                            dialog.current?.showModal();
                          }}
                        >
                          Nouveau mot de passe
                        </button>
                        <button type="button" className="btn btn-quiet btn-sm" onClick={() => toggle(u)}>
                          {u.isActive ? "Désactiver" : "Réactiver"}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <aside className="panel panel-pad">
          <h2 className="h2">Créer un compte</h2>
          <form onSubmit={create} className="stack" style={{ marginTop: "1rem" }}>
            <label className="field">
              <span>Nom affiché</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Mme Diallo" required />
            </label>
            <label className="field">
              <span>Identifiant de connexion</span>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ex. diallo"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
              <span className="hint">Lettres minuscules, chiffres, point ou tiret.</span>
            </label>
            <label className="field">
              <span>Mot de passe provisoire</span>
              <input
                className="input"
                type="text"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={minLength}
                required
              />
              <span className="hint">Au moins {minLength} caractères. À changer à la première connexion.</span>
            </label>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Création…" : "Créer le compte"}
            </button>
          </form>
        </aside>
      </div>

      <dialog ref={dialog} className="dialog">
        <form onSubmit={reset} className="stack">
          <h2 className="h2">Nouveau mot de passe pour {resetFor?.name}</h2>
          <p className="muted" style={{ margin: 0 }}>
            Le compte est déconnecté et devra choisir son propre mot de passe à la prochaine connexion.
          </p>
          <label className="field">
            <span>Mot de passe provisoire</span>
            <input
              className="input"
              type="text"
              autoComplete="off"
              value={resetPwd}
              onChange={(e) => setResetPwd(e.target.value)}
              minLength={minLength}
              required
            />
          </label>
          {resetError && (
            <p className="error-text" role="alert">
              {resetError}
            </p>
          )}
          <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Fermer
            </button>
            <button type="submit" className="btn btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
