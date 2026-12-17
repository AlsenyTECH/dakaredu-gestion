"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { formatAmountPlain } from "@/lib/domain/formatters";
import { DayPicker } from "@/components/ui/day-picker";

interface IncomeRow {
  id: string;
  receiptNumber: string;
  rubric: string;
  payerName: string;
  designation: string;
  amount: number;
  method: string;
  cancelled: boolean;
  cancelReason: string | null;
}

const METHODS = [
  { key: "ESPECES", label: "Espèces" },
  { key: "CHEQUE", label: "Chèque" },
  { key: "WAVE", label: "Wave" },
  { key: "ORANGE_MONEY", label: "Orange Money" },
  { key: "VIREMENT_BOA", label: "Virement BOA" },
] as const;

function dayLabel(day: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" })
    .format(new Date(`${day}T12:00:00Z`))
    .replace(/^./, (c) => c.toUpperCase());
}

export function OtherIncomeClient({
  day,
  today,
  rubrics,
  incomes,
}: {
  day: string;
  today: string;
  rubrics: string[];
  incomes: IncomeRow[];
}) {
  const router = useRouter();
  const [rubric, setRubric] = useState(rubrics[0] ?? "");
  const [payerName, setPayerName] = useState("");
  const [designation, setDesignation] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]["key"]>("ESPECES");
  const [externalRef, setExternalRef] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeIssuer, setChequeIssuer] = useState("");
  const [observations, setObservations] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const total = incomes.filter((x) => !x.cancelled).reduce((s, x) => s + x.amount, 0);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = Number(amount.replace(/[\s  .]/g, ""));
    if (!Number.isInteger(n) || n <= 0) {
      setError("Saisissez un montant en francs, sans virgule.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ income: { id: string } }>("/api/other-incomes", {
        body: {
          incomeDate: day,
          rubric,
          payerName,
          designation,
          amount: n,
          paymentMethod: method,
          externalRef: method === "ESPECES" ? null : externalRef.trim() || null,
          chequeBank: method === "CHEQUE" ? chequeBank.trim() || null : null,
          chequeIssuer: method === "CHEQUE" ? chequeIssuer.trim() || null : null,
          observations: observations.trim() || null,
        },
      });
      router.push(`/autres-recettes/${res.income.id}?imprimer=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Autres recettes</h1>
          <p className="lead">{dayLabel(day)} · argent reçu d&apos;autres que les élèves (location des locaux, dons…)</p>
        </div>
        <div className="actions">
          <DayPicker day={day} max={today} label="Autre jour" />
        </div>
      </header>

      <div className="cols-side">
        <section>
          {incomes.length === 0 ? (
            <div className="panel empty">Aucune recette de ce type pour ce jour.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Reçu</th>
                    <th>Reçu de</th>
                    <th>Désignation</th>
                    <th className="r">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {incomes.map((x) => (
                    <tr key={x.id} className={x.cancelled ? "is-cancelled" : undefined}>
                      <td>
                        <Link className="row-link num" href={`/autres-recettes/${x.id}`}>
                          {x.receiptNumber}
                        </Link>
                      </td>
                      <td>{x.payerName}</td>
                      <td>
                        <span className="strike">{x.designation}</span>
                        <span className="small muted" style={{ display: "block" }}>
                          {x.rubric}
                        </span>
                        {x.cancelled && (
                          <span className="small" style={{ display: "block" }}>
                            <span className="st st-danger">Annulée</span> {x.cancelReason}
                          </span>
                        )}
                      </td>
                      <td className="r num">
                        <span className="strike">{formatAmountPlain(x.amount)}</span>
                        <span className="small muted" style={{ display: "block" }}>
                          {x.method}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Total des autres recettes</td>
                    <td className="r num">{formatAmountPlain(total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="small muted" style={{ marginTop: "0.75rem" }}>
            Ces recettes figurent au bilan du jour, rubrique « Autres recettes (H) ». Pour annuler une recette, ouvrez son reçu.
          </p>
        </section>

        <aside className="panel panel-pad">
          <h2 className="h2">Nouvelle recette</h2>
          {rubrics.length === 0 ? (
            <p className="muted">
              Aucune rubrique. Ajoutez-en dans <Link className="link" href="/parametres">Paramètres</Link>.
            </p>
          ) : (
            <form onSubmit={add} className="stack" style={{ marginTop: "1rem" }}>
              <label className="field">
                <span>Rubrique</span>
                <select className="select" value={rubric} onChange={(e) => setRubric(e.target.value)}>
                  {rubrics.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Reçu de</span>
                <input
                  className="input"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="Nom du locataire, du donateur…"
                  required
                  minLength={2}
                />
              </label>
              <label className="field">
                <span>Désignation</span>
                <input
                  className="input"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Ex. loyer de décembre 2026"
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
                <span>Mode de paiement</span>
                <select className="select" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                  {METHODS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              {method === "CHEQUE" && (
                <>
                  <label className="field">
                    <span>Numéro du chèque</span>
                    <input className="input num" value={externalRef} onChange={(e) => setExternalRef(e.target.value)} required />
                  </label>
                  <label className="field">
                    <span>Banque</span>
                    <input className="input" value={chequeBank} onChange={(e) => setChequeBank(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Émetteur</span>
                    <input className="input" value={chequeIssuer} onChange={(e) => setChequeIssuer(e.target.value)} />
                  </label>
                </>
              )}
              {method !== "ESPECES" && method !== "CHEQUE" && (
                <label className="field">
                  <span>
                    Référence de la transaction <span className="hint">(facultatif)</span>
                  </span>
                  <input className="input" value={externalRef} onChange={(e) => setExternalRef(e.target.value)} />
                </label>
              )}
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
                {busy ? "Enregistrement…" : "Enregistrer et imprimer le reçu"}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
