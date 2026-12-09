import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { FicheImport } from "@/components/fiche/fiche-import";

export const metadata: Metadata = { title: "Fiche Excel" };
export const dynamic = "force-dynamic";

export default async function FichePage() {
  const schoolYear = await getActiveSchoolYear();
  const [students, transport] = await Promise.all([
    prisma.enrollment.count({ where: { schoolYearId: schoolYear.id } }),
    prisma.enrollment.count({ where: { schoolYearId: schoolYear.id, transportZone: { not: "AUCUN" } } }),
  ]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Fiche Excel</h1>
          <p className="lead">
            La fiche de suivi, remplie automatiquement à partir des encaissements, au format habituel.
          </p>
        </div>
      </header>

      <div className="cols-2">
        <section className="panel panel-pad stack">
          <h2 className="h2">Fiche des élèves</h2>
          <p className="muted" style={{ margin: 0 }}>
            {students} élèves, frais généraux, cours de vacances et mensualités, avec la ligne FIN et la
            situation à l&apos;heure du téléchargement.
          </p>
          <a className="btn btn-primary btn-lg" href="/api/excel/export">
            Télécharger la fiche
          </a>
        </section>
        <section className="panel panel-pad stack">
          <h2 className="h2">Fiche transport</h2>
          <p className="muted" style={{ margin: 0 }}>
            {transport} élève{transport > 1 ? "s" : ""} abonné{transport > 1 ? "s" : ""} au transport, mois par mois.
          </p>
          <a className="btn btn-lg" href="/api/excel/export?kind=transport">
            Télécharger la fiche transport
          </a>
        </section>
      </div>

      <section className="section">
        <h2 className="h2">Reprendre une fiche</h2>
        <p className="muted">
          Ajoute à l&apos;application les élèves d&apos;une fiche Excel qui n&apos;y sont pas encore, avec ce
          qu&apos;ils ont déjà payé. Les élèves déjà présents ne sont pas modifiés.
        </p>
        <FicheImport />
      </section>
    </div>
  );
}
