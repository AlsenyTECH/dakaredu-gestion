"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { formatAmountPlain } from "@/lib/domain/formatters";
import { DayPicker } from "@/components/ui/day-picker";

interface ExpenseRow {
  id: string;
  designation: string;
  amount: number;
  observations: string | null;
  cancelled: boolean;
  cancelReason: string | null;
  createdBy: string;
}

function dayLabel(day: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`)
  ).replace(/^./, (c) => c.toUpperCase());
}

export function ExpensesClient({ day, today, expenses }: { day: string; today: string; expenses: ExpenseRow[] }) {
  const router = useRouter();
  const [designation, setDesignation] = useState("");
  const [amount, setAmount] = useState("");
  const [observations, setObservations] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const designationRef = useRef<HTMLInputElement>(null);

  const total = expenses.filter((e) => !e.cancelled).reduce((s, e) => s + e.amount, 0);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = Number(amount.replace(/[\s  .]/g, ""));
    if (!Number.isInteger(n) || n <= 0) {
      setError("Saisissez un montant en francs, sans virgule.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/expenses", {
        body: { expenseDate: day, designation, amount: n, observations: observations.trim() || null },
      });
      setDesignation("");
      setAmount("");
      setObservations("");
      router.refresh();
      designationRef.current?.focus();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelId) return;
    setCancelError(null);
    try {
      await api(`/api/expenses/${cancelId}/cancel`, { body: { reason } });
      dialog.current?.close();
      setReason("");
      router.refresh();
    } catch (err) {
      setCancelError((err as Error).message);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Dépenses</h1>
          <p className="lead">
            {dayLabel(day)}
          </p>
        </div>
        <div className="actions">
          <DayPicker day={day} max={today} label="Autre jour" />
        </div>
      </header>

      <div className="cols-side">
        <section>
          {expenses.length === 0 ? (
            <div className="panel empty">Aucune dépense saisie pour ce jour.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Désignation</th>
                    <th>Observations</th>
                    <th className="r">Montant</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((x) => (
                    <tr key={x.id} className={x.cancelled ? "is-cancelled" : undefined}>
                      <td>
                        <span className="strike">{x.designation}</span>
                        {x.cancelled && (
                          <span className="small" style={{ display: "block" }}>
                            <span className="st st-danger">Annulée</span> {x.cancelReason}
                          </span>
                        )}
                      </td>
                      <td className="muted">{x.observations}</td>
                      <td className="r num">
                        <span className="strike">{formatAmountPlain(x.amount)}</span>
                      </td>
                      <td className="r">
                        {!x.cancelled && (
                          <button
                            type="button"
                            className="btn btn-quiet btn-sm"
                            onClick={() => {
                              setCancelId(x.id);
                              setCancelError(null);
                              dialog.current?.showModal();
                            }}
                          >
                            Annuler
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>Total des dépenses</td>
                    <td className="r num">{formatAmountPlain(total)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <aside className="panel panel-pad">
          <h2 className="h2">Nouvelle dépense</h2>
          <form onSubmit={add} className="stack" style={{ marginTop: "1rem" }}>
            <label className="field">
              <span>Désignation</span>
              <input
                ref={designationRef}
                className="input"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Ex. achat de craies, carburant bus"
                required
                minLength={2}
              />
            </label>
            <label className="field">
              <span>Montant (F CFA)</span>
              <input
                className="input num"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>
                Observations <span className="hint">(facultatif)</span>
              </span>
              <input className="input" value={observations} onChange={(e) => setObservations(e.target.value)} />
            </label>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? "Enregistrement…" : "Enregistrer la dépense"}
            </button>
          </form>
        </aside>
      </div>

      <dialog ref={dialog} className="dialog">
        <form onSubmit={confirmCancel} className="stack">
          <h2 className="h2">Annuler cette dépense ?</h2>
          <p className="muted" style={{ margin: 0 }}>
            Elle reste visible, barrée, et ne compte plus dans le bilan.
          </p>
          <label className="field">
            <span>Motif</span>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} />
          </label>
          {cancelError && (
            <p className="error-text" role="alert">
              {cancelError}
            </p>
          )}
          <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Garder la dépense
            </button>
            <button type="submit" className="btn btn-danger">
              Annuler la dépense
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
