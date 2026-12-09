"use client";

import { SCHOOL_BANK_INFO, SCHOOL_IDENTITY } from "@/lib/domain/constants";
import { formatAmountPlain } from "@/lib/domain/formatters";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";

interface ReceiptPaperProps {
  snapshot: ReceiptSnapshotData;
  qrDataUrl?: string;
  isCancelled?: boolean;
  copyLabel?: string;
  compact?: boolean;
}

export function ReceiptPaper({
  snapshot,
  qrDataUrl,
  isCancelled = false,
  copyLabel,
  compact = false,
}: ReceiptPaperProps) {
  const isTransport = snapshot.receiptType === "TRANSPORT";

  return (
    <div
      className={`relative mx-auto border border-slate-300 bg-white text-slate-900 ${
        compact ? "p-5 text-[11px]" : "p-7 sm:p-9 text-xs"
      }`}
    >
      {isCancelled && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-12 rounded border-4 border-rose-500/40 px-6 py-2 text-5xl font-bold tracking-widest text-rose-600/25">
            ANNULÉ
          </span>
        </div>
      )}

      {/* Bandeau En-tête officiel */}
      <div className="flex items-start justify-between border-b-2 border-[#9c8454] pb-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Année scolaire {snapshot.schoolYearLabel}
          </p>
          {copyLabel && (
            <span className="inline-block rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
              {copyLabel}
            </span>
          )}
        </div>

        <div className="flex flex-col items-center text-center">
          <img
            src="/logo-dakaredu.jpg"
            alt={SCHOOL_IDENTITY.name}
            className={compact ? "h-14 w-auto object-contain" : "h-20 w-auto object-contain"}
          />
        </div>

        <div className="text-right text-[11px] text-slate-500">
          <p className="font-medium text-slate-700">Point E, Dakar</p>
          <p>{SCHOOL_IDENTITY.phone}</p>
        </div>
      </div>

      {/* Objet & Date */}
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-[#134596]">
          {isTransport
            ? "Objet : Reçu de paiement TRANSPORT"
            : "Objet : Reçu de paiement"}
        </h2>
        <p className="text-xs font-medium text-slate-700">
          {snapshot.dateHeaderText}
        </p>
      </div>

      {/* Identité élève & Numéro officiel */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="space-y-1 sm:col-span-7">
          <p>
            <span className="text-slate-500">Prénom(s) :</span>{" "}
            <strong className="font-semibold text-slate-900">
              {snapshot.student.firstName}
            </strong>
          </p>
          <p>
            <span className="text-slate-500">Nom :</span>{" "}
            <strong className="font-semibold text-slate-900">
              {snapshot.student.lastName}
            </strong>
          </p>
          <p>
            <span className="text-slate-500">Classe :</span>{" "}
            <span className="font-medium text-slate-900">
              {snapshot.student.className}
            </span>
            <span className="mx-2 text-slate-300">|</span>
            <span className="text-slate-500">Matricule :</span>{" "}
            <span className="tabular-nums font-medium text-slate-800">
              {snapshot.student.matricule}
            </span>
          </p>
          <p>
            <span className="text-slate-500">Date de Naissance :</span>{" "}
            <span className="text-slate-900">{snapshot.student.birthDateText}</span>
          </p>
        </div>

        <div className="flex flex-col items-start justify-between sm:col-span-5 sm:items-end">
          <div className="w-full rounded border border-slate-300 bg-slate-50 px-3 py-2 text-left sm:w-auto sm:text-right">
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Reçu numéro
            </span>
            <span className="tabular-nums text-sm font-bold text-slate-950">
              {snapshot.receiptNumber}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Règlement : <strong className="text-slate-800">{snapshot.paymentMethodLabel}</strong>
            {snapshot.externalRef ? ` (${snapshot.externalRef})` : ""}
          </p>
        </div>
      </div>

      {/* Tableau des prestations */}
      {!isTransport ? (
        <div className="mt-5 overflow-hidden rounded border border-slate-300">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#134596] text-white">
                <th className="px-3 py-2 font-semibold">Prestations</th>
                <th className="px-3 py-2 text-right font-semibold">Montant (FCFA)</th>
                <th className="px-3 py-2 font-semibold">Dates</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {snapshot.vacationCourseRow && snapshot.vacationCourseRow.amount > 0 && (
                <tr
                  className={
                    snapshot.vacationCourseRow.paidTodayAmount > 0
                      ? "bg-blue-50/70 font-semibold"
                      : ""
                  }
                >
                  <td className="px-3 py-1.5">
                    Cours de vacances
                    {snapshot.vacationCourseRow.paidTodayAmount > 0 ? " *" : ""}
                  </td>
                  <td className="tabular-nums px-3 py-1.5 text-right">
                    {formatAmountPlain(snapshot.vacationCourseRow.amount)}
                  </td>
                  <td className="tabular-nums px-3 py-1.5 text-slate-600">
                    {snapshot.vacationCourseRow.dateLabel}
                  </td>
                </tr>
              )}
              {(snapshot.scolariteRows ?? []).map((row) => {
                const isToday = row.paidTodayAmount > 0;
                return (
                  <tr
                    key={row.periodCode}
                    className={isToday ? "bg-blue-50/70 font-semibold" : "even:bg-slate-50/60"}
                  >
                    <td className="px-3 py-1.5">
                      {row.label}
                      {isToday && (
                        <span className="ml-1.5 rounded bg-[#134596]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#134596]">
                          Réglé ce jour
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums px-3 py-1.5 text-right">
                      {row.isExempt && row.cumulativePaidAmount === 0
                        ? "EXONÉRÉ"
                        : row.cumulativePaidAmount > 0
                          ? formatAmountPlain(row.cumulativePaidAmount)
                          : ""}
                    </td>
                    <td className="tabular-nums px-3 py-1.5 text-slate-600">
                      {row.dateLabel}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-[#134596]">
                <td className="px-3 py-2">Versement du jour (ce reçu)</td>
                <td className="tabular-nums px-3 py-2 text-right">
                  {formatAmountPlain(snapshot.paidTodayAmount)} F CFA
                </td>
                <td className="px-3 py-2" />
              </tr>
              <tr className="border-t-2 border-slate-400 bg-slate-100 font-bold text-slate-950">
                <td className="px-3 py-2">TOTAL CUMULÉ PAYÉ</td>
                <td className="tabular-nums px-3 py-2 text-right">
                  {formatAmountPlain(snapshot.cumulativeTotalAmount)} F CFA
                </td>
                <td className="px-3 py-2" />
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-5 overflow-hidden rounded border border-slate-300">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#134596] text-white">
                <th className="px-3 py-2 font-semibold">Désignation</th>
                <th className="px-3 py-2 text-right font-semibold">Montant (FCFA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(snapshot.transportLines ?? []).map((line) => (
                <tr key={line.periodCode} className="font-semibold">
                  <td className="px-3 py-2">
                    {line.designation}
                    {snapshot.transportZoneLabel ? ` (${snapshot.transportZoneLabel})` : ""}
                  </td>
                  <td className="tabular-nums px-3 py-2 text-right">
                    {formatAmountPlain(line.amount)}
                  </td>
                </tr>
              ))}
              {Array.from({
                length: Math.max(0, 2 - (snapshot.transportLines?.length ?? 0)),
              }).map((_, idx) => (
                <tr key={`empty-${idx}`}>
                  <td className="px-3 py-2.5">&nbsp;</td>
                  <td className="px-3 py-2.5">&nbsp;</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-400 bg-slate-100 font-bold text-slate-950">
                <td className="px-3 py-2">TOTAL</td>
                <td className="tabular-nums px-3 py-2 text-right">
                  {formatAmountPlain(snapshot.paidTodayAmount)} F CFA
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Références bancaires BOA */}
      <div className="mt-5">
        <p className="mb-1.5 text-[11px] font-semibold text-slate-700">
          Références bancaires :
        </p>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="bg-slate-50 text-slate-600">
                <th className="border-r border-slate-200 px-2.5 py-1.5 font-semibold">
                  Code banque
                </th>
                <th className="border-r border-slate-200 px-2.5 py-1.5 font-semibold">
                  Code agence
                </th>
                <th className="border-r border-slate-200 px-2.5 py-1.5 font-semibold">
                  Numéro compte
                </th>
                <th className="border-r border-slate-200 px-2.5 py-1.5 font-semibold">
                  Clé RIB
                </th>
                <th className="px-2.5 py-1.5 font-semibold">Domiciliation</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-200 tabular-nums">
                <td className="border-r border-slate-200 px-2.5 py-1.5">
                  {SCHOOL_BANK_INFO.codeBanque}
                </td>
                <td className="border-r border-slate-200 px-2.5 py-1.5">
                  {SCHOOL_BANK_INFO.codeAgence}
                </td>
                <td className="border-r border-slate-200 px-2.5 py-1.5">
                  {SCHOOL_BANK_INFO.numeroCompte}
                </td>
                <td className="border-r border-slate-200 px-2.5 py-1.5">
                  {SCHOOL_BANK_INFO.cleRib}
                </td>
                <td className="px-2.5 py-1.5 font-medium">
                  {SCHOOL_BANK_INFO.domiciliation}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Pied de page : QR + Comptabilité */}
      <div className="mt-5 flex items-end justify-between gap-4 pt-2">
        <div className="flex items-center gap-3">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="QR Vérification"
              className="h-14 w-14 border border-slate-200 p-0.5"
            />
          )}
          <div className="text-[10px] leading-relaxed text-slate-500">
            <p className="font-semibold text-slate-700">
              Vérification d&apos;authenticité
            </p>
            <p className="tabular-nums">Code : {snapshot.verificationToken}</p>
            <p>Caissier : {snapshot.cashierName}</p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-xs font-bold text-slate-900">La comptabilité</p>
          <p className="mt-6 text-[10px] text-slate-400">
            Cachet & signature
          </p>
        </div>
      </div>
    </div>
  );
}
