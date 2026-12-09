"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  UserPlus,
  Table2,
  List,
  Download,
  X,
} from "lucide-react";
import {
  SECTION_LABELS,
  TEN_MONTH_PERIODS,
  TRANSPORT_ZONE_INFO,
} from "@/lib/domain/constants";
import { formatAmountPlain, formatCFA } from "@/lib/domain/formatters";
import { MonthStrip } from "./month-strip";

interface ClassRoomItem {
  id: string;
  name: string;
  section: keyof typeof SECTION_LABELS;
  registrationFee: number;
  monthlyTuition: number;
}

interface EnrollmentRow {
  id: string;
  orderNumber: number | null;
  matricule: string;
  firstName: string;
  lastName: string;
  className: string;
  classRoomId: string;
  section: keyof typeof SECTION_LABELS;
  isSocialCase: boolean;
  socialCaseLabel: string | null;
  transportZone: keyof typeof TRANSPORT_ZONE_INFO;
  scolariteTotalPaid: number;
  scolariteTotalExpected: number;
  scolariteBalance: number;
  transportTotalPaid: number;
  transportTotalExpected: number;
  transportBalance: number;
  schedulesByCode: Record<
    string,
    { paidAmount: number; expectedAmount: number; status: string }
  >;
}

interface ElevesClientProps {
  schoolYearLabel: string;
  julyLabel: string;
  classRooms: ClassRoomItem[];
  initialEnrollments: EnrollmentRow[];
}

export function ElevesClient({
  schoolYearLabel,
  julyLabel,
  classRooms,
  initialEnrollments,
}: ElevesClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useState<"LIST" | "MATRIX">("LIST");

  // Modal création élève
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthPlace, setBirthPlace] = useState("Dakar");
  const [classRoomId, setClassRoomId] = useState(classRooms[0]?.id ?? "");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [transportZone, setTransportZone] = useState<
    keyof typeof TRANSPORT_ZONE_INFO
  >("AUCUN");
  const [isSocialCase, setIsSocialCase] = useState(false);
  const [customMonthlyTuition, setCustomMonthlyTuition] = useState("");
  const [socialCaseLabel, setSocialCaseLabel] = useState("");
  const [includeVacationCourse, setIncludeVacationCourse] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialEnrollments.filter((e) => {
      if (sectionFilter && e.section !== sectionFilter) return false;
      if (classFilter && e.classRoomId !== classFilter) return false;
      if (statusFilter === "IMPAYES" && e.scolariteBalance <= 0 && e.transportBalance <= 0) {
        return false;
      }
      if (statusFilter === "TRANSPORT" && e.transportZone === "AUCUN") return false;
      if (statusFilter === "SOCIAL" && !e.isSocialCase) return false;

      if (q) {
        const hay = `${e.firstName} ${e.lastName} ${e.matricule} ${e.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialEnrollments, search, sectionFilter, classFilter, statusFilter]);

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      const customTuitionVal = customMonthlyTuition.trim()
        ? parseInt(customMonthlyTuition.replace(/\D/g, ""), 10)
        : null;

      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          birthDate: birthDate || null,
          birthPlace: birthPlace || null,
          classRoomId,
          parentName: parentName || null,
          parentPhone: parentPhone || null,
          transportZone,
          isSocialCase,
          socialCaseLabel: socialCaseLabel || (customTuitionVal ? String(customTuitionVal) : null),
          customMonthlyTuition: isSocialCase ? customTuitionVal : null,
          isFreeTuition: isSocialCase && customTuitionVal === 0,
          includeVacationCourse,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Erreur lors de l'inscription.");
        setSaving(false);
        return;
      }

      setModalOpen(false);
      setFirstName("");
      setLastName("");
      setBirthDate("");
      setParentName("");
      setParentPhone("");
      setCustomMonthlyTuition("");
      setSocialCaseLabel("");
      setIsSocialCase(false);
      router.push(`/caisse?eleve=${data.id}`);
      router.refresh();
    } catch {
      setFormError("Erreur réseau.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold text-slate-900">Élèves</h1>
          <p className="mt-1 text-[14px] text-slate-500">
            {filtered.length === initialEnrollments.length
              ? `${initialEnrollments.length} élèves inscrits en ${schoolYearLabel}`
              : `${filtered.length} sur ${initialEnrollments.length} élèves`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/excel/export"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" />
            <span>Télécharger la fiche Excel</span>
          </a>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678]"
          >
            <UserPlus className="h-4 w-4" />
            <span>Inscrire un élève</span>
          </button>
        </div>
      </div>

      {/* Barre de filtres & Bascule Vue */}
      <div className="flex flex-wrap items-center gap-3 border-y border-slate-200 py-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nom, prénom ou matricule"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#134596]"
          />
        </div>

        <select
          value={sectionFilter}
          onChange={(e) => {
            setSectionFilter(e.target.value);
            setClassFilter("");
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#134596]"
        >
          <option value="">Tous les cycles</option>
          {(Object.keys(SECTION_LABELS) as Array<keyof typeof SECTION_LABELS>).map(
            (s) => (
              <option key={s} value={s}>
                {SECTION_LABELS[s]}
              </option>
            )
          )}
        </select>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#134596]"
        >
          <option value="">Toutes les classes</option>
          {classRooms
            .filter((c) => !sectionFilter || c.section === sectionFilter)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#134596]"
        >
          <option value="">Tous les statuts</option>
          <option value="IMPAYES">Avec reste à payer</option>
          <option value="TRANSPORT">Inscrits au Transport</option>
          <option value="SOCIAL">Cas sociaux / Remises</option>
        </select>

        <div className="ml-auto inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("LIST")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === "LIST"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>Liste</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("MATRIX")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              viewMode === "MATRIX"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>Tableau 10 mois</span>
          </button>
        </div>
      </div>

      {/* Vue Liste */}
      {viewMode === "LIST" ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[13px] text-slate-500 [&>th]:font-normal">
                  <th className="px-4 py-3">N°</th>
                  <th className="px-4 py-3">Élève</th>
                  <th className="px-4 py-3">Classe</th>
                  <th className="px-4 py-3">Services</th>
                  <th className="min-w-36 px-4 py-3">Juil. à juin</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Scolarité payée</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Reste scolarité</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Transport payé</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                      Aucun élève ne correspond aux filtres.
                    </td>
                  </tr>
                ) : (
                  filtered.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="tabular-nums px-4 py-3 text-xs text-slate-400">
                        {e.orderNumber ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link
                          href={`/eleves/${e.id}`}
                          className="font-medium text-slate-900 hover:text-[#134596]"
                        >
                          {e.firstName} {e.lastName}
                        </Link>
                        <p className="tabular-nums text-xs text-slate-400">
                          {e.matricule}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {e.className}
                        <span className="block text-xs text-slate-400">
                          {SECTION_LABELS[e.section]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {e.transportZone !== "AUCUN" && (
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {TRANSPORT_ZONE_INFO[e.transportZone].shortLabel}
                            </span>
                          )}
                          {e.isSocialCase && (
                            <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
                              Social
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <MonthStrip
                          schedules={Object.entries(e.schedulesByCode)
                            .filter(([code]) => code !== "FRAIS_GEN")
                            .map(([periodCode, v]) => ({ periodCode, status: v.status }))}
                        />
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">
                        {formatAmountPlain(e.scolariteTotalPaid)}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right">
                        {e.scolariteBalance === 0 ? (
                          <span className="text-[13px] text-emerald-700">À jour</span>
                        ) : (
                          <span className="whitespace-nowrap font-medium text-rose-700">
                            {formatAmountPlain(e.scolariteBalance)}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-right text-slate-700">
                        {e.transportZone === "AUCUN" && e.transportTotalPaid === 0
                          ? "—"
                          : formatAmountPlain(e.transportTotalPaid)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          <Link
                            href={`/caisse?eleve=${e.id}`}
                            className="text-[#134596] hover:underline"
                          >
                            Encaisser
                          </Link>
                          <Link
                            href={`/eleves/${e.id}`}
                            className="text-slate-600 hover:underline"
                          >
                            Dossier
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Vue Tableau 10 mois type Excel */
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5">Élève</th>
                  <th className="px-3 py-2.5">Classe</th>
                  <th className="px-2.5 py-2.5 text-right">Frais Gén.</th>
                  {TEN_MONTH_PERIODS.map((p) => (
                    <th key={p.periodCode} className="px-2.5 py-2.5 text-right">
                      {p.periodCode === "2026-07" ? julyLabel.replace("2027", "27") : p.shortLabel}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((e) => {
                  const fg = e.schedulesByCode["FRAIS_GEN"];
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 bg-white px-3 py-2 font-medium text-slate-900">
                        <Link href={`/eleves/${e.id}`} className="hover:text-[#134596]">
                          {e.firstName} {e.lastName}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{e.className}</td>
                      <td className="tabular-nums px-2.5 py-2 text-right">
                        {renderMatrixCell(fg)}
                      </td>
                      {TEN_MONTH_PERIODS.map((p) => (
                        <td
                          key={p.periodCode}
                          className="tabular-nums px-2.5 py-2 text-right"
                        >
                          {renderMatrixCell(e.schedulesByCode[p.periodCode])}
                        </td>
                      ))}
                      <td className="tabular-nums px-3 py-2 text-right font-semibold text-slate-900">
                        {formatAmountPlain(e.scolariteTotalPaid)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Inscription Nouvel Élève */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                Nouvelle inscription ({schoolYearLabel})
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStudent} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Prénom(s) *
                  </label>
                  <input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nom *
                  </label>
                  <input
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#134596]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                    Classe *
                  </label>
                  <select
                    value={classRoomId}
                    onChange={(e) => setClassRoomId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#134596]"
                  >
                    {classRooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatAmountPlain(c.monthlyTuition)} F/mois)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nom du Parent / Tuteur
                  </label>
                  <input
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="Optionnel"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Téléphone WhatsApp Parent
                  </label>
                  <input
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    placeholder="77 000 00 00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Abonnement Transport scolaire
                </label>
                <select
                  value={transportZone}
                  onChange={(e) =>
                    setTransportZone(e.target.value as keyof typeof TRANSPORT_ZONE_INFO)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#134596]"
                >
                  {(Object.keys(TRANSPORT_ZONE_INFO) as Array<keyof typeof TRANSPORT_ZONE_INFO>).map(
                    (z) => (
                      <option key={z} value={z}>
                        {TRANSPORT_ZONE_INFO[z].label}
                        {TRANSPORT_ZONE_INFO[z].defaultFee > 0
                          ? ` (${formatCFA(TRANSPORT_ZONE_INFO[z].defaultFee)}/mois)`
                          : ""}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={includeVacationCourse}
                    onChange={(e) => setIncludeVacationCourse(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#134596]"
                  />
                  <span>Inclure les Cours de vacances</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={isSocialCase}
                    onChange={(e) => setIsSocialCase(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#134596]"
                  />
                  <span>Cas social / Tarif mensuel réduit</span>
                </label>

                {isSocialCase && (
                  <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customMonthlyTuition}
                      onChange={(e) => setCustomMonthlyTuition(e.target.value)}
                      placeholder="Mensualité négociée (ex: 40000)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#134596]"
                    />
                    <input
                      type="text"
                      value={socialCaseLabel}
                      onChange={(e) => setSocialCaseLabel(e.target.value)}
                      placeholder="Libellé (ex: Remise 10 000 F)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#134596]"
                    />
                  </div>
                )}
              </div>

              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678] disabled:opacity-60"
                >
                  {saving ? "Enregistrement..." : "Créer et encaisser"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function renderMatrixCell(
  cell: { paidAmount: number; expectedAmount: number; status: string } | undefined
) {
  if (!cell) return <span className="text-slate-300">—</span>;
  if (cell.status === "EXONERE" && cell.paidAmount === 0) {
    return <span className="text-[10px] font-medium text-slate-500">EXO</span>;
  }
  if (cell.status === "SOLDE") {
    return (
      <span className="font-medium text-emerald-700">
        {formatAmountPlain(cell.paidAmount)}
      </span>
    );
  }
  if (cell.status === "PARTIEL") {
    return (
      <span className="font-medium text-amber-700">
        {formatAmountPlain(cell.paidAmount)}
      </span>
    );
  }
  return <span className="text-slate-300">·</span>;
}
