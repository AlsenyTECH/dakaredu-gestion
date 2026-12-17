import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatAmountPlain, formatDateFR } from "@/lib/domain/formatters";
import { PAYMENT_METHOD_LABELS, ANNEX_RUBRIC_LABELS } from "@/lib/domain/constants";
import { ReceiptTypeLabel } from "@/components/ui/receipt-bits";
import { StudentEditForm } from "@/components/students/student-edit-form";
import { RetroReceiptButton } from "@/components/students/retro-receipt-button";
import { listRetroEvents } from "@/lib/domain/retro-receipts";

export const metadata: Metadata = { title: "Dossier élève" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; cls: string }> = {
  SOLDE: { label: "Payé", cls: "st-ok" },
  PARTIEL: { label: "Partiel", cls: "st-warn" },
  NON_PAYE: { label: "À payer", cls: "st-neutral" },
  EXONERE: { label: "Exonéré", cls: "st-neutral" },
  NON_APPLICABLE: { label: "Non concerné", cls: "st-neutral" },
};

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await prisma.enrollment.findUnique({
    where: { id },
    include: {
      student: true,
      classRoom: true,
      schoolYear: true,
      feeSchedules: { orderBy: [{ category: "asc" }, { sortOrder: "asc" }] },
      receipts: { orderBy: { issuedAt: "desc" }, include: { payment: { select: { paymentMethod: true, paymentDate: true } } } },
      annexLines: {
        where: { payment: { status: "VALIDE" } },
        orderBy: { payment: { paymentDate: "asc" } },
        include: {
          payment: {
            select: {
              paymentDate: true,
              receipts: { where: { receiptType: "AUTRE" }, select: { id: true, receiptNumber: true, enrollmentId: true } },
            },
          },
        },
      },
    },
  });
  if (!e) notFound();

  const classes = await prisma.classRoom.findMany({
    where: { schoolYearId: e.schoolYearId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  const order = ["FRAIS_GENERAUX", "COURS_VACANCES", "SCOLARITE", "TRANSPORT"];
  const schedules = [...e.feeSchedules]
    .filter((s) => !(s.category === "TRANSPORT" && s.status === "NON_APPLICABLE" && s.paidAmount === 0))
    .filter((s) => !(s.category === "COURS_VACANCES" && s.status === "NON_APPLICABLE"))
    .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.sortOrder - b.sortOrder);
  const due = schedules.reduce((s, x) => s + Math.max(0, x.expectedAmount - x.paidAmount), 0);
  const paid = schedules.reduce((s, x) => s + x.paidAmount, 0);
  const retroEvents = await listRetroEvents(e.id);
  const uniformLines = e.annexLines.filter((l) => l.rubric === "UNIFORME");
  const otherLines = e.annexLines.filter((l) => l.rubric !== "UNIFORME");

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="small" style={{ margin: 0 }}>
            <Link className="link" href="/eleves">
              Élèves
            </Link>
          </p>
          <h1 className="h1">
            {e.student.firstName} {e.student.lastName}
          </h1>
          <p className="lead">
            {e.classRoom.name}
            {e.student.birthDate && ` · né(e) le ${formatDateFR(e.student.birthDate).replace(/-/g, "/")}`}
            {e.student.birthPlace && ` à ${e.student.birthPlace}`}
            {e.orderNumber ? ` · n° ${e.orderNumber} sur la fiche` : ""}
          </p>
        </div>
        <div className="actions">
          <Link className="btn btn-lg" href={`/factures?portee=eleve&eleve=${e.id}`}>
            Facture à date
          </Link>
          <Link className="btn btn-lg" href={`/situation?portee=eleve&eleve=${e.id}`}>
            Situation de scolarité
          </Link>
          <Link className="btn btn-primary btn-lg" href={`/caisse?eleve=${e.id}`}>
            Encaisser
          </Link>
        </div>
      </header>

      <dl className="figures" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))", marginBottom: "2rem" }}>
        <div className="figure">
          <dt>Déjà versé cette année</dt>
          <dd>
            {formatAmountPlain(paid)}
            <small>F</small>
          </dd>
        </div>
        <div className="figure">
          <dt>Reste à payer</dt>
          <dd>
            {formatAmountPlain(due)}
            <small>F</small>
          </dd>
        </div>
        <div className="figure">
          <dt>Transport</dt>
          <dd style={{ fontSize: "1.2rem" }}>
            {e.transportZone === "AUCUN" ? "Non abonné" : `${formatAmountPlain(e.transportMonthlyFee)} F par mois`}
          </dd>
        </div>
      </dl>

      <div className="cols-side">
        <section>
          <h2 className="h2" style={{ marginBottom: "0.75rem" }}>
            Échéancier
          </h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Prestation</th>
                  <th className="r">Montant</th>
                  <th className="r">Versé</th>
                  <th>État</th>
                  <th>Dernier paiement</th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td>{s.periodLabel}</td>
                    <td className="r num">{s.expectedAmount ? formatAmountPlain(s.expectedAmount) : ""}</td>
                    <td className="r num">{s.paidAmount ? formatAmountPlain(s.paidAmount) : ""}</td>
                    <td>
                      <span className={`st ${STATUS[s.status]?.cls ?? "st-neutral"}`}>{STATUS[s.status]?.label ?? s.status}</span>
                    </td>
                    <td className="num muted">
                      {s.lastPaymentDate ? formatDateFR(s.lastPaymentDate) : s.displayDateNote ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {uniformLines.length > 0 && (
            <>
              <h2 className="h2" style={{ margin: "2rem 0 0.75rem" }}>
                Uniforme
              </h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Article</th>
                      <th>Date</th>
                      <th>Reçu</th>
                      <th className="r">Montant</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uniformLines.map((l) => {
                      const receipt = l.payment.receipts.find((r) => r.enrollmentId === e.id);
                      return (
                        <tr key={l.id}>
                          <td>{l.label.replace(/^UNIFORME\s*[–-]?\s*/, "") || "Uniforme"}</td>
                          <td className="num muted">{formatDateFR(l.payment.paymentDate)}</td>
                          <td className="num">
                            {receipt ? (
                              <Link className="link" href={`/recus/${receipt.id}`}>
                                {receipt.receiptNumber}
                              </Link>
                            ) : (
                              <span className="faint">—</span>
                            )}
                          </td>
                          <td className="r num">{formatAmountPlain(l.amount)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {otherLines.length > 0 && (
            <>
              <h2 className="h2" style={{ margin: "2rem 0 0.75rem" }}>
                Autres paiements
              </h2>
              <div className="table-wrap">
                <table className="table">
                  <tbody>
                    {otherLines.map((l) => (
                      <tr key={l.id}>
                        <td>{l.label || ANNEX_RUBRIC_LABELS[l.rubric]}</td>
                        <td className="num muted">{formatDateFR(l.payment.paymentDate)}</td>
                        <td className="r num">{formatAmountPlain(l.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <h2 className="h2" style={{ margin: "2rem 0 0.75rem" }}>
            Reçus
          </h2>
          {e.receipts.length === 0 ? (
            <div className="panel empty">Aucun reçu émis par l&apos;application pour cet élève.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {e.receipts.map((r) => (
                    <tr key={r.id} className={r.status === "ANNULE" ? "is-cancelled" : undefined}>
                      <td>
                        <Link className="row-link num" href={`/recus/${r.id}`}>
                          {r.receiptNumber}
                        </Link>
                      </td>
                      <td className="num">{formatDateFR(r.issuedAt)}</td>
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

          {retroEvents.length > 0 && (
            <>
              <h2 className="h2" style={{ margin: "2rem 0 0.25rem" }}>
                Paiements antérieurs à l&apos;application
              </h2>
              <p className="small muted" style={{ margin: "0 0 0.75rem" }}>
                Versements repris de la fiche Excel. En cas de reçu papier perdu, établissez un reçu de remplacement
                (série A, daté du jour du versement).
              </p>
              <div className="table-wrap">
                <table className="table">
                  <tbody>
                    {retroEvents.map((ev) => (
                      <tr key={`${ev.day}-${ev.receiptType}`}>
                        <td className="num">{ev.day.split("-").reverse().join("-")}</td>
                        <td>
                          {ev.labels.join(", ")}
                          {ev.receiptType === "TRANSPORT" && (
                            <span className="small muted" style={{ display: "block" }}>
                              Transport
                            </span>
                          )}
                        </td>
                        <td className="r num">{formatAmountPlain(ev.total)}</td>
                        <td className="r">
                          {ev.receiptId ? (
                            <Link className="row-link num" href={`/recus/${ev.receiptId}`}>
                              {ev.receiptNumber}
                            </Link>
                          ) : (
                            <RetroReceiptButton enrollmentId={e.id} day={ev.day} receiptType={ev.receiptType} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <aside className="panel panel-pad">
          <h2 className="h2">Fiche de l&apos;élève</h2>
          <StudentEditForm
            id={e.id}
            classes={classes}
            initial={{
              firstName: e.student.firstName,
              lastName: e.student.lastName,
              birthDate: e.student.birthDate ? e.student.birthDate.toISOString().slice(0, 10) : "",
              birthPlace: e.student.birthPlace ?? "",
              classRoomId: e.classRoomId,
            }}
          />
        </aside>
      </div>
    </div>
  );
}
