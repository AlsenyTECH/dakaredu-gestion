import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { parseDayParam } from "@/lib/domain/dates";
import { formatLongDateDakar } from "@/lib/domain/formatters";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { loadInvoices } from "@/lib/domain/invoice-data";
import { PrintButton } from "@/components/ui/print-button";
import { InvoiceSheet } from "@/components/print/invoice-sheet";
import { InvoiceControls } from "@/components/factures/invoice-controls";
import { invoiceHref } from "@/components/factures/invoice-href";

export const metadata: Metadata = { title: "Factures à date" };
export const dynamic = "force-dynamic";

type Params = { portee?: string; classe?: string; eleve?: string; date?: string; tous?: string };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const portee = params.portee === "eleve" ? "eleve" : "classe";
  const day = parseDayParam(params.date);
  const onlyDebtors = params.tous !== "1";
  const schoolYear = await getActiveSchoolYear();

  const [classes, students] = await Promise.all([
    prisma.classRoom.findMany({
      where: { schoolYearId: schoolYear.id, enrollments: { some: { status: "ACTIF" } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    portee === "eleve"
      ? prisma.enrollment.findMany({
          where: { schoolYearId: schoolYear.id, status: "ACTIF" },
          select: {
            id: true,
            orderNumber: true,
            student: { select: { firstName: true, lastName: true } },
            classRoom: { select: { name: true } },
          },
          orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
        })
      : Promise.resolve([]),
  ]);

  const target =
    portee === "eleve"
      ? params.eleve
        ? { id: params.eleve, schoolYearId: schoolYear.id }
        : null
      : params.classe
        ? { classRoomId: params.classe, schoolYearId: schoolYear.id, status: "ACTIF" as const }
        : null;

  const all = target ? await loadInvoices(target, day) : [];
  const invoices = portee === "classe" && onlyDebtors ? all.filter((i) => i.invoice.totals.dueToDate > 0) : all;
  const dateHeaderText = formatLongDateDakar(`${day}T12:00:00Z`);
  const query = { portee, classe: params.classe, eleve: params.eleve, date: day, tous: params.tous } as const;

  return (
    <div className="page" style={{ maxWidth: "none" }}>
      <header className="page-head no-print">
        <div>
          <h1 className="h1">Factures à date</h1>
          <p className="lead">
            La facture que l&apos;élève remet à ses parents : scolarité et transport jusqu&apos;au mois de la date choisie,
            ce qui est réglé et ce qui reste dû.
          </p>
        </div>
      </header>

      <div className="scope-bar no-print">
        <nav className="seg" aria-label="Factures pour">
          <Link className="seg-item" href={invoiceHref({ portee: "classe", date: day })} aria-current={portee === "classe" ? "page" : undefined}>
            Une classe
          </Link>
          <Link className="seg-item" href={invoiceHref({ portee: "eleve", date: day })} aria-current={portee === "eleve" ? "page" : undefined}>
            Un élève
          </Link>
        </nav>
        <InvoiceControls
          query={query}
          classes={classes}
          students={students.map((e) => ({
            id: e.id,
            firstName: e.student.firstName,
            lastName: e.student.lastName,
            className: e.classRoom.name,
            orderNumber: e.orderNumber,
          }))}
        />
      </div>

      {!target ? (
        <p className="scope-empty">
          {portee === "classe"
            ? "Choisissez une classe : une facture par élève, prête à imprimer."
            : "Cherchez un élève par son nom, son prénom ou sa classe."}
        </p>
      ) : invoices.length === 0 ? (
        <p className="scope-empty">
          {all.length === 0
            ? "Aucun élève trouvé."
            : "Tous les élèves de cette classe sont à jour à cette date : aucune facture à imprimer."}
        </p>
      ) : (
        <>
          <div className="preview-bar no-print">
            <p className="muted" style={{ margin: 0 }}>
              {invoices.length === 1
                ? "1 facture"
                : `${invoices.length} factures, une page par élève`}
              {portee === "classe" && onlyDebtors && all.length > invoices.length
                ? ` (${all.length - invoices.length} élève${all.length - invoices.length > 1 ? "s" : ""} à jour non inclus)`
                : ""}
            </p>
            <div className="actions">
              <PrintButton label={invoices.length === 1 ? "Imprimer la facture" : "Imprimer les factures"} />
            </div>
          </div>
          <div className="a4-stage print-root" style={{ overflowX: "auto", alignItems: "safe center" }}>
            {invoices.map((inv) => (
              <InvoiceSheet
                key={inv.enrollmentId}
                data={inv}
                schoolYearLabel={schoolYear.label.replace("-", "/")}
                dateHeaderText={dateHeaderText}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
