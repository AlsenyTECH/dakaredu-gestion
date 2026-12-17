"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

export function ReceiptActions({
  paymentId,
  cancelled,
  cancellable = true,
  autoPrint,
  receiptCount,
}: {
  paymentId: string;
  cancelled: boolean;
  cancellable?: boolean;
  autoPrint: boolean;
  receiptCount: number;
}) {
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
      await api(`/api/payments/${paymentId}/cancel`, { body: { reason } });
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
      {!cancelled && cancellable && (
        <button type="button" className="btn btn-danger btn-lg" onClick={() => dialog.current?.showModal()}>
          Annuler le paiement
        </button>
      )}
      <dialog ref={dialog} className="dialog">
        <form onSubmit={cancel} className="stack">
          <h2 className="h2">Annuler ce paiement ?</h2>
          <p className="muted" style={{ margin: 0 }}>
            {receiptCount > 1
              ? `Les ${receiptCount} reçus de ce paiement seront marqués « annulé ».`
              : "Le reçu sera marqué « annulé »."}{" "}
            Les mois concernés redeviennent à payer. Le reçu reste visible dans l&apos;historique.
          </p>
          <label className="field">
            <span>Motif</span>
            <input
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex. erreur de mois, chèque refusé"
              required
              minLength={3}
            />
          </label>
          {error && <p className="error-text" role="alert">{error}</p>}
          <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Garder le paiement
            </button>
            <button type="submit" className="btn btn-danger" disabled={busy}>
              {busy ? "Annulation…" : "Annuler le paiement"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
