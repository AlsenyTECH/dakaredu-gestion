import type { Metadata } from "next";
import Link from "next/link";
import { LiveSearchForm } from "@/components/ui/live-search-form";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { TEN_MONTH_PERIODS } from "@/lib/domain/constants";
import { formatAmountPlain } from "@/lib/domain/formatters";

export const metadata: Metadata = { title: "Élèves" };
export const dynamic = "force-dynamic";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; classe?: string; impayes?: string }>;
}) {
  const sp = await searchParams;
  const schoolYear = await getActiveSchoolYear();
  const q = (sp.q ?? "").trim();
  const classe = (sp.classe ?? "").trim();
  const impayes = TEN_MONTH_PERIODS.some((p) => p.periodCode === sp.impayes) ? sp.impayes! : "";

  const classes = await prisma.classRoom.findMany({
    where: { schoolYearId: schoolYear.id },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const classId = classes.find((c) => c.name === classe)?.id;

  const where: Prisma.EnrollmentWhereInput = { schoolYearId: schoolYear.id };
  const and: Prisma.EnrollmentWhereInput[] = [];
  if (classe) and.push({ classRoom: { name: classe } });
  if (impayes)
    and.push({
      feeSchedules: {
        some: { category: "SCOLARITE", periodCode: impayes, status: { in: ["NON_PAYE", "PARTIEL"] } },
      },
    });
  for (const w of q.split(/\s+/).filter(Boolean)) {
    and.push({
      OR: [
        { student: { firstName: { contains: w, mode: "insensitive" } } },
        { student: { lastName: { contains: w, mode: "insensitive" } } },
      ],
    });
  }
  if (and.length) where.AND = and;

  const rows = await prisma.enrollment.findMany({
    where,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      transportZone: true,
      student: { select: { firstName: true, lastName: true } },
      classRoom: { select: { name: true } },
      feeSchedules: {
        select: { category: true, expectedAmount: true, paidAmount: true, status: true },
      },
    },
    orderBy: [{ orderNumber: "asc" }, { student: { lastName: "asc" } }],
  });

  const impayesLabel = TEN_MONTH_PERIODS.find((p) => p.periodCode === impayes)?.receiptTuitionLabel;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Élèves</h1>
          <p className="lead">
            {impayesLabel ? `${impayesLabel} non soldée` : `${rows.length} élève${rows.length > 1 ? "s" : ""} inscrits cette année`}
          </p>
        </div>
        <div className="actions">
          {classId && (
            <Link className="btn" href={`/situation?portee=classe&classe=${classId}`}>
              Situation de la classe
            </Link>
          )}
          <Link className="btn" href="/eleves/nouveau">
            Ajouter un élève
          </Link>
        </div>
      </header>

      <LiveSearchForm style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr) auto", gap: "0.75rem", alignItems: "end", marginBottom: "1.25rem" }}>
        <label className="field">
          <span>Nom ou prénom</span>
          <input className="input" type="search" name="q" defaultValue={q} autoComplete="off" placeholder="2 lettres suffisent" />
        </label>
        <label className="field">
          <span>Classe</span>
          <select className="select" name="classe" defaultValue={classe}>
            <option value="">Toutes les classes</option>
            {classes.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {impayes && <input type="hidden" name="impayes" value={impayes} />}
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button className="btn btn-primary" type="submit">
            Rechercher
          </button>
          {(q || classe || impayes) && (
            <Link className="btn btn-quiet" href="/eleves">
              Effacer
            </Link>
          )}
        </div>
      </LiveSearchForm>

      {rows.length === 0 ? (
        <div className="panel empty">Aucun élève ne correspond à cette recherche.</div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="r">N°</th>
                <th>Élève</th>
                <th>Classe</th>
                <th className="r">Mois réglés</th>
                <th className="r">Reste scolarité</th>
                <th>Transport</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const tuition = e.feeSchedules.filter((s) => s.category === "SCOLARITE");
                const counted = tuition.filter((s) => s.status !== "EXONERE" && s.status !== "NON_APPLICABLE");
                const settled = counted.filter((s) => s.status === "SOLDE").length;
                const rest = e.feeSchedules
                  .filter((s) => s.category === "SCOLARITE" || s.category === "FRAIS_GENERAUX")
                  .reduce((sum, s) => sum + Math.max(0, s.expectedAmount - s.paidAmount), 0);
                return (
                  <tr key={e.id}>
                    <td className="r num muted">{e.orderNumber ?? ""}</td>
                    <td>
                      <Link className="row-link" href={`/eleves/${e.id}`}>
                        {e.student.firstName} {e.student.lastName}
                      </Link>
                      {e.status !== "ACTIF" && <span className="st st-neutral" style={{ marginLeft: "0.5rem" }}>{e.status === "ABANDON" ? "Abandon" : "Parti"}</span>}
                    </td>
                    <td>{e.classRoom.name}</td>
                    <td className="r num">
                      {settled}/{counted.length}
                    </td>
                    <td className="r num">{rest > 0 ? formatAmountPlain(rest) : <span className="muted">0</span>}</td>
                    <td>{e.transportZone !== "AUCUN" ? <span className="st st-accent">Abonné</span> : ""}</td>
                    <td className="r">
                      <Link className="btn btn-sm" href={`/caisse?eleve=${e.id}`}>
                        Encaisser
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
