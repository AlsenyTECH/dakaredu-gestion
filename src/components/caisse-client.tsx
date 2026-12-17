"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Minus, Plus } from "lucide-react";
import { api } from "@/lib/client/api";
import { formatAmountPlain } from "@/lib/domain/formatters";
import {
  UNIFORM_ITEMS,
  UNIFORM_MAX_QUANTITY,
  buildUniformLines,
  type UniformCode,
  type UniformPrices,
} from "@/lib/domain/uniform-catalog";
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
  /** Uniforme déjà acheté cette année (paiements non annulés). */
  uniformHistory: { label: string; date: string; receiptNumber: string | null }[];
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
  uniformPrices,
  today,
  initialStudentId,
}: {
  students: CaisseStudent[];
  rubrics: { key: string; label: string }[];
  uniformPrices: UniformPrices;
  today: string;
  initialStudentId: string | null;
}) {
  const router = useRouter();
  const [studentId, setStudentId] = useState<string | null>(initialStudentId);
  const student = useMemo(() => students.find((s) => s.id === studentId) ?? null, [students, studentId]);

  // Montants choisis par échéance (feeScheduleId → texte saisi)
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [annexes, setAnnexes] = useState<AnnexDraft[]>([]);
  // Uniforme : quantité par article (0 = non pris)
  const [uniformQty, setUniformQty] = useState<Partial<Record<UniformCode, number>>>({});
  const [method, setMethod] = useState<Method>("ESPECES");
  const [reference, setReference] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeIssuer, setChequeIssuer] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{
    paymentId: string;
    receipts: CreatedReceipt[];
    total: number;
    name: string;
  } | null>(null);
  // Cadre invisible qui charge les reçus du paiement et ouvre l'impression sans quitter la caisse
  const printFrame = useRef<HTMLIFrameElement>(null);
  const printPending = useRef(false);
  const [printState, setPrintState] = useState<"idle" | "loading" | "ready">("idle");

  function printNow() {
    const w = printFrame.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  }
  const idemKey = useRef(newKey());
  const annexCounter = useRef(0);

  function resetForm() {
    setPicked({});
    setAnnexes([]);
    setUniformQty({});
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

  function pickMany(items: CaisseSchedule[]) {
    setPicked((prev) => {
      const next = { ...prev };
      const all = items.every((s) => next[s.id] !== undefined);
      for (const s of items) {
        if (all) delete next[s.id];
        else if (next[s.id] === undefined) next[s.id] = String(remaining(s));
      }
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

  const uniformItems = useMemo(
    () =>
      UNIFORM_ITEMS.filter((i) => (uniformQty[i.code] ?? 0) > 0).map((i) => ({
        code: i.code,
        quantity: uniformQty[i.code] ?? 0,
      })),
    [uniformQty]
  );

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
    buildUniformLines(uniformItems, uniformPrices).forEach((u, i) => {
      out.push({ key: `uniform-${i}`, label: u.label.replace(/^UNIFORME – /, "Uniforme : "), amount: u.amount });
    });
    return out;
  }, [student, picked, annexes, rubrics, uniformItems, uniformPrices]);

  // Un reçu par type : Scolarité (frais généraux et mensualités), Transport, Autres paiements
  const receiptCount = useMemo(() => {
    if (!student) return 0;
    const types = new Set<string>();
    for (const sc of student.schedules) {
      if (picked[sc.id] === undefined) continue;
      types.add(sc.category === "TRANSPORT" ? "TRANSPORT" : "SCOLARITE");
    }
    if (annexes.length > 0 || uniformItems.length > 0) types.add("AUTRE");
    return types.size;
  }, [student, picked, annexes, uniformItems]);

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
      const data = await api<{ payment: { id: string; receipts: CreatedReceipt[] } }>("/api/payments", {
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
          // Une rubrique ajoutée dans Paramètres arrive sous la clé « AUTRE:<nom> ».
          annexLines: annexes.map((a) => {
            const custom = a.rubric.startsWith("AUTRE:") ? a.rubric.slice("AUTRE:".length) : null;
            return {
              enrollmentId: student.id,
              rubric: custom !== null ? "AUTRE" : a.rubric,
              label: custom,
              amount: parseAmount(a.amount),
            };
          }),
          uniform: uniformItems.length > 0 ? { enrollmentId: student.id, items: uniformItems } : null,
        },
      });
      printPending.current = true;
      setPrintState("loading");
      setDone({
        paymentId: data.payment.id,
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
          <p className="lead">Cherchez l&apos;élève, cochez un ou plusieurs mois, encaissez : le reçu s&apos;imprime aussitôt.</p>
        </div>
      </header>

      {done && (
        <div className="notice notice-ok section" role="status" style={{ marginBottom: "1.5rem" }}>
          <p className="strong" style={{ margin: 0 }}>
            {formatAmountPlain(done.total)} F encaissés pour {done.name}.{" "}
            {printState === "loading"
              ? "Préparation de l'impression…"
              : done.receipts.length > 1
                ? `${done.receipts.length} reçus envoyés à l'impression.`
                : "Reçu envoyé à l'impression."}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={printNow}
              disabled={printState !== "ready"}
            >
              {done.receipts.length > 1 ? "Imprimer à nouveau les reçus" : "Imprimer à nouveau le reçu"}
            </button>
            {done.receipts.map((r) => (
              <Link key={r.id} href={`/recus/${r.id}`} className="btn">
                Voir le reçu {TYPE_LABEL[r.receiptType]} n° {r.receiptNumber}
              </Link>
            ))}
            <button type="button" className="btn btn-quiet" onClick={() => selectStudent(null)}>
              Encaisser pour un autre élève
            </button>
          </div>
          <iframe
            key={done.paymentId}
            ref={printFrame}
            src={`/impression/paiement/${done.paymentId}`}
            title="Reçus à imprimer"
            aria-hidden
            tabIndex={-1}
            style={{ position: "fixed", right: 0, bottom: 0, width: 0, height: 0, border: 0 }}
            onLoad={() => {
              setPrintState("ready");
              if (printPending.current) {
                printPending.current = false;
                printNow();
              }
            }}
          />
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
              <ScheduleGroup
                title="Mensualités"
                hint="Cochez autant de mois que les parents en paient : ils seront tous sur un seul reçu."
                items={groups.scolarite}
                picked={picked}
                onToggle={toggle}
                onPickMany={pickMany}
              />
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

              <UniformPicker
                prices={uniformPrices}
                quantities={uniformQty}
                history={student.uniformHistory}
                onChange={(code, qty) =>
                  setUniformQty((q) => ({ ...q, [code]: Math.max(0, Math.min(UNIFORM_MAX_QUANTITY, qty)) }))
                }
              />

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
                    Cantine, camp, arriérés… : ils figurent sur un reçu à part et dans le bilan.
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
                          {l.key.startsWith("annex-") || l.key.startsWith("uniform-") ? (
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
              {receiptCount > 0 && (
                <p className="small muted" style={{ margin: 0 }}>
                  {receiptCount === 1 ? "Un seul reçu sera imprimé." : `${receiptCount} reçus seront imprimés (un par type de paiement).`}
                </p>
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
  hint,
  items,
  picked,
  onToggle,
  onPickMany,
}: {
  title: string;
  hint?: string;
  items: CaisseSchedule[];
  picked: Record<string, string>;
  onToggle: (s: CaisseSchedule) => void;
  onPickMany?: (items: CaisseSchedule[]) => void;
}) {
  const open = items.filter((s) => s.status !== "EXONERE" && s.status !== "NON_APPLICABLE" && remaining(s) > 0);
  const pickedCount = items.filter((s) => picked[s.id] !== undefined).length;
  return (
    <section>
      <div className="section-head" style={{ marginBottom: hint ? "0.2rem" : "0.6rem" }}>
        <h2 className="h2">
          {title}
          {pickedCount > 1 && (
            <span className="st st-accent" style={{ marginLeft: "0.6rem", verticalAlign: "middle" }}>
              {pickedCount} mois cochés
            </span>
          )}
        </h2>
        {onPickMany && open.length > 1 && (
          <button type="button" className="btn btn-sm" onClick={() => onPickMany(open)}>
            {open.every((s) => picked[s.id] !== undefined) ? "Tout décocher" : "Cocher tous les mois restants"}
          </button>
        )}
      </div>
      {hint && (
        <p className="small muted" style={{ margin: "0 0 0.6rem" }}>
          {hint}
        </p>
      )}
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
              <span className="m-name">
                {s.label}
                {picked[s.id] !== undefined && <Check size={16} aria-hidden className="m-check" />}
              </span>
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

function UniformPicker({
  prices,
  quantities,
  history,
  onChange,
}: {
  prices: UniformPrices;
  quantities: Partial<Record<UniformCode, number>>;
  history: CaisseStudent["uniformHistory"];
  onChange: (code: UniformCode, quantity: number) => void;
}) {
  const packTaken = (quantities.PACK ?? 0) > 0;
  const details = UNIFORM_ITEMS.filter((i) => i.code !== "PACK");
  const detailCount = details.reduce((n, i) => n + (quantities[i.code] ?? 0), 0);
  return (
    <section aria-labelledby="uniforme-titre">
      <div className="section-head" style={{ marginBottom: "0.2rem" }}>
        <h2 className="h2" id="uniforme-titre">
          Uniforme
          {detailCount > 0 && (
            <span className="st st-accent" style={{ marginLeft: "0.6rem", verticalAlign: "middle" }}>
              {detailCount} article{detailCount > 1 ? "s" : ""} au détail
            </span>
          )}
        </h2>
      </div>
      <p className="small muted" style={{ margin: "0 0 0.6rem" }}>
        Le pack complet, ou les articles au détail : chacun sera écrit sur le reçu, au prix du tarif.
      </p>
      {history.length > 0 && (
        <p className="notice small" style={{ margin: "0 0 0.6rem" }}>
          Déjà acheté cette année :{" "}
          {history
            .map((h) => `${h.label} le ${h.date.split("-").reverse().join("/")}${h.receiptNumber ? ` (reçu n° ${h.receiptNumber})` : ""}`)
            .join(" ; ")}
          .
        </p>
      )}
      <div className="months">
        <button
          type="button"
          className="month uni-pack"
          aria-pressed={packTaken}
          onClick={() => onChange("PACK", packTaken ? 0 : 1)}
        >
          <span className="m-name">
            Pack complet
            {packTaken && <Check size={16} aria-hidden className="m-check" />}
          </span>
          <span className="m-state num">{formatAmountPlain(prices.PACK)}</span>
        </button>
        {details.map((item) => {
          const qty = quantities[item.code] ?? 0;
          return (
            <div key={item.code} className="month uni-item" data-picked={qty > 0}>
              <span className="m-name">{item.label}</span>
              <span className="m-state num">{formatAmountPlain(prices[item.code])} l&apos;unité</span>
              <div className="uni-stepper">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${item.label} : un de moins`}
                  disabled={qty === 0}
                  onClick={() => onChange(item.code, qty - 1)}
                >
                  <Minus size={16} aria-hidden />
                </button>
                <span className="num strong" aria-live="polite" aria-label={`${item.label} : ${qty}`}>
                  {qty}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${item.label} : un de plus`}
                  disabled={qty >= UNIFORM_MAX_QUANTITY}
                  onClick={() => onChange(item.code, qty + 1)}
                >
                  <Plus size={16} aria-hidden />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
