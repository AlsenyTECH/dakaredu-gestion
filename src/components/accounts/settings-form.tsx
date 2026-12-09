"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import type { AppSettings } from "@/lib/domain/settings";

export function SettingsForm({
  settings,
  nextSequence,
  prefix,
}: {
  settings: AppSettings;
  nextSequence: number;
  prefix: string;
}) {
  const router = useRouter();
  const [v, setV] = useState(settings);
  const [seq, setSeq] = useState(String(nextSequence));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof AppSettings) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const n = Number(seq);
    if (!Number.isInteger(n) || n < 1 || n > 9999) {
      setMsg({ ok: false, text: "Le prochain numéro doit être compris entre 1 et 9999." });
      return;
    }
    setBusy(true);
    try {
      await api("/api/settings", {
        method: "PUT",
        body: { ...v, ...(n !== nextSequence ? { nextReceiptSequence: n } : {}) },
      });
      setMsg({ ok: true, text: "Paramètres enregistrés." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="stack" style={{ maxWidth: "44rem" }}>
      <section className="panel panel-pad">
        <h2 className="h2">Bilan imprimé (modèle Word)</h2>
        <div className="form-grid" style={{ marginTop: "1rem" }}>
          <label className="field">
            <span>Le responsable</span>
            <input className="input" value={v.bilanResponsableWord} onChange={set("bilanResponsableWord")} required />
          </label>
          <label className="field">
            <span>La caissière</span>
            <input className="input" value={v.bilanCaissiereWord} onChange={set("bilanCaissiereWord")} required />
          </label>
        </div>
      </section>
      <section className="panel panel-pad">
        <h2 className="h2">Bilan Excel</h2>
        <div className="form-grid" style={{ marginTop: "1rem" }}>
          <label className="field">
            <span>Responsable</span>
            <input className="input" value={v.bilanResponsableExcel} onChange={set("bilanResponsableExcel")} required />
          </label>
          <label className="field">
            <span>Caissier</span>
            <input className="input" value={v.bilanCaissierExcel} onChange={set("bilanCaissierExcel")} required />
          </label>
        </div>
      </section>
      <section className="panel panel-pad">
        <h2 className="h2">Numéro des reçus</h2>
        <label className="field" style={{ marginTop: "1rem", maxWidth: "20rem" }}>
          <span>Prochain numéro ce mois-ci</span>
          <input className="input num" inputMode="numeric" value={seq} onChange={(e) => setSeq(e.target.value)} />
          <span className="hint num">
            Le prochain reçu portera le n° {prefix}
            {String(Number(seq) || 0).padStart(4, "0")}. On ne peut pas revenir à un numéro déjà attribué.
          </span>
        </label>
      </section>
      {msg && (
        <p className={msg.ok ? "notice notice-ok" : "error-text"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
      <div>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Enregistrement…" : "Enregistrer les paramètres"}
        </button>
      </div>
    </form>
  );
}
