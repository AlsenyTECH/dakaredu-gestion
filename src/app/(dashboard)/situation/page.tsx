import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { todayISO } from "@/lib/domain/dates";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { parseScope, resolveSituation } from "@/lib/domain/situation";
import { generateSituationWorkbook, situationFileName } from "@/lib/excel/export-situation";
import { workbookToPreview } from "@/lib/excel/sheet-preview";
import { ViewSwitch } from "@/components/ui/view-switch";
import { PrintButton } from "@/components/ui/print-button";
import { SheetPreview } from "@/components/print/sheet-preview";
import {
  ClassSituationSheet,
  SchoolSituationSheet,
  StudentSituationSheet,
} from "@/components/print/situation-sheet";
import { SituationScope } from "@/components/situation/situation-scope";

export const metadata: Metadata = { title: "Situation de scolarité" };
export const dynamic = "force-dynamic";

type Params = { portee?: string; classe?: string; eleve?: string; vue?: string };

function href(p: Params) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `/situation?${s}` : "/situation";
}

function longDay(day: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

const SCOPES = [
  { key: "ecole", label: "Toute l'école" },
  { key: "classe", label: "Une classe" },
  { key: "eleve", label: "Un élève" },
] as const;

export default async function SituationPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const scope = parseScope(params.portee);
  const view = params.vue === "excel" ? "excel" : "document";
  const today = todayISO();
  const schoolYear = await getActiveSchoolYear();

  const [resolved, classes, students] = await Promise.all([
    resolveSituation(params, today),
    scope === "classe"
      ? prisma.classRoom.findMany({
          where: { schoolYearId: schoolYear.id, enrollments: { some: { status: "ACTIF" } } },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    scope === "eleve"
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

  const base: Params = { portee: scope === "ecole" ? undefined : scope, classe: params.classe, eleve: params.eleve };
  const excelQuery = new URLSearchParams({ portee: scope, ...(params.classe ? { classe: params.classe } : {}), ...(params.eleve ? { eleve: params.eleve } : {}) });

  let preview = null;
  if (resolved && view === "excel") {
    const wb = await generateSituationWorkbook({ ...resolved, today });
    preview = (
      <SheetPreview sheets={workbookToPreview(wb)} fileName={situationFileName(resolved.subject, today)} />
    );
  }

  return (
    <div className="page" style={{ maxWidth: "none" }}>
      <header className="page-head no-print">
        <div>
          <h1 className="h1">Situation de scolarité</h1>
          <p className="lead">
            Au {longDay(today)} : frais généraux et mensualités, ce qui est versé et ce qui reste.
          </p>
        </div>
      </header>

      <div className="scope-bar no-print">
        <nav className="seg" aria-label="Portée de la situation">
          {SCOPES.map((s) => (
            <Link
              key={s.key}
              className="seg-item"
              href={href({ portee: s.key === "ecole" ? undefined : s.key, vue: params.vue })}
              aria-current={scope === s.key ? "page" : undefined}
            >
              {s.label}
            </Link>
          ))}
        </nav>
        <SituationScope
          scope={scope}
          classes={classes}
          classId={params.classe ?? null}
          students={students.map((e) => ({
            id: e.id,
            firstName: e.student.firstName,
            lastName: e.student.lastName,
            className: e.classRoom.name,
            orderNumber: e.orderNumber,
          }))}
          studentId={params.eleve ?? null}
        />
      </div>

      {!resolved ? (
        <p className="scope-empty">
          {scope === "classe"
            ? "Choisissez une classe pour voir sa situation."
            : "Cherchez un élève par son nom, son prénom ou sa classe."}
        </p>
      ) : (
        <>
          <div className="preview-bar no-print">
            <ViewSwitch
              label="Aperçu"
              items={[
                { href: href({ ...base, vue: undefined }), label: "Aperçu à imprimer", active: view === "document" },
                { href: href({ ...base, vue: "excel" }), label: "Aperçu du fichier Excel", active: view === "excel" },
              ]}
            />
            <div className="actions">
              {view === "document" ? (
                <PrintButton label="Imprimer la situation" />
              ) : (
                <a className="btn btn-primary btn-lg" href={`/api/situation/excel?${excelQuery.toString()}`}>
                  Télécharger le fichier Excel
                </a>
              )}
            </div>
          </div>

          {view === "excel" ? (
            preview
          ) : (
            <div className="a4-stage print-root" style={{ overflowX: "auto", alignItems: "safe center" }}>
              {resolved.kind === "eleve" && <StudentSituationSheet situation={resolved.situation} today={today} />}
              {resolved.kind === "classe" && <ClassSituationSheet situation={resolved.situation} today={today} />}
              {resolved.kind === "ecole" && <SchoolSituationSheet situation={resolved.situation} today={today} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
