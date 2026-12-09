"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  CheckCircle2,
  Printer,
  FileDown,
  MessageCircle,
  AlertCircle,
} from "lucide-react";
import { formatCFA, formatDateFR } from "@/lib/domain/formatters";
import {
  PAYMENT_METHOD_LABELS,
  TRANSPORT_ZONE_INFO,
} from "@/lib/domain/constants";

interface ScheduleItem {
  id: string;
  category: "FRAIS_GENERAUX" | "COURS_VACANCES" | "SCOLARITE" | "TRANSPORT";
  periodCode: string;
  periodLabel: string;
  expectedAmount: number;
  paidAmount: number;
  status: string;
  lastPaymentDate: string | null;
}

interface EnrollmentOption {
  id: string;
  orderNumber: number | null;
  isSocialCase: boolean;
  socialCaseLabel: string | null;
  transportZone: keyof typeof TRANSPORT_ZONE_INFO;
  transportMonthlyFee: number;
  student: {
    id: string;
    matricule: string;
    firstName: string;
    lastName: string;
    birthDate: string | null;
    birthPlace: string | null;
    parentPhone: string | null;
  };
  classRoom: {
    id: string;
    name: string;
    section: string;
  };
  feeSchedules: ScheduleItem[];
}

interface CreatedReceiptSummary {
  id: string;
  receiptNumber: string;
  receiptType: "SCOLARITE" | "TRANSPORT";
  amount: number;
}

interface CaisseClientProps {
  initialEnrollments: EnrollmentOption[];
  initialSelectedId: string | null;
  canRecordPayment: boolean;
}

export function CaisseClient({
  initialEnrollments,
  initialSelectedId,
  canRecordPayment,
}: CaisseClientProps) {
  const [enrollments, setEnrollments] = useState(initialEnrollments);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(
    initialSelectedId || initialEnrollments[0]?.id || ""
  );
  const [activeTab, setActiveTab] = useState<"SCOLARITE" | "TRANSPORT">("SCOLARITE");

  // Map feeScheduleId -> montant saisi pour l'encaissement en cours
  const [draftAmounts, setDraftAmounts] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<
    "ESPECES" | "WAVE" | "ORANGE_MONEY" | "VIREMENT_BOA" | "CHEQUE"
  >("ESPECES");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [externalRef, setExternalRef] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdReceipts, setCreatedReceipts] = useState<CreatedReceiptSummary[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return enrollments.slice(0, 60);
    return enrollments
      .filter((e) => {
        const full = `${e.student.firstName} ${e.student.lastName} ${e.student.matricule} ${e.classRoom.name}`.toLowerCase();
        return full.includes(q);
      })
      .slice(0, 60);
  }, [enrollments, search]);

  const selected = useMemo(
    () => enrollments.find((e) => e.id === selectedId) ?? null,
    [enrollments, selectedId]
  );

  function selectStudent(id: string) {
    setSelectedId(id);
    setDraftAmounts({});
    setError(null);
    setCreatedReceipts([]);
    setIdempotencyKey(crypto.randomUUID());
  }

  function toggleSchedule(sched: ScheduleItem) {
    const remaining = Math.max(0, sched.expectedAmount - sched.paidAmount);
    if (remaining <= 0) return;

    setDraftAmounts((prev) => {
      const next = { ...prev };
      if (next[sched.id] && next[sched.id] > 0) {
        delete next[sched.id];
      } else {
        next[sched.id] = remaining;
      }
      return next;
    });
  }

  function setScheduleAmount(sched: ScheduleItem, val: string) {
    const num = parseInt(val.replace(/\D/g, ""), 10);
    const remaining = Math.max(0, sched.expectedAmount - sched.paidAmount);
    setDraftAmounts((prev) => {
      const next = { ...prev };
      if (!Number.isFinite(num) || num <= 0) {
        delete next[sched.id];
      } else {
        next[sched.id] = Math.min(num, remaining);
      }
      return next;
    });
  }

  const summary = useMemo(() => {
    if (!selected) {
      return { scolariteTotal: 0, transportTotal: 0, grandTotal: 0, count: 0 };
    }
    let scolariteTotal = 0;
    let transportTotal = 0;
    let count = 0;
    for (const s of selected.feeSchedules) {
      const amt = draftAmounts[s.id] ?? 0;
      if (amt > 0) {
        count++;
        if (s.category === "TRANSPORT") transportTotal += amt;
        else scolariteTotal += amt;
      }
    }
    return {
      scolariteTotal,
      transportTotal,
      grandTotal: scolariteTotal + transportTotal,
      count,
    };
  }, [selected, draftAmounts]);

  async function refreshSelectedStudent(enrollmentId: string) {
    const res = await fetch(`/api/students/${enrollmentId}`);
    if (!res.ok) return;
    const data = await res.json();
    const enr = data.enrollment;
    if (!enr) return;

    setEnrollments((prev) =>
      prev.map((item) =>
        item.id === enrollmentId
          ? {
              ...item,
              feeSchedules: enr.feeSchedules.map((s: ScheduleItem) => ({
                id: s.id,
                category: s.category,
                periodCode: s.periodCode,
                periodLabel: s.periodLabel,
                expectedAmount: s.expectedAmount,
                paidAmount: s.paidAmount,
                status: s.status,
                lastPaymentDate: s.lastPaymentDate,
              })),
            }
          : item
      )
    );
  }

  async function handleSubmitPayment() {
    if (!selected || summary.grandTotal <= 0) return;
    setError(null);
    setSubmitting(true);

    try {
      const allocations = Object.entries(draftAmounts)
        .filter(([, amount]) => amount > 0)
        .map(([feeScheduleId, amount]) => ({ feeScheduleId, amount }));

      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          paymentDate,
          externalRef: externalRef.trim() || null,
          notes: notes.trim() || null,
          idempotencyKey,
          allocations,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'enregistrement du paiement.");
        setSubmitting(false);
        return;
      }

      setCreatedReceipts(data.payment.receipts ?? []);
      setDraftAmounts({});
      setExternalRef("");
      setNotes("");
      setIdempotencyKey(crypto.randomUUID());
      await refreshSelectedStudent(selected.id);
    } catch {
      setError("Erreur réseau lors de la validation.");
    } finally {
      setSubmitting(false);
    }
  }

  const scolariteList = useMemo(() => {
    if (!selected) return [];
    return selected.feeSchedules.filter(
      (s) =>
        s.category !== "TRANSPORT" && s.status !== "NON_APPLICABLE"
    );
  }, [selected]);

  const transportList = useMemo(() => {
    if (!selected) return [];
    return selected.feeSchedules.filter(
      (s) => s.category === "TRANSPORT" && s.status !== "NON_APPLICABLE"
    );
  }, [selected]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-[24px] font-semibold text-slate-900">
          Encaisser un paiement
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Choisissez l&apos;élève, cochez les mois à régler ou saisissez un acompte. Scolarité et transport donnent chacun leur propre reçu.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Colonne gauche : Recherche & Liste élèves */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher nom, prénom, matricule..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#134596] focus:ring-2 focus:ring-[#134596]/15"
              />
            </div>
          </div>

          <div className="max-h-[600px] divide-y divide-slate-100 overflow-y-auto">
            {filteredList.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Aucun élève trouvé.
              </p>
            ) : (
              filteredList.map((e) => {
                const isSelected = e.id === selectedId;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => selectStudent(e.id)}
                    className={`flex w-full items-center justify-between px-4 py-3 text-left transition ${
                      isSelected
                        ? "bg-[#134596]/5"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          isSelected ? "text-[#134596]" : "text-slate-900"
                        }`}
                      >
                        {e.student.firstName} {e.student.lastName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {e.classRoom.name} ·{" "}
                        <span className="tabular-nums">{e.student.matricule}</span>
                      </p>
                    </div>
                    {e.transportZone !== "AUCUN" && (
                      <span className="ml-2 shrink-0 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                        Bus
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Colonne centrale & droite : Échéancier + Paiement */}
        <div className="space-y-6 lg:col-span-8">
          {!selected ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Sélectionnez un élève dans la liste à gauche pour commencer un encaissement.
            </div>
          ) : (
            <>
              {/* Confirmation immédiate des reçus générés */}
              {createdReceipts.length > 0 && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    <div className="flex-1 space-y-3">
                      <div>
                        <h3 className="text-sm font-semibold text-emerald-950">
                          Encaissement validé — {createdReceipts.length} reçu(s) officiel(s) émis
                        </h3>
                        <p className="text-xs text-emerald-800">
                          Les reçus Scolarité et Transport ont été numérotés et enregistrés séparément.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {createdReceipts.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between rounded-lg border border-emerald-200 bg-white px-3.5 py-2.5"
                          >
                            <div>
                              <p className="tabular-nums text-xs font-semibold text-slate-900">
                                N° {r.receiptNumber} (
                                {r.receiptType === "TRANSPORT" ? "Transport" : "Scolarité"})
                              </p>
                              <p className="tabular-nums text-xs text-slate-600">
                                {formatCFA(r.amount)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/recus/${r.id}`}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Printer className="h-3.5 w-3.5" />
                                <span>Imprimer</span>
                              </Link>
                              <a
                                href={`/api/receipts/${r.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-[#134596] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0f3678]"
                              >
                                <FileDown className="h-3.5 w-3.5" />
                                <span>PDF</span>
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>

                      {selected.student.parentPhone && (
                        <a
                          href={`https://wa.me/221${selected.student.parentPhone.replace(/\D/g, "").replace(/^221/, "")}?text=${encodeURIComponent(
                            `Bonjour, le Complexe Académique DakarEDU confirme la réception du règlement pour ${selected.student.firstName} ${selected.student.lastName} (${selected.classRoom.name}). Reçu(s) : ${createdReceipts
                              .map((r) => `${r.receiptNumber} (${formatCFA(r.amount)})`)
                              .join(", ")}. Merci.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-900 underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Notifier le parent sur WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Fiche récapitulative de l'élève */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">
                      {selected.student.firstName} {selected.student.lastName}
                    </h2>
                    {selected.isSocialCase && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
                        Cas social {selected.socialCaseLabel ? `(${selected.socialCaseLabel})` : ""}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Classe : <strong className="text-slate-800">{selected.classRoom.name}</strong> · Matricule :{" "}
                    <span className="tabular-nums">{selected.student.matricule}</span> · Transport :{" "}
                    <strong className="text-slate-800">
                      {TRANSPORT_ZONE_INFO[selected.transportZone].shortLabel}
                    </strong>
                  </p>
                </div>

                <Link
                  href={`/eleves/${selected.id}`}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Modifier dossier / Transport / Remise
                </Link>
              </div>

              {/* Onglets Scolarité vs Transport */}
              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="flex border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => setActiveTab("SCOLARITE")}
                    className={`border-b-2 px-5 py-3 text-sm font-medium transition ${
                      activeTab === "SCOLARITE"
                        ? "border-[#134596] text-[#134596]"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    Scolarité & Frais (10 mois)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("TRANSPORT")}
                    className={`border-b-2 px-5 py-3 text-sm font-medium transition ${
                      activeTab === "TRANSPORT"
                        ? "border-[#134596] text-[#134596]"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    Transport scolaire ({transportList.length} mois actifs)
                  </button>
                </div>

                <div className="overflow-x-auto">
                  {activeTab === "TRANSPORT" && transportList.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      Cet élève n&apos;est pas encore inscrit au transport scolaire.{" "}
                      <Link
                        href={`/eleves/${selected.id}`}
                        className="font-medium text-[#134596] hover:underline"
                      >
                        Activer le transport sur sa fiche
                      </Link>
                      .
                    </div>
                  ) : (
                    <table className="w-full text-left text-sm [&_td]:whitespace-nowrap [&_td:nth-child(2)]:whitespace-normal">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                          <th className="w-10 px-4 py-2.5" />
                          <th className="px-4 py-2.5">Prestation / Mois</th>
                          <th className="px-4 py-2.5 text-right">Attendu</th>
                          <th className="px-4 py-2.5 text-right">Déjà payé</th>
                          <th className="px-4 py-2.5 text-right">Reste</th>
                          <th className="px-4 py-2.5 text-right">Montant à encaisser</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(activeTab === "SCOLARITE"
                          ? scolariteList
                          : transportList
                        ).map((s) => {
                          const remaining = Math.max(0, s.expectedAmount - s.paidAmount);
                          const isPaid = s.status === "SOLDE" || s.status === "EXONERE";
                          const currentVal = draftAmounts[s.id] ?? 0;

                          return (
                            <tr
                              key={s.id}
                              className={currentVal > 0 ? "bg-[#134596]/5" : "hover:bg-slate-50/60"}
                            >
                              <td className="px-4 py-2.5">
                                <input
                                  type="checkbox"
                                  disabled={isPaid || !canRecordPayment}
                                  checked={currentVal > 0}
                                  onChange={() => toggleSchedule(s)}
                                  className="h-4 w-4 rounded border-slate-300 text-[#134596] focus:ring-[#134596]"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="font-medium text-slate-900">
                                  {s.periodLabel}
                                </span>
                                {s.lastPaymentDate && (
                                  <span className="ml-2 text-xs text-slate-400">
                                    ({formatDateFR(s.lastPaymentDate)})
                                  </span>
                                )}
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right text-slate-600">
                                {s.status === "EXONERE"
                                  ? "Exonéré"
                                  : formatCFA(s.expectedAmount)}
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right text-slate-700">
                                {formatCFA(s.paidAmount)}
                              </td>
                              <td className="tabular-nums px-4 py-2.5 text-right">
                                {s.status === "SOLDE" ? (
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                                    Soldé
                                  </span>
                                ) : s.status === "EXONERE" ? (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                                    Exonéré
                                  </span>
                                ) : (
                                  <span className="font-medium text-rose-700">
                                    {formatCFA(remaining)}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {!isPaid && canRecordPayment ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={currentVal > 0 ? String(currentVal) : ""}
                                    onChange={(e) => setScheduleAmount(s, e.target.value)}
                                    placeholder="0"
                                    className="tabular-nums w-28 rounded border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-medium text-slate-900 outline-none focus:border-[#134596]"
                                  />
                                ) : (
                                  <span className="text-xs text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Panneau de validation du paiement */}
              {canRecordPayment ? (
                <div className="rounded-lg border border-slate-200 bg-white p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Mode de paiement
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(e.target.value as typeof paymentMethod)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#134596]"
                      >
                        {(["ESPECES", "WAVE", "ORANGE_MONEY", "VIREMENT_BOA", "CHEQUE"] as const).map(
                          (m) => (
                            <option key={m} value={m}>
                              {PAYMENT_METHOD_LABELS[m]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Date d&apos;encaissement
                      </label>
                      <input
                        type="date"
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#134596]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Référence (Wave / OM / Chèque)
                      </label>
                      <input
                        type="text"
                        value={externalRef}
                        onChange={(e) => setExternalRef(e.target.value)}
                        placeholder="Optionnel"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#134596]"
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Note interne
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex: Règlement effectué par le tuteur"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#134596]"
                    />
                  </div>

                  {error && (
                    <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
                    <div className="space-y-0.5 text-xs text-slate-600">
                      {summary.scolariteTotal > 0 && (
                        <p>
                          Reçu Scolarité séparé :{" "}
                          <strong className="tabular-nums text-slate-900">
                            {formatCFA(summary.scolariteTotal)}
                          </strong>
                        </p>
                      )}
                      {summary.transportTotal > 0 && (
                        <p>
                          Reçu Transport séparé :{" "}
                          <strong className="tabular-nums text-slate-900">
                            {formatCFA(summary.transportTotal)}
                          </strong>
                        </p>
                      )}
                      <p className="text-sm font-semibold text-slate-900">
                        Total à encaisser :{" "}
                        <span className="tabular-nums text-[#134596]">
                          {formatCFA(summary.grandTotal)}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={submitting || summary.grandTotal <= 0}
                      onClick={handleSubmitPayment}
                      className="rounded-lg bg-[#134596] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#0f3678] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting
                        ? "Validation en cours..."
                        : "Valider et générer le(s) reçu(s)"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  Votre rôle (Secrétariat) permet la consultation. Connectez-vous avec un compte Comptabilité ou Direction pour encaisser un paiement.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
