import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { dayRangeUTC } from "@/lib/domain/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/domain/constants";
import { formatAmountPlain, formatDateFR } from "@/lib/domain/formatters";
import { ReceiptTypeLabel } from "@/components/ui/receipt-bits";

export const metadata: Metadata = { title: "Reçus" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; jour?: string; type?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const schoolYear = await getActiveSchoolYear();
  const q = (sp.q ?? "").trim();
  const jour = sp.jour && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? sp.jour : "";
  const type =
    sp.type === "SCOLARITE" || sp.type === "TRANSPORT" || sp.type === "AUTRE" || sp.type === "RECETTE" ? sp.type : "";
  const page = Math.min(200, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const words = q.split(/\s+/).filter(Boolean);
  const range = jour ? dayRangeUTC(jour) : null;

  // Reçus des élèves (dont les reçus antérieurs, datés du jour du versement)
  const where: Prisma.ReceiptWhereInput = { enrollment: { schoolYearId: schoolYear.id } };
  if (type && type !== "RECETTE") where.receiptType = type;
  if (range) where.issuedAt = { gte: range.start, lt: range.end };
  if (words.length) {
    where.AND = words.map((w) => ({
      OR: [
        { receiptNumber: { contains: w } },
        { enrollment: { student: { firstName: { contains: w, mode: "insensitive" as const } } } },
        { enrollment: { student: { lastName: { contains: w, mode: "insensitive" as const } } } },
      ],
    }));
  }
  // Reçus des autres recettes (hors élèves) : même série officielle, listés avec les autres.
  const incomeWhere: Prisma.OtherIncomeWhereInput = {};
  if (range) incomeWhere.incomeDate = { gte: range.start, lt: range.end };
  if (words.length) {
    incomeWhere.AND = words.map((w) => ({
      OR: [
        { receiptNumber: { contains: w } },
        { payerName: { contains: w, mode: "insensitive" as const } },
        { rubric: { contains: w, mode: "insensitive" as const } },
      ],
    }));
  }
  const withReceipts = type !== "RECETTE";
  const withIncomes = type === "" || type === "RECETTE";
  const window = page * PAGE_SIZE;

  const [receipts, receiptCount, incomes, incomeCount] = await Promise.all([
    withReceipts
      ? prisma.receipt.findMany({
          where,
          include: {
            enrollment: { include: { student: true, classRoom: true } },
            payment: { select: { paymentMethod: true } },
          },
          orderBy: [{ issuedAt: "desc" }, { receiptNumber: "desc" }],
          take: window,
        })
      : [],
    withReceipts ? prisma.receipt.count({ where }) : 0,
    withIncomes
      ? prisma.otherIncome.findMany({
          where: incomeWhere,
          orderBy: [{ incomeDate: "desc" }, { receiptNumber: "desc" }],
          take: window,
        })
      : [],
    withIncomes ? prisma.otherIncome.count({ where: incomeWhere }) : 0,
  ]);

  type Row = {
    id: string;
    href: string;
    number: string;
    date: Date;
    who: string;
    detail: string;
    typeLabel: React.ReactNode;
    method: string;
    amount: number;
    cancelled: boolean;
  };
  const rows: Row[] = [
    ...receipts.map((r) => ({
      id: r.id,
      href: `/recus/${r.id}`,
      number: r.receiptNumber,
      date: r.issuedAt,
      who: `${r.enrollment.student.firstName} ${r.enrollment.student.lastName}`,
      detail: r.enrollment.classRoom.name,
      typeLabel: <ReceiptTypeLabel type={r.receiptType} cancelled={r.status === "ANNULE"} />,
      method: r.payment.paymentMethod === "REPRISE_EXCEL" ? "Antérieur (fiche)" : PAYMENT_METHOD_LABELS[r.payment.paymentMethod],
      amount: r.amount,
      cancelled: r.status === "ANNULE",
    })),
    ...incomes.map((x) => ({
      id: x.id,
      href: `/autres-recettes/${x.id}`,
      number: x.receiptNumber,
      date: x.incomeDate,
      who: x.payerName,
      detail: x.rubric,
      typeLabel: (
        <span>
          Autre recette{" "}
          {x.status === "ANNULE" && <span className="st st-danger">Annulé</span>}
        </span>
      ),
      method: PAYMENT_METHOD_LABELS[x.paymentMethod],
      amount: x.amount,
      cancelled: x.status === "ANNULE",
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime() || b.number.localeCompare(a.number))
    .slice((page - 1) * PAGE_SIZE, window);
  const count = receiptCount + incomeCount;

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (jour) u.set("jour", jour);
    if (type) u.set("type", type);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Reçus</h1>
          <p className="lead">Tous les reçus de l&apos;année, réimprimables à tout moment.</p>
        </div>
      </header>

      <form className="no-print" style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) 1fr 1fr auto", gap: "0.75rem", alignItems: "end", marginBottom: "1.25rem" }}>
        <label className="field">
          <span>Élève, payeur ou numéro de reçu</span>
          <input className="input" type="search" name="q" defaultValue={q} />
        </label>
        <label className="field">
          <span>Jour du reçu</span>
          <input className="input" type="date" name="jour" defaultValue={jour} />
        </label>
        <label className="field">
          <span>Type</span>
          <select className="select" name="type" defaultValue={type}>
            <option value="">Tous</option>
            <option value="SCOLARITE">Scolarité</option>
            <option value="TRANSPORT">Transport</option>
            <option value="AUTRE">Autre paiement</option>
            <option value="RECETTE">Autre recette (hors élèves)</option>
          </select>
        </label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button className="btn btn-primary" type="submit">
            Rechercher
          </button>
          {(q || jour || type) && (
            <Link className="btn btn-quiet" href="/recus">
              Effacer
            </Link>
          )}
        </div>
      </form>

      <p className="small muted">
        {count === 0 ? "Aucun reçu." : `${count} reçu${count > 1 ? "s" : ""}`}
      </p>

      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Numéro</th>
                <th>Date</th>
                <th>Élève ou payeur</th>
                <th>Classe ou rubrique</th>
                <th>Objet</th>
                <th>Mode</th>
                <th className="r">Montant</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.cancelled ? "is-cancelled" : undefined}>
                  <td>
                    <Link className="row-link num" href={r.href}>
                      {r.number}
                    </Link>
                  </td>
                  <td className="num">{formatDateFR(r.date)}</td>
                  <td>{r.who}</td>
                  <td>{r.detail}</td>
                  <td>{r.typeLabel}</td>
                  <td className="muted">{r.method}</td>
                  <td className="r num">
                    <span className="strike">{formatAmountPlain(r.amount)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "1rem" }} aria-label="Pages">
          {page > 1 && (
            <Link className="btn btn-sm" href={`/recus${qs(page - 1)}`}>
              Page précédente
            </Link>
          )}
          <span className="small muted">
            Page {page} sur {pages}
          </span>
          {page < pages && (
            <Link className="btn btn-sm" href={`/recus${qs(page + 1)}`}>
              Page suivante
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
