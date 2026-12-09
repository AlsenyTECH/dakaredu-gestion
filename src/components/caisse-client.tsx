"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { formatAmountPlain } from "@/lib/domain/formatters";
import { StudentSearch, type SearchableStudent } from "./student-search";

export interface CaisseSchedule {
  id: string;
  category: "FRAIS_GENERAUX" | "COURS_VACANCES" | "SCOLARITE" | "TRANSPORT";
  periodCode: string;
  label: string;
  expected: number;
  paid: number;
  status: string;
}

export interface CaisseStudent extends SearchableStudent {
  birthDate: string | null;
  hasTransport: boolean;
  schedules: CaisseSchedule[];
}

type Method = "ESPECES" | "ORANGE_MONEY" | "WAVE" | "VIREMENT_BOA" | "CHEQUE";

const METHODS: { key: Method; label: string }[] = [
  { key: "ESPECES", label: "Espèces" },
  { key: "ORANGE_MONEY", label: "Orange Money" },
  { key: "WAVE", label: "Wave" },
  { key: "VIREMENT_BOA", label: "Virement BOA" },
  { key: "CHEQUE", label: "Chèque" },
];

interface AnnexDraft {
  key: number;
  rubric: string;
  amount: string;
}

interface CreatedReceipt {
  id: string;
  receiptNumber: string;
  receiptType: "SCOLARITE" | "TRANSPORT" | "AUTRE";
  amount: number;
}

const TYPE_LABEL = { SCOLARITE: "Scolarité", TRANSPORT: "Transport", AUTRE: "Autre paiement" };

function remaining(s: CaisseSchedule) {
  return Math.max(0, s.expected - s.paid);
}

function parseAmount(v: string) {
  const n = Number(v.replace(/[\s  .]/g, ""));
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

export function CaisseClient({
  students,
  rubrics,
  today,
  initialStudentId,
}: {
  students: CaisseStudent[];
  rubrics: { key: string; label: string }[];
  today: string;
  initialStudentId: string | null;
}) {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string | null>(initialStudentId);
  const student = useMemo(() => students.find((s) => s.id === studentId) ?? null, [students, studentId]);

  // Montants choisis par échéance (feeScheduleId → texte saisi)
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [annexes, setAnnexes] = useState<AnnexDraft[]>([]);
  const [method, setMethod] = useState<Method>("ESPECES");
  const [reference, setReference] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeIssuer, setChequeIssuer] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ receipts: CreatedReceipt[]; total: number; name: string } | null>(null);
  const idemKey = useRef(newKey());
  const annexCounter = useRef(0);

  function resetForm() {
    setPicked({});
    setAnnexes([]);
    setMethod("ESPECES");
    setReference("");
    setChequeBank("");
    setChequeIssuer("");
    setPaymentDate(today);
    setError(null);
    idemKey.current = newKey();
  }

  function selectStudent(id: string | null) {
    setStudentId(id);
    resetForm();
    setDone(null);
  }

  function toggle(s: CaisseSchedule) {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[s.id] !== undefined) delete next[s.id];
      else next[s.id] = String(remaining(s));
      return next;
    });
  }

  const groups = useMemo(() => {
    if (!student) return null;
    const by = (c: CaisseSchedule["category"]) => student.schedules.filter((s) => s.category === c);
    return {
      general: [...by("FRAIS_GENERAUX"), ...by("COURS_VACANCES")].filter((s) => s.status !== "NON_APPLICABLE"),
      scolarite: by("SCOLARITE"),
      transport: by("TRANSPORT").filter((s) => s.status !== "NON_APPLICABLE" || s.paid > 0),
    };
  }, [student]);

  const lines = useMemo(() => {
    if (!student) return [];
    const out: { key: string; label: string; amount: number; max?: number }[] = [];
    for (const s of student.schedules) {
      if (picked[s.id] === undefined) continue;
      const prefix =
        s.category === "SCOLARITE" ? "Scolarité " : s.category === "TRANSPORT" ? "Transport " : "";
      out.push({ key: s.id, label: `${prefix}${s.label}`, amount: parseAmount(picked[s.id]), max: remaining(s) });
    }
    for (const a of annexes) {
      const r = rubrics.find((x) => x.key === a.rubric);
      out.push({ key: `annex-${a.key}`, label: r?.label ?? a.rubric, amount: parseAmount(a.amount) });
    }
    return out;
  }, [student, picked, annexes, rubrics]);

  const total = lines.reduce((sum, l) => sum + (Number.isFinite(l.amount) ? l.amount : 0), 0);
  const invalidLine = lines.find((l) => !Number.isFinite(l.amount) || l.amount <= 0 || (l.max !== undefined && l.amount > l.max));

  async function submit() {
    if (!student) return;
    setError(null);
    if (lines.length === 0) {
      setError("Choisissez au moins un mois ou une rubrique à encaisser.");
      return;
    }
    if (invalidLine) {
      setError(
        invalidLine.max !== undefined && invalidLine.amount > invalidLine.max
          ? `${invalidLine.label} : le montant dépasse le reste dû (${formatAmountPlain(invalidLine.max)} F).`
          : `${invalidLine.label} : saisissez un montant supérieur à 0.`
      );
      return;
    }
    if (method === "CHEQUE" && (!reference.trim() || !chequeBank.trim())) {
      setError("Pour un chèque, indiquez le numéro et la banque.");
      return;
    }
    setBusy(true);
    try {
      const data = await api<{ payment: { receipts: CreatedReceipt[] } }>("/api/payments", {
        body: {
          paymentMethod: method,
          paymentDate,
          externalRef: reference.trim() || null,
          chequeBank: method === "CHEQUE" ? chequeBank.trim() : null,
          chequeIssuer: method === "CHEQUE" ? chequeIssuer.trim() || null : null,
          idempotencyKey: idemKey.current,
          allocations: Object.entries(picked).map(([feeScheduleId, v]) => ({
            feeScheduleId,
            amount: parseAmount(v),
          })),
          annexLines: annexes.map((a) => ({
            enrollmentId: student.id,
            rubric: a.rubric,
            amount: parseAmount(a.amount),
          })),
        },
      });
      setDone({
        receipts: data.payment.receipts,
        total,
        name: `${student.firstName} ${student.lastName}`,
      });
      resetForm();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Encaisser</h1>
          <p className="lead">Cherchez l&apos;élève, cochez ce qui est payé, puis imprimez le reçu.</p>
        </div>
      </header>

      {done && (
        <div className="notice notice-ok section" role="status" style={{ marginBottom: "1.5rem" }}>
          <p className="strong" style={{ margin: 0 }}>
            {formatAmountPlain(done.total)} F encaissés pour {done.name}.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
            {done.receipts.map((r) => (
              <Link key={r.id} href={`/recus/${r.id}?imprimer=1`} className="btn btn-primary">
                Imprimer le reçu {TYPE_LABEL[r.receiptType]} n° {r.receiptNumber}
              </Link>
            ))}
            <button type="button" className="btn" onClick={() => selectStudent(null)}>
              Encaisser pour un autre élève
            </button>
          </div>
        </div>
      )}

      <div className="cols-side">
        <div>
          <StudentSearch
            students={students}
            selectedId={studentId}
            onSelect={selectStudent}
            autoFocus={!initialStudentId}
          />

          {student && groups && (
            <div className="stack" style={{ marginTop: "1.75rem" }}>
              <div className="panel panel-pad">
                <div className="section-head" style={{ marginBottom: 0 }}>
                  <div>
                    <p className="h2" style={{ margin: 0 }}>
                      {student.firstName} {student.lastName}
                    </p>
                    <p className="muted" style={{ margin: 0 }}>
                      {student.className}
                      {student.birthDate &&
                        ` · né(e) le ${student.birthDate.split("-").reverse().join("/")}`}
                    </p>
                  </div>
                  <Link className="link" href={`/eleves/${student.id}`}>
                    Voir le dossier
                  </Link>
                </div>
              </div>

              {groups.general.length > 0 && (
                <ScheduleGroup title="Frais généraux" items={groups.general} picked={picked} onToggle={toggle} />
              )}
              <ScheduleGroup title="Mensualités" items={groups.scolarite} picked={picked} onToggle={toggle} />
              {groups.transport.length > 0 ? (
                <ScheduleGroup title="Transport" items={groups.transport} picked={picked} onToggle={toggle} />
              ) : (
                <p className="small faint">
                  Pas abonné au transport.{" "}
                  <Link className="link" href="/transport">
                    Inscrire au transport
                  </Link>
                </p>
              )}

              <section>
                <div className="section-head">
                  <h2 className="h2">Autres paiements</h2>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setAnnexes((a) => [...a, { key: ++annexCounter.current, rubric: rubrics[0].key, amount: "" }])
                    }
                  >
                    Ajouter une rubrique
                  </button>
                </div>
                {annexes.length === 0 ? (
                  <p className="small faint" style={{ margin: 0 }}>
                    Cantine, camp, uniforme, arriérés… : ils figurent sur un reçu à part et dans le bilan.
                  </p>
                ) : (
                  <div className="stack">
                    {annexes.map((a) => (
                      <div key={a.key} style={{ display: "grid", gridTemplateColumns: "1fr 10rem auto", gap: "0.5rem" }}>
                        <select
                          className="select"
                          aria-label="Rubrique"
                          value={a.rubric}
                          onChange={(e) =>
                            setAnnexes((all) => all.map((x) => (x.key === a.key ? { ...x, rubric: e.target.value } : x)))
                          }
                        >
                          {rubrics.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <input
                          className="input num"
                          inputMode="numeric"
                          placeholder="Montant"
                          aria-label="Montant"
                          value={a.amount}
                          onChange={(e) =>
                            setAnnexes((all) => all.map((x) => (x.key === a.key ? { ...x, amount: e.target.value } : x)))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-quiet"
                          onClick={() => setAnnexes((all) => all.filter((x) => x.key !== a.key))}
                        >
                          Retirer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        <aside className="panel panel-pad" style={{ position: "sticky", top: "1.5rem" }}>
          <h2 className="h2">Paiement</h2>
          {!student ? (
            <p className="muted">Choisissez d&apos;abord un élève.</p>
          ) : (
            <div className="stack" style={{ marginTop: "1rem" }}>
              {lines.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  Rien de coché pour l&apos;instant.
                </p>
              ) : (
                <table className="table" style={{ fontSize: "0.95rem" }}>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.key}>
                        <td style={{ paddingLeft: 0 }}>{l.label}</td>
                        <td className="r" style={{ paddingRight: 0, width: "8.5rem" }}>
                          {l.key.startsWith("annex-") ? (
                            <span className="num">{Number.isFinite(l.amount) ? formatAmountPlain(l.amount) : "—"}</span>
                          ) : (
                            <input
                              className="input num"
                              style={{ minHeight: "2.3rem", padding: "0.3rem 0.5rem" }}
                              inputMode="numeric"
                              aria-label={`Montant ${l.label}`}
                              value={picked[l.key]}
                              onChange={(e) => setPicked((p) => ({ ...p, [l.key]: e.target.value }))}
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td style={{ paddingLeft: 0 }}>Total</td>
                      <td className="r num" style={{ paddingRight: 0, fontSize: "1.25rem" }}>
                        {formatAmountPlain(total)} F
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}

              <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="label" style={{ marginBottom: "0.4rem" }}>
                  Mode de paiement
                </legend>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem 1rem" }}>
                  {METHODS.map((m) => (
                    <label key={m.key} className="check">
                      <input
                        type="radio"
                        name="method"
                        value={m.key}
                        checked={method === m.key}
                        onChange={() => setMethod(m.key)}
                      />
                      {m.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {method === "CHEQUE" && (
                <>
                  <label className="field">
                    <span>Numéro du chèque</span>
                    <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Banque</span>
                    <input className="input" value={chequeBank} onChange={(e) => setChequeBank(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>
                      Émetteur <span className="hint">(facultatif)</span>
                    </span>
                    <input className="input" value={chequeIssuer} onChange={(e) => setChequeIssuer(e.target.value)} />
                  </label>
                </>
              )}
              {(method === "ORANGE_MONEY" || method === "WAVE" || method === "VIREMENT_BOA") && (
                <label className="field">
                  <span>
                    Référence de la transaction <span className="hint">(facultatif)</span>
                  </span>
                  <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
              )}

              <label className="field">
                <span>Date du paiement</span>
                <input
                  className="input"
                  type="date"
                  value={paymentDate}
                  max={today}
                  onChange={(e) => setPaymentDate(e.target.value || today)}
                />
              </label>

              {error && (
                <p className="error-text" role="alert">
                  {error}
                </p>
              )}

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ width: "100%" }}
                disabled={busy || lines.length === 0}
                onClick={submit}
              >
                {busy ? "Enregistrement…" : `Encaisser ${formatAmountPlain(total)} F`}
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function ScheduleGroup({
  title,
  items,
  picked,
  onToggle,
}: {
  title: string;
  items: CaisseSchedule[];
  picked: Record<string, string>;
  onToggle: (s: CaisseSchedule) => void;
}) {
  return (
    <section>
      <h2 className="h2" style={{ marginBottom: "0.6rem" }}>
        {title}
      </h2>
      <div className="months">
        {items.map((s) => {
          const rest = remaining(s);
          const exempt = s.status === "EXONERE" || s.status === "NON_APPLICABLE";
          const paid = !exempt && rest === 0;
          const state = exempt ? "exempt" : paid ? "paid" : "open";
          const disabled = exempt || paid;
          return (
            <button
              key={s.id}
              type="button"
              className="month"
              data-state={state}
              aria-pressed={picked[s.id] !== undefined}
              disabled={disabled}
              onClick={() => onToggle(s)}
            >
              <span className="m-name">{s.label}</span>
              <span className="m-state num">
                {exempt
                  ? s.status === "EXONERE"
                    ? "Exonéré"
                    : "Non concerné"
                  : paid
                    ? "Payé"
                    : s.paid > 0
                      ? `Reste ${formatAmountPlain(rest)}`
                      : formatAmountPlain(rest)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
