import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { NewStudentForm } from "@/components/students/new-student-form";

export const metadata: Metadata = { title: "Ajouter un élève" };
export const dynamic = "force-dynamic";

export default async function NewStudentPage() {
  const schoolYear = await getActiveSchoolYear();
  const classes = await prisma.classRoom.findMany({
    where: { schoolYearId: schoolYear.id },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { feeTier: { select: { registrationFee: true, monthlyTuition: true } } },
  });
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="small" style={{ margin: 0 }}>
            <Link className="link" href="/eleves">
              Élèves
            </Link>
          </p>
          <h1 className="h1">Ajouter un élève</h1>
          <p className="lead">
            Pour un élève absent de la fiche (nouvel arrivant, ancien élève qui règle un arriéré).
          </p>
        </div>
      </header>
      <NewStudentForm
        classes={classes.map((c) => ({
          id: c.id,
          name: c.name,
          registrationFee: c.feeTier.registrationFee,
          monthlyTuition: c.feeTier.monthlyTuition,
        }))}
      />
    </div>
  );
}
