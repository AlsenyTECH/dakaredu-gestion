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
  const type = sp.type === "SCOLARITE" || sp.type === "TRANSPORT" || sp.type === "AUTRE" ? sp.type : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const where: Prisma.ReceiptWhereInput = { enrollment: { schoolYearId: schoolYear.id } };
  if (type) where.receiptType = type;
  if (jour) {
    const { start, end } = dayRangeUTC(jour);
    where.payment = { paymentDate: { gte: start, lt: end } };
  }
  if (q) {
    const words = q.split(/\s+/).filter(Boolean);
    where.AND = words.map((w) => ({
      OR: [
        { receiptNumber: { contains: w } },
        { enrollment: { student: { firstName: { contains: w, mode: "insensitive" as const } } } },
        { enrollment: { student: { lastName: { contains: w, mode: "insensitive" as const } } } },
      ],
    }));
  }

  const [receipts, count] = await Promise.all([
    prisma.receipt.findMany({
      where,
      include: {
        enrollment: { include: { student: true, classRoom: true } },
        payment: { select: { paymentDate: true, paymentMethod: true } },
      },
      orderBy: [{ issuedAt: "desc" }, { receiptNumber: "desc" }],
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.receipt.count({ where }),
  ]);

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
          <span>Élève ou numéro de reçu</span>
          <input className="input" type="search" name="q" defaultValue={q} />
        </label>
        <label className="field">
          <span>Jour du paiement</span>
          <input className="input" type="date" name="jour" defaultValue={jour} />
        </label>
        <label className="field">
          <span>Type</span>
          <select className="select" name="type" defaultValue={type}>
            <option value="">Tous</option>
            <option value="SCOLARITE">Scolarité</option>
            <option value="TRANSPORT">Transport</option>
            <option value="AUTRE">Autre paiement</option>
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

      {receipts.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Numéro</th>
                <th>Date</th>
                <th>Élève</th>
                <th>Classe</th>
                <th>Objet</th>
                <th>Mode</th>
                <th className="r">Montant</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id} className={r.status === "ANNULE" ? "is-cancelled" : undefined}>
                  <td>
                    <Link className="row-link num" href={`/recus/${r.id}`}>
                      {r.receiptNumber}
                    </Link>
                  </td>
                  <td className="num">{formatDateFR(r.payment.paymentDate)}</td>
                  <td>
                    {r.enrollment.student.firstName} {r.enrollment.student.lastName}
                  </td>
                  <td>{r.enrollment.classRoom.name}</td>
                  <td>
                    <ReceiptTypeLabel type={r.receiptType} cancelled={r.status === "ANNULE"} />
                  </td>
                  <td className="muted">{PAYMENT_METHOD_LABELS[r.payment.paymentMethod]}</td>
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
