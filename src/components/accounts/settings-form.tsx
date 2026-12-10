"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import type { AppSettings } from "@/lib/domain/settings";
import { UNIFORM_ITEMS, type UniformPrices } from "@/lib/domain/uniform-catalog";

export function SettingsForm({
  settings,
  nextSequence,
  prefix,
  uniformPrices,
}: {
  settings: AppSettings;
  nextSequence: number;
  prefix: string;
  uniformPrices: UniformPrices;
}) {
  const router = useRouter();
  const [v, setV] = useState(settings);
  const [seq, setSeq] = useState(String(nextSequence));
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(UNIFORM_ITEMS.map((i) => [i.code, String(uniformPrices[i.code])]))
  );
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
    const nextPrices: Record<string, number> = {};
    for (const item of UNIFORM_ITEMS) {
      const p = Number(prices[item.code].replace(/[\s  .]/g, ""));
      if (!Number.isInteger(p) || p <= 0) {
        setMsg({ ok: false, text: `Uniforme : le prix « ${item.label} » doit être un montant supérieur à 0.` });
        return;
      }
      nextPrices[item.code] = p;
    }
    setBusy(true);
    try {
      await api("/api/settings", {
        method: "PUT",
        body: { ...v, uniformPrices: nextPrices, ...(n !== nextSequence ? { nextReceiptSequence: n } : {}) },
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
      <section className="panel panel-pad">
        <h2 className="h2">Barre latérale</h2>
        <label className="check" style={{ marginTop: "1rem" }}>
          <input
            type="checkbox"
            checked={v.sidebarShowSituation === "oui"}
            onChange={(e) => setV((x) => ({ ...x, sidebarShowSituation: e.target.checked ? "oui" : "non" }))}
          />
          <span>Afficher la rubrique « Situation » dans la barre latérale</span>
        </label>
        <p className="small muted" style={{ margin: "0.35rem 0 0" }}>
          Masquée, la page reste accessible depuis le dossier de chaque élève.
        </p>
      </section>
      <section className="panel panel-pad">
        <h2 className="h2">Tarif de l&apos;uniforme</h2>
        <p className="small muted" style={{ margin: "0.35rem 0 0" }}>
          La caisse applique ces prix automatiquement. Un changement vaut pour les prochains encaissements ; les reçus
          déjà imprimés gardent leur prix.
        </p>
        <div className="form-grid" style={{ marginTop: "1rem" }}>
          {UNIFORM_ITEMS.map((item) => (
            <label className="field" key={item.code}>
              <span>{item.label} (F)</span>
              <input
                className="input num"
                inputMode="numeric"
                value={prices[item.code]}
                onChange={(e) => setPrices((p) => ({ ...p, [item.code]: e.target.value }))}
                required
              />
            </label>
          ))}
        </div>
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
