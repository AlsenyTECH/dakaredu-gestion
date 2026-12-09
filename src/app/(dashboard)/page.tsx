import Link from "next/link";
import { Download, Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import {
  PAYMENT_METHOD_LABELS,
  SECTION_LABELS,
  TEN_MONTH_PERIODS,
} from "@/lib/domain/constants";
import {
  formatAmountPlain,
  formatCFA,
  formatDateFR,
} from "@/lib/domain/formatters";
import { currentPeriodCode } from "@/lib/domain/periods";

export const dynamic = "force-dynamic";

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

function pct(paid: number, expected: number) {
  return expected > 0 ? Math.min(100, Math.round((paid / expected) * 100)) : 0;
}

export default async function DashboardPage() {
  const schoolYear = await getActiveSchoolYear();

  const [enrollments, validPayments, recentReceipts] = await Promise.all([
    prisma.enrollment.findMany({
      where: { schoolYearId: schoolYear.id, status: "ACTIF" },
      include: { classRoom: true, feeSchedules: true },
    }),
    prisma.payment.findMany({
      where: { schoolYearId: schoolYear.id, status: "VALIDE" },
      orderBy: { paymentDate: "desc" },
    }),
    prisma.receipt.findMany({
      where: { enrollment: { schoolYearId: schoolYear.id } },
      include: {
        enrollment: { include: { student: true, classRoom: true } },
        payment: true,
      },
      orderBy: { issuedAt: "desc" },
      take: 8,
    }),
  ]);

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  let todayTotal = 0;
  let todayCount = 0;
  let totalCollected = 0;
  const methodTotals: Record<string, number> = {};

  for (const p of validPayments) {
    totalCollected += p.totalAmount;
    if (p.paymentDate.toISOString().slice(0, 10) === todayKey) {
      todayTotal += p.totalAmount;
      todayCount++;
    }
    methodTotals[p.paymentMethod] = (methodTotals[p.paymentMethod] ?? 0) + p.totalAmount;
  }

  let scolariteExpected = 0;
  let scolaritePaid = 0;
  let transportExpected = 0;
  let transportPaid = 0;
  let transportSubscribers = 0;
  let socialCasesCount = 0;

  const monthly = new Map<string, { expected: number; paid: number }>(
    TEN_MONTH_PERIODS.map((p) => [p.periodCode, { expected: 0, paid: 0 }])
  );

  const sectionOrder = ["PRESCOLAIRE", "ELEMENTAIRE", "COLLEGE", "LYCEE"] as const;
  const sectionMap = new Map(
    sectionOrder.map((sec) => [
      sec as string,
      { label: SECTION_LABELS[sec], students: 0, expected: 0, paid: 0 },
    ])
  );

  for (const enr of enrollments) {
    if (enr.transportZone !== "AUCUN") transportSubscribers++;
    if (enr.isSocialCase) socialCasesCount++;
    const secEntry = sectionMap.get(enr.classRoom.section);
    if (secEntry) secEntry.students++;

    for (const s of enr.feeSchedules) {
      const counts = s.status !== "EXONERE" && s.status !== "NON_APPLICABLE";
      if (s.category === "FRAIS_GENERAUX" || s.category === "SCOLARITE") {
        if (counts) {
          scolariteExpected += s.expectedAmount;
          if (secEntry) secEntry.expected += s.expectedAmount;
        }
        scolaritePaid += s.paidAmount;
        if (secEntry) secEntry.paid += s.paidAmount;
        if (s.category === "SCOLARITE") {
          const m = monthly.get(s.periodCode);
          if (m) {
            if (counts) m.expected += s.expectedAmount;
            m.paid += s.paidAmount;
          }
        }
      } else if (s.category === "TRANSPORT") {
        if (counts) transportExpected += s.expectedAmount;
        transportPaid += s.paidAmount;
      }
    }
  }

  const currentCode = currentPeriodCode(now);
  const dateTitle = `${WEEKDAYS[now.getDay()].replace(/^./, (c) => c.toUpperCase())} ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  const methodRows = (
    Object.keys(PAYMENT_METHOD_LABELS) as Array<keyof typeof PAYMENT_METHOD_LABELS>
  ).filter((k) => (methodTotals[k] ?? 0) > 0);

  return (
    <div className="space-y-10">
      {/* Caisse du jour */}
      <section className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[14px] text-slate-500">{dateTitle}</p>
          <h1 className="mt-1 text-[15px] font-medium text-slate-700">Caisse du jour</h1>
          <p className="tabular-nums mt-1 text-[44px] font-semibold leading-none tracking-tight text-slate-900">
            {formatAmountPlain(todayTotal)}
            <span className="ml-2 text-[18px] font-normal text-slate-500">F CFA</span>
          </p>
          <p className="mt-2 text-[14px] text-slate-500">
            {todayCount === 0
              ? "Aucun encaissement enregistré aujourd'hui."
              : `${todayCount} encaissement${todayCount > 1 ? "s" : ""} aujourd'hui`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/excel/export"
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-[14px] text-slate-700 hover:border-slate-400 hover:text-slate-900"
          >
            <Download className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            Télécharger la fiche Excel
          </a>
          <Link
            href="/caisse"
            className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-[14px] font-medium text-white hover:bg-brand-dark"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Encaisser un paiement
          </Link>
        </div>
      </section>

      {/* Chiffres de l'année : une seule ligne de registre */}
      <section
        aria-label={`Année ${schoolYear.label}`}
        className="grid grid-cols-2 border-y border-slate-200 bg-white md:grid-cols-4"
      >
        {[
          {
            label: `Encaissé depuis juillet`,
            value: formatCFA(totalCollected),
            note: "Scolarité, frais et transport",
          },
          {
            label: "Scolarité recouvrée",
            value: `${pct(scolaritePaid, scolariteExpected)} %`,
            note: `${formatAmountPlain(scolaritePaid)} sur ${formatAmountPlain(scolariteExpected)}`,
          },
          {
            label: "Transport recouvré",
            value: `${pct(transportPaid, transportExpected)} %`,
            note: `${transportSubscribers} élève${transportSubscribers > 1 ? "s" : ""} inscrit${transportSubscribers > 1 ? "s" : ""}`,
          },
          {
            label: "Élèves inscrits",
            value: String(enrollments.length),
            note: `dont ${socialCasesCount} cas sociaux`,
          },
        ].map((k, i) => (
          <div
            key={k.label}
            className={`px-5 py-4 ${i % 2 === 1 ? "border-l border-slate-200" : ""} ${
              i >= 2 ? "border-t border-slate-200 md:border-t-0" : ""
            } ${i === 2 ? "md:border-l" : ""}`}
          >
            <p className="text-[13px] text-slate-500">{k.label}</p>
            <p className="tabular-nums mt-1 text-[22px] font-semibold text-slate-900">
              {k.value}
            </p>
            <p className="tabular-nums mt-0.5 text-[12.5px] text-slate-500">{k.note}</p>
          </div>
        ))}
      </section>

      {/* Registre des 10 mois */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[17px] font-semibold text-slate-900">
            Scolarité mois par mois
          </h2>
          <p className="text-[13px] text-slate-500">
            Part des mensualités attendues déjà encaissée
          </p>
        </div>

        <ol className="mt-4 grid grid-cols-5 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-10">
          {TEN_MONTH_PERIODS.map((p) => {
            const m = monthly.get(p.periodCode)!;
            const rate = pct(m.paid, m.expected);
            const isCurrent = p.periodCode === currentCode;
            const isPast = p.periodCode < currentCode;
            return (
              <li
                key={p.periodCode}
                className="flex flex-col bg-white px-3 pb-3 pt-3"
                title={`${p.monthLabel} : ${formatCFA(m.paid)} sur ${formatCFA(m.expected)}`}
              >
                <span
                  className={`text-[13px] ${
                    isCurrent ? "font-semibold text-brand" : "text-slate-600"
                  }`}
                >
                  {p.shortLabel}
                  {p.periodCode === "2026-07" && (
                    <span className="sr-only"> (mois d&apos;avance)</span>
                  )}
                </span>
                <div className="relative mt-3 h-20 w-full bg-slate-50">
                  <div
                    className={`absolute inset-x-0 bottom-0 ${
                      rate >= 100
                        ? "bg-emerald-600"
                        : isPast || isCurrent
                          ? "bg-slate-700"
                          : "bg-slate-300"
                    }`}
                    style={{ height: `${Math.max(rate, rate > 0 ? 3 : 0)}%` }}
                  />
                  {isCurrent && (
                    <div className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-brand" />
                  )}
                </div>
                <span className="tabular-nums mt-2 text-[15px] font-semibold text-slate-900">
                  {rate} %
                </span>
                <span className="tabular-nums text-[12px] text-slate-500">
                  {formatAmountPlain(m.paid)}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Par cycle */}
        <section className="lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[17px] font-semibold text-slate-900">Par cycle</h2>
            <Link
              href="/eleves"
              className="text-[13.5px] text-brand underline-offset-4 hover:underline"
            >
              Voir les élèves
            </Link>
          </div>
          <table className="mt-3 w-full text-left text-[14px]">
            <thead>
              <tr className="border-b border-slate-300 text-[13px] text-slate-500">
                <th className="py-2 font-normal">Cycle</th>
                <th className="py-2 text-right font-normal">Élèves</th>
                <th className="py-2 text-right font-normal">Encaissé</th>
                <th className="hidden py-2 text-right font-normal sm:table-cell">Attendu sur l&apos;année</th>
                <th className="py-2 text-right font-normal">Taux</th>
              </tr>
            </thead>
            <tbody>
              {Array.from(sectionMap.values()).map((row) => (
                <tr key={row.label} className="border-b border-slate-200">
                  <td className="py-2.5 text-slate-900">{row.label}</td>
                  <td className="py-2.5 text-right text-slate-600">{row.students}</td>
                  <td className="py-2.5 text-right text-slate-900">
                    {formatAmountPlain(row.paid)}
                  </td>
                  <td className="hidden py-2.5 text-right text-slate-500 sm:table-cell">
                    {formatAmountPlain(row.expected)}
                  </td>
                  <td className="py-2.5 text-right font-medium text-slate-900">
                    {row.expected > 0 ? `${pct(row.paid, row.expected)} %` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Modes de paiement */}
        <section className="lg:col-span-5">
          <h2 className="text-[17px] font-semibold text-slate-900">Modes de paiement</h2>
          {methodRows.length === 0 ? (
            <p className="mt-3 text-[14px] text-slate-500">
              Les montants apparaîtront ici après le premier encaissement.
            </p>
          ) : (
            <dl className="mt-3 border-t border-slate-300">
              {methodRows.map((key) => {
                const amt = methodTotals[key] ?? 0;
                return (
                  <div
                    key={key}
                    className="flex items-baseline justify-between border-b border-slate-200 py-2.5 text-[14px]"
                  >
                    <dt className="text-slate-600">{PAYMENT_METHOD_LABELS[key]}</dt>
                    <dd className="tabular-nums text-slate-900">
                      {formatCFA(amt)}
                      <span className="ml-3 inline-block w-10 text-right text-[12.5px] text-slate-500">
                        {pct(amt, totalCollected)} %
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>
      </div>

      {/* Derniers reçus */}
      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-semibold text-slate-900">Derniers reçus</h2>
          <Link
            href="/recus"
            className="text-[13.5px] text-brand underline-offset-4 hover:underline"
          >
            Tous les reçus
          </Link>
        </div>

        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <thead>
              <tr className="border-b border-slate-200 text-[13px] text-slate-500">
                <th className="px-4 py-2.5 font-normal">N° reçu</th>
                <th className="px-4 py-2.5 font-normal">Date</th>
                <th className="px-4 py-2.5 font-normal">Élève</th>
                <th className="px-4 py-2.5 font-normal">Classe</th>
                <th className="px-4 py-2.5 font-normal">Reçu</th>
                <th className="px-4 py-2.5 text-right font-normal">Montant</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {recentReceipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Aucun reçu pour l&apos;instant.{" "}
                    <Link href="/caisse" className="text-brand underline underline-offset-4">
                      Encaisser un premier paiement
                    </Link>
                  </td>
                </tr>
              ) : (
                recentReceipts.map((r) => (
                  <tr
                    key={r.id}
                    className={`border-b border-slate-100 last:border-0 hover:bg-slate-50 ${
                      r.status === "ANNULE" ? "text-slate-400 line-through" : ""
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <Link href={`/recus/${r.id}`} className="hover:underline underline-offset-4">
                        {r.receiptNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{formatDateFR(r.issuedAt)}</td>
                    <td className="px-4 py-2.5 text-slate-900">
                      {r.enrollment.student.firstName} {r.enrollment.student.lastName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.enrollment.classRoom.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {r.receiptType === "TRANSPORT" ? "Transport" : "Scolarité"}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-900">
                      {formatAmountPlain(r.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <a
                        href={`/api/receipts/${r.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[13px] text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline"
                      >
                        PDF
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
