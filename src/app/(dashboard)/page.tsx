import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { computeDailyBilan } from "@/lib/domain/bilan";
import { todayISO } from "@/lib/domain/dates";
import { TEN_MONTH_PERIODS } from "@/lib/domain/constants";
import { formatAmountPlain, formatLongDateDakar } from "@/lib/domain/formatters";
import { ReceiptTypeLabel, receiptStudentName } from "@/components/ui/receipt-bits";

export const metadata: Metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

function monthLabel(code: string) {
  const p = TEN_MONTH_PERIODS.find((x) => x.periodCode === code);
  return p ? p.receiptTuitionLabel.replace(/^Scolarité /, "") : code;
}

export default async function DashboardPage() {
  const schoolYear = await getActiveSchoolYear();
  const today = todayISO();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const currentPeriod = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  const [bilan, monthAgg, monthExpenses, monthIncomes, perMonth, recent, currentMonthRows] = await Promise.all([
    computeDailyBilan(today),
    prisma.payment.aggregate({
      where: {
        schoolYearId: schoolYear.id,
        status: "VALIDE",
        paymentMethod: { not: "REPRISE_EXCEL" },
        paymentDate: { gte: monthStart },
      },
      _sum: { totalAmount: true },
      _count: true,
    }),
    prisma.expense.aggregate({
      where: { status: "VALIDE", expenseDate: { gte: monthStart } },
      _sum: { amount: true },
    }),
    prisma.otherIncome.aggregate({
      where: { status: "VALIDE", incomeDate: { gte: monthStart } },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.feeSchedule.groupBy({
      by: ["periodCode"],
      where: {
        category: "SCOLARITE",
        enrollment: { schoolYearId: schoolYear.id, status: "ACTIF" },
        status: { notIn: ["EXONERE", "NON_APPLICABLE"] },
      },
      _sum: { expectedAmount: true, paidAmount: true },
    }),
    prisma.receipt.findMany({
      where: { enrollment: { schoolYearId: schoolYear.id } },
      include: { enrollment: { include: { student: true, classRoom: true } }, payment: true },
      orderBy: { issuedAt: "desc" },
      take: 8,
    }),
    prisma.feeSchedule.findMany({
      where: {
        category: "SCOLARITE",
        periodCode: currentPeriod,
        enrollment: { schoolYearId: schoolYear.id, status: "ACTIF" },
        status: { in: ["NON_PAYE", "PARTIEL"] },
      },
      select: { enrollment: { select: { classRoom: { select: { name: true, sortOrder: true } } } } },
    }),
  ]);

  const months = TEN_MONTH_PERIODS.map((p) => {
    const row = perMonth.find((r) => r.periodCode === p.periodCode);
    const expected = row?._sum.expectedAmount ?? 0;
    const paid = row?._sum.paidAmount ?? 0;
    return { code: p.periodCode, label: monthLabel(p.periodCode), expected, paid };
  });

  const lateByClass = new Map<string, { name: string; order: number; count: number }>();
  for (const r of currentMonthRows) {
    const c = r.enrollment.classRoom;
    const e = lateByClass.get(c.name) ?? { name: c.name, order: c.sortOrder, count: 0 };
    e.count++;
    lateByClass.set(c.name, e);
  }
  const late = [...lateByClass.values()].sort((a, b) => a.order - b.order);
  const lateTotal = late.reduce((s, x) => s + x.count, 0);
  const isTenMonth = TEN_MONTH_PERIODS.some((p) => p.periodCode === currentPeriod);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Tableau de bord</h1>
          <p className="lead">{formatLongDateDakar(now).replace("Dakar, le ", "")} · année {schoolYear.label}</p>
        </div>
        <div className="actions">
          <Link href="/caisse" className="btn btn-primary btn-lg">
            Encaisser un paiement
          </Link>
          <Link href="/bilan" className="btn btn-lg">
            Bilan du jour
          </Link>
        </div>
      </header>

      <section className="section">
        <p className="muted" style={{ margin: 0 }}>
          Espèces attendues en caisse ce soir
        </p>
        <p className="cash">
          <span className="cash-amount">
            {formatAmountPlain(bilan.especes)}
            <small>F CFA</small>
          </span>
          <span className="muted">
            {bilan.paymentCount === 0
              ? "Aucun encaissement aujourd'hui."
              : `${bilan.paymentCount} encaissement${bilan.paymentCount > 1 ? "s" : ""} aujourd'hui`}
            {bilan.especes < 0 && " — les dépenses dépassent les espèces reçues"}
          </span>
        </p>
        <dl className="figures" style={{ margin: 0 }}>
          <div className="figure fig-in">
            <dt>Recettes du jour</dt>
            <dd>
              {formatAmountPlain(bilan.totalRecettes)}
              <small>F</small>
            </dd>
          </div>
          <div className="figure fig-mobile">
            <dt>Orange, Wave, virements</dt>
            <dd>
              {formatAmountPlain(bilan.orange + bilan.wave + bilan.virement)}
              <small>F</small>
            </dd>
          </div>
          <div className="figure">
            <dt>Chèques</dt>
            <dd>
              {formatAmountPlain(bilan.cheques)}
              <small>F</small>
            </dd>
          </div>
          <div className="figure fig-out">
            <dt>Dépenses du jour</dt>
            <dd>
              {formatAmountPlain(bilan.totalDepenses)}
              <small>F</small>
            </dd>
          </div>
        </dl>
        <p className="small faint" style={{ marginTop: "0.6rem" }}>
          Ce mois-ci : {formatAmountPlain(monthAgg._sum.totalAmount ?? 0)} F encaissés en {monthAgg._count}{" "}
          paiement{monthAgg._count > 1 ? "s" : ""}
          {monthIncomes._count > 0 &&
            `, plus ${formatAmountPlain(monthIncomes._sum.amount ?? 0)} F d'autres recettes`}
          , {formatAmountPlain(monthExpenses._sum.amount ?? 0)} F de dépenses.
        </p>
      </section>

      <div className="cols-2 section">
        <section>
          <div className="section-head">
            <h2 className="h2">Recouvrement des mensualités</h2>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Mois</th>
                  <th className="r">Encaissé</th>
                  <th className="r">Reste</th>
                  <th className="r">Taux</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => {
                  const pct = m.expected > 0 ? Math.round((m.paid / m.expected) * 100) : 0;
                  return (
                    <tr key={m.code}>
                      <td className={m.code === currentPeriod ? "strong" : undefined} style={{ whiteSpace: "nowrap" }}>{m.label}</td>
                      <td className="r num">{formatAmountPlain(m.paid)}</td>
                      <td className="r num muted">{formatAmountPlain(Math.max(0, m.expected - m.paid))}</td>
                      <td className="r num" style={{ whiteSpace: "nowrap" }}>
                        {pct} %
                        <span className="bar" style={{ display: "inline-block", width: "3.5rem", minWidth: 0, verticalAlign: "middle", marginLeft: "0.6rem" }} aria-hidden>
                          <span style={{ width: `${Math.min(100, pct)}%` }} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <div className="section-head">
            <h2 className="h2">
              {isTenMonth ? `Mensualité de ${monthLabel(currentPeriod)} non soldée` : "Mensualités du mois"}
            </h2>
            {isTenMonth && <span className="muted num">{lateTotal} élèves</span>}
          </div>
          {!isTenMonth ? (
            <div className="panel empty">Pas de mensualité ce mois-ci.</div>
          ) : late.length === 0 ? (
            <div className="panel empty">Toutes les mensualités du mois sont réglées.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Classe</th>
                    <th className="r">Élèves</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {late.map((c) => (
                    <tr key={c.name}>
                      <td>{c.name}</td>
                      <td className="r num">{c.count}</td>
                      <td className="r">
                        <Link className="link small" href={`/eleves?classe=${encodeURIComponent(c.name)}&impayes=${currentPeriod}`}>
                          Voir la liste
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="section">
        <div className="section-head">
          <h2 className="h2">Derniers reçus</h2>
          <Link href="/recus" className="link">
            Tous les reçus
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="panel empty">
            Aucun reçu pour l&apos;instant. Le premier sera créé au premier encaissement.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Numéro</th>
                  <th>Élève</th>
                  <th>Classe</th>
                  <th>Objet</th>
                  <th className="r">Montant</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} className={r.status === "ANNULE" ? "is-cancelled" : undefined}>
                    <td>
                      <Link className="row-link num" href={`/recus/${r.id}`}>
                        {r.receiptNumber}
                      </Link>
                    </td>
                    <td>{receiptStudentName(r.enrollment.student)}</td>
                    <td>{r.enrollment.classRoom.name}</td>
                    <td>
                      <ReceiptTypeLabel type={r.receiptType} cancelled={r.status === "ANNULE"} />
                    </td>
                    <td className="r num">
                      <span className="strike">{formatAmountPlain(r.amount)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
