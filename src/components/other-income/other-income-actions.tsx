"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

export function OtherIncomeActions({ id, cancelled, autoPrint }: { id: string; cancelled: boolean; autoPrint: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const printed = useRef(false);

  useEffect(() => {
    if (autoPrint && !printed.current) {
      printed.current = true;
      const t = setTimeout(() => window.print(), 300);
      return () => clearTimeout(t);
    }
  }, [autoPrint]);

  async function cancel(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/other-incomes/${id}/cancel`, { body: { reason } });
      dialog.current?.close();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="actions">
      <button type="button" className="btn btn-primary btn-lg" onClick={() => window.print()}>
        Imprimer
      </button>
      {!cancelled && (
        <button type="button" className="btn btn-danger btn-lg" onClick={() => dialog.current?.showModal()}>
          Annuler la recette
        </button>
      )}
      <dialog ref={dialog} className="dialog">
        <form onSubmit={cancel} className="stack">
          <h2 className="h2">Annuler cette recette ?</h2>
          <p className="muted" style={{ margin: 0 }}>
            Le reçu sera marqué « annulé » et la recette sort du bilan du jour. Elle reste visible, barrée.
          </p>
          <label className="field">
            <span>Motif</span>
            <input
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex. erreur de montant, chèque refusé"
              required
              minLength={3}
            />
          </label>
          {error && <p className="error-text" role="alert">{error}</p>}
          <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Garder la recette
            </button>
            <button type="submit" className="btn btn-danger" disabled={busy}>
              {busy ? "Annulation…" : "Annuler la recette"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
