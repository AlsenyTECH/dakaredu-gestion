"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CreditCard, Save, CheckCircle2 } from "lucide-react";
import {
  PAYMENT_METHOD_LABELS,
  TEN_MONTH_PERIODS,
  TRANSPORT_ZONE_INFO,
} from "@/lib/domain/constants";
import { formatCFA, formatDateFR } from "@/lib/domain/formatters";

interface EleveDetailProps {
  enrollment: {
    id: string;
    schoolYearLabel: string;
    julyColumnLabel: string;
    orderNumber: number | null;
    classRoomId: string;
    className: string;
    isSocialCase: boolean;
    socialCaseLabel: string | null;
    customRegistrationFee: number | null;
    customMonthlyTuition: number | null;
    isFreeTuition: boolean;
    transportZone: keyof typeof TRANSPORT_ZONE_INFO;
    transportMonthlyFee: number;
    observations: string | null;
    legacyReceiptRaw: string | null;
    student: {
      matricule: string;
      firstName: string;
      lastName: string;
      birthDate: string;
      birthPlace: string;
      parentName: string;
      parentPhone: string;
    };
    feeSchedules: Array<{
      id: string;
      category: string;
      periodCode: string;
      periodLabel: string;
      expectedAmount: number;
      paidAmount: number;
      status: string;
      lastPaymentDate: string | null;
    }>;
    receipts: Array<{
      id: string;
      receiptNumber: string;
      receiptType: "SCOLARITE" | "TRANSPORT";
      amount: number;
      issuedAt: string;
      status: string;
      paymentMethod: keyof typeof PAYMENT_METHOD_LABELS;
    }>;
  };
  classRooms: Array<{
    id: string;
    name: string;
    registrationFee: number;
    monthlyTuition: number;
  }>;
}

export function EleveDetailClient({ enrollment, classRooms }: EleveDetailProps) {
  const router = useRouter();

  const [firstName, setFirstName] = useState(enrollment.student.firstName);
  const [lastName, setLastName] = useState(enrollment.student.lastName);
  const [birthDate, setBirthDate] = useState(enrollment.student.birthDate);
  const [birthPlace, setBirthPlace] = useState(enrollment.student.birthPlace);
  const [parentName, setParentName] = useState(enrollment.student.parentName);
  const [parentPhone, setParentPhone] = useState(enrollment.student.parentPhone);
  const [classRoomId, setClassRoomId] = useState(enrollment.classRoomId);

  const [isSocialCase, setIsSocialCase] = useState(enrollment.isSocialCase);
  const [socialCaseLabel, setSocialCaseLabel] = useState(
    enrollment.socialCaseLabel ?? ""
  );
  const [customReg, setCustomReg] = useState(
    enrollment.customRegistrationFee !== null
      ? String(enrollment.customRegistrationFee)
      : ""
  );
  const [customTuition, setCustomTuition] = useState(
    enrollment.customMonthlyTuition !== null
      ? String(enrollment.customMonthlyTuition)
      : ""
  );
  const [isFreeTuition, setIsFreeTuition] = useState(enrollment.isFreeTuition);

  const [transportZone, setTransportZone] = useState(enrollment.transportZone);
  const [transportMonthlyFee, setTransportMonthlyFee] = useState(
    String(enrollment.transportMonthlyFee || 0)
  );
  const [activeTransportCodes, setActiveTransportCodes] = useState<string[]>(() =>
    enrollment.feeSchedules
      .filter((s) => s.category === "TRANSPORT" && s.status !== "NON_APPLICABLE")
      .map((s) => s.periodCode)
  );

  const [exemptScolariteCodes, setExemptScolariteCodes] = useState<string[]>(() =>
    enrollment.feeSchedules
      .filter(
        (s) =>
          (s.category === "SCOLARITE" || s.category === "FRAIS_GENERAUX") &&
          s.status === "EXONERE"
      )
      .map((s) => s.periodCode)
  );

  const [includeVacation, setIncludeVacation] = useState(() =>
    enrollment.feeSchedules.some(
      (s) => s.category === "COURS_VACANCES" && s.status !== "NON_APPLICABLE"
    )
  );

  const [observations, setObservations] = useState(enrollment.observations ?? "");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleZoneChange(nextZone: keyof typeof TRANSPORT_ZONE_INFO) {
    setTransportZone(nextZone);
    if (nextZone === "AUCUN") {
      setTransportMonthlyFee("0");
      setActiveTransportCodes([]);
    } else {
      setTransportMonthlyFee(String(TRANSPORT_ZONE_INFO[nextZone].defaultFee));
      if (activeTransportCodes.length === 0) {
        setActiveTransportCodes(
          TEN_MONTH_PERIODS.filter((p) => p.periodCode !== "2026-07").map(
            (p) => p.periodCode
          )
        );
      }
    }
  }

  function toggleTransportPeriod(code: string) {
    setActiveTransportCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  function toggleExemptPeriod(code: string) {
    setExemptScolariteCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    setError(null);

    try {
      const res = await fetch(`/api/students/${enrollment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          birthDate: birthDate || null,
          birthPlace: birthPlace || null,
          parentName: parentName || null,
          parentPhone: parentPhone || null,
          classRoomId,
          isSocialCase,
          socialCaseLabel: socialCaseLabel || null,
          customRegistrationFee:
            isSocialCase && customReg.trim()
              ? parseInt(customReg.replace(/\D/g, ""), 10)
              : null,
          customMonthlyTuition:
            isSocialCase && customTuition.trim()
              ? parseInt(customTuition.replace(/\D/g, ""), 10)
              : null,
          isFreeTuition: isSocialCase && isFreeTuition,
          includeVacationCourse: includeVacation,
          transportZone,
          transportMonthlyFee: parseInt(transportMonthlyFee.replace(/\D/g, "") || "0", 10),
          activeTransportPeriodCodes: activeTransportCodes,
          exemptScolaritePeriodCodes: exemptScolariteCodes,
          observations: observations || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de la sauvegarde.");
      } else {
        setSavedMsg(true);
        router.refresh();
      }
    } catch {
      setError("Erreur réseau.");
    } finally {
      setSaving(false);
    }
  }

  const scolariteSchedules = enrollment.feeSchedules.filter(
    (s) => s.category !== "TRANSPORT" && s.status !== "NON_APPLICABLE"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <Link
            href="/eleves"
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour à la liste des élèves</span>
          </Link>
          <h1 className="text-[24px] font-semibold text-slate-900">
            {enrollment.student.firstName} {enrollment.student.lastName}
          </h1>
          <p className="text-xs text-slate-500">
            Matricule : <span className="tabular-nums font-medium">{enrollment.student.matricule}</span> ·{" "}
            {enrollment.className} · Année {enrollment.schoolYearLabel}
          </p>
        </div>

        <Link
          href={`/caisse?eleve=${enrollment.id}`}
          className="inline-flex items-center gap-2 rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678]"
        >
          <CreditCard className="h-4 w-4" />
          <span>Encaisser un paiement</span>
        </Link>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Dossier mis à jour et échéanciers recalculés.</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Formulaire Paramétrage Dossier, Social & Transport */}
        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Identité & Scolarité
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Prénom(s)
                </label>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nom
                </label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#134596]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Date de naissance
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Lieu de naissance
                </label>
                <input
                  value={birthPlace}
                  onChange={(e) => setBirthPlace(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Classe
                </label>
                <select
                  value={classRoomId}
                  onChange={(e) => setClassRoomId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#134596]"
                >
                  {classRooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Téléphone / WhatsApp Parent
                </label>
                <input
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="77 000 00 00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Abonnement Transport scolaire
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Zone géographique
                </label>
                <select
                  value={transportZone}
                  onChange={(e) =>
                    handleZoneChange(e.target.value as keyof typeof TRANSPORT_ZONE_INFO)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#134596]"
                >
                  {(Object.keys(TRANSPORT_ZONE_INFO) as Array<keyof typeof TRANSPORT_ZONE_INFO>).map(
                    (z) => (
                      <option key={z} value={z}>
                        {TRANSPORT_ZONE_INFO[z].label}
                      </option>
                    )
                  )}
                </select>
              </div>
              {transportZone !== "AUCUN" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tarif mensuel Transport (F CFA)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={transportMonthlyFee}
                    onChange={(e) => setTransportMonthlyFee(e.target.value)}
                    className="tabular-nums w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                  />
                </div>
              )}
            </div>

            {transportZone !== "AUCUN" && (
              <div className="mt-3">
                <p className="mb-2 text-xs font-medium text-slate-600">
                  Mois de transport activés :
                </p>
                <div className="flex flex-wrap gap-2">
                  {TEN_MONTH_PERIODS.map((p) => {
                    const checked = activeTransportCodes.includes(p.periodCode);
                    return (
                      <button
                        key={p.periodCode}
                        type="button"
                        onClick={() => toggleTransportPeriod(p.periodCode)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                          checked
                            ? "border-[#134596] bg-[#134596]/10 text-[#134596]"
                            : "border-slate-200 bg-white text-slate-500"
                        }`}
                      >
                        {p.periodCode === "2026-07"
                          ? enrollment.julyColumnLabel
                          : p.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Cas social, Remises & Exonérations
            </h2>

            <div className="mt-3 space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={includeVacation}
                  onChange={(e) => setIncludeVacation(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#134596]"
                />
                <span>Cours de vacances activés</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={isSocialCase}
                  onChange={(e) => setIsSocialCase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#134596]"
                />
                <span>Bénéficie d&apos;un tarif social / remise</span>
              </label>

              {isSocialCase && (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Libellé (Excel)
                    </label>
                    <input
                      value={socialCaseLabel}
                      onChange={(e) => setSocialCaseLabel(e.target.value)}
                      placeholder="Ex: 45000 ou GRATUIT"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Frais généraux négociés
                    </label>
                    <input
                      value={customReg}
                      onChange={(e) => setCustomReg(e.target.value)}
                      placeholder="Tarif standard si vide"
                      className="tabular-nums w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Mensualité négociée
                    </label>
                    <input
                      value={customTuition}
                      onChange={(e) => setCustomTuition(e.target.value)}
                      placeholder="Tarif standard si vide"
                      className="tabular-nums w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-3">
                    <input
                      type="checkbox"
                      checked={isFreeTuition}
                      onChange={(e) => setIsFreeTuition(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#134596]"
                    />
                    <span>Gratuité totale (0 F CFA sur l&apos;année)</span>
                  </label>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-600">
                  Mois de scolarité exonérés ponctuellement (remplace « EXONÉRÉ ») :
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TEN_MONTH_PERIODS.map((p) => {
                    const checked = exemptScolariteCodes.includes(p.periodCode);
                    return (
                      <button
                        key={p.periodCode}
                        type="button"
                        onClick={() => toggleExemptPeriod(p.periodCode)}
                        className={`rounded border px-2 py-1 text-xs ${
                          checked
                            ? "border-slate-700 bg-slate-800 text-white"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {p.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Observations / Reliquats
            </label>
            <textarea
              rows={2}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Enregistrement..." : "Enregistrer les modifications"}</span>
            </button>
          </div>
        </form>

        {/* Colonne droite : Situation & Historique Reçus */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Situation Scolarité (10 mois)
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {scolariteSchedules.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2">
                  <span className="text-slate-700">{s.periodLabel}</span>
                  <div className="tabular-nums flex items-center gap-3">
                    <span className="text-slate-500">
                      {s.status === "EXONERE"
                        ? "Exonéré"
                        : `${formatCFA(s.paidAmount)} / ${formatCFA(s.expectedAmount)}`}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        s.status === "SOLDE"
                          ? "bg-emerald-50 text-emerald-700"
                          : s.status === "PARTIEL"
                            ? "bg-amber-50 text-amber-700"
                            : s.status === "EXONERE"
                              ? "bg-slate-100 text-slate-600"
                              : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {s.status === "SOLDE"
                        ? "Soldé"
                        : s.status === "PARTIEL"
                          ? "Partiel"
                          : s.status === "EXONERE"
                            ? "Exo."
                            : "Dû"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Reçus officiels émis ({enrollment.receipts.length})
            </h2>
            {enrollment.legacyReceiptRaw && (
              <p className="mb-3 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Réf. reçus historiques (Excel) :{" "}
                <strong className="text-slate-800">{enrollment.legacyReceiptRaw}</strong>
              </p>
            )}
            <div className="divide-y divide-slate-100 text-xs">
              {enrollment.receipts.length === 0 ? (
                <p className="py-4 text-center text-slate-500">
                  Aucun reçu émis dans l&apos;application.
                </p>
              ) : (
                enrollment.receipts.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="tabular-nums font-semibold text-slate-900">
                        N° {r.receiptNumber}{" "}
                        <span className="font-normal text-slate-500">
                          ({r.receiptType === "TRANSPORT" ? "Transport" : "Scolarité"})
                        </span>
                      </p>
                      <p className="text-slate-500">
                        {formatDateFR(r.issuedAt)} ·{" "}
                        {PAYMENT_METHOD_LABELS[r.paymentMethod]}
                        {r.status === "ANNULE" ? " · ANNULÉ" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="tabular-nums font-semibold text-slate-900">
                        {formatCFA(r.amount)}
                      </span>
                      <Link
                        href={`/recus/${r.id}`}
                        className="text-[#134596] hover:underline"
                      >
                        Voir
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
