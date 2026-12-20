import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { todayISO } from "@/lib/domain/dates";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { parseScope, resolveSituation } from "@/lib/domain/situation";
import {
  generateSituationWorkbook,
  generateUnpaidWorkbook,
  situationFileName,
  unpaidFileName,
} from "@/lib/excel/export-situation";
import { getUnpaidReport } from "@/lib/domain/unpaid";
import { LiveSearchForm } from "@/components/ui/live-search-form";
import { workbookToPreview } from "@/lib/excel/sheet-preview";
import { ViewSwitch } from "@/components/ui/view-switch";
import { PrintButton } from "@/components/ui/print-button";
import { SheetPreview } from "@/components/print/sheet-preview";
import {
  ClassSituationSheet,
  SchoolSituationSheet,
  StudentSituationSheet,
  UnpaidSheet,
} from "@/components/print/situation-sheet";
import { SituationScope } from "@/components/situation/situation-scope";

export const metadata: Metadata = { title: "Situation de scolarité" };
export const dynamic = "force-dynamic";

type Params = { portee?: string; classe?: string; eleve?: string; vue?: string; date?: string };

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
  { key: "impayes", label: "Impayés" },
] as const;

export default async function SituationPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  if (params.portee === "impayes") return <UnpaidView params={params} />;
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
              aria-current={s.key !== "impayes" && scope === s.key ? "page" : undefined}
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

/** Onglet « Impayés » : élèves qui doivent à la date choisie (frais généraux et mensualités, sans le transport). */
async function UnpaidView({ params }: { params: Params }) {
  const today = todayISO();
  const day = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && params.date <= today ? params.date : today;
  const view = params.vue === "excel" ? "excel" : "document";
  const schoolYear = await getActiveSchoolYear();
  const classes = await prisma.classRoom.findMany({
    where: { schoolYearId: schoolYear.id, enrollments: { some: { status: "ACTIF" } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const classId = classes.some((c) => c.id === params.classe) ? params.classe! : "";
  const report = await getUnpaidReport({ day, classRoomId: classId || null });
  const oneClass = Boolean(classId);
  const subject = oneClass ? `Classe ${report.classes[0]?.className ?? ""}` : "ECOLE";
  const q = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams({ portee: "impayes" });
    if (day !== today) u.set("date", day);
    if (classId) u.set("classe", classId);
    for (const [k, v] of Object.entries(extra)) if (v) u.set(k, v);
    return u.toString();
  };

  return (
    <div className="page" style={{ maxWidth: "none" }}>
      <header className="page-head no-print">
        <div>
          <h1 className="h1">Situation de scolarité</h1>
          <p className="lead">
            Impayés au {longDay(day)} : {report.count} élève{report.count > 1 ? "s" : ""} en retard,{" "}
            <span className="strong num">{report.total.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} F</span>{" "}
            dus (frais généraux et mensualités, sans le transport).
          </p>
        </div>
      </header>

      <div className="scope-bar no-print">
        <nav className="seg" aria-label="Portée de la situation">
          {SCOPES.map((s) => (
            <Link
              key={s.key}
              className="seg-item"
              href={s.key === "impayes" ? `/situation?portee=impayes` : href({ portee: s.key === "ecole" ? undefined : s.key })}
              aria-current={s.key === "impayes" ? "page" : undefined}
            >
              {s.label}
            </Link>
          ))}
        </nav>
        <LiveSearchForm style={{ display: "flex", gap: "0.75rem", alignItems: "end", flexWrap: "wrap" }}>
          <input type="hidden" name="portee" value="impayes" />
          {view === "excel" && <input type="hidden" name="vue" value="excel" />}
          <label className="field">
            <span>À la date du</span>
            <input className="input" type="date" name="date" defaultValue={day} max={today} />
          </label>
          <label className="field">
            <span>Classe</span>
            <select className="select" name="classe" defaultValue={classId}>
              <option value="">Toute l&apos;école</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </LiveSearchForm>
      </div>

      <div className="preview-bar no-print">
        <ViewSwitch
          label="Aperçu"
          items={[
            { href: `/situation?${q({})}`, label: "Aperçu à imprimer", active: view === "document" },
            { href: `/situation?${q({ vue: "excel" })}`, label: "Aperçu du fichier Excel", active: view === "excel" },
          ]}
        />
        <div className="actions">
          {view === "document" ? (
            <PrintButton label="Imprimer les impayés" />
          ) : (
            <a className="btn btn-primary btn-lg" href={`/api/situation/excel?${q({ date: day })}`}>
              Télécharger le fichier Excel
            </a>
          )}
        </div>
      </div>

      {view === "excel" ? (
        <SheetPreview
          sheets={workbookToPreview(await generateUnpaidWorkbook(report, oneClass))}
          fileName={unpaidFileName(subject, day)}
        />
      ) : (
        <div className="a4-stage print-root" style={{ overflowX: "auto", alignItems: "safe center" }}>
          <UnpaidSheet report={report} oneClass={oneClass} />
        </div>
      )}
    </div>
  );
}
