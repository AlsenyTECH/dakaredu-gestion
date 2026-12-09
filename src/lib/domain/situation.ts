import { prisma } from "@/lib/prisma";
import { TEN_MONTH_PERIODS, FRAIS_GENERAUX_PERIOD } from "./constants";
import { currentPeriodCode } from "./periods";
import { getActiveSchoolYear } from "./queries";

/**
 * Situation de scolarité : frais généraux + 10 mensualités (le transport et les cours
 * de vacances ont leur propre suivi). Une ligne est « échue » si son mois est arrivé ;
 * les arriérés sont ce qui reste à payer sur les lignes échues.
 */

export type LineStatus = "NON_PAYE" | "PARTIEL" | "SOLDE" | "EXONERE" | "NON_APPLICABLE";

export interface SituationLine {
  code: string;
  label: string;
  /** Libellé court pour les tableaux de classe (« Oct. »). */
  shortLabel: string;
  expected: number;
  paid: number;
  remaining: number;
  status: LineStatus;
  due: boolean;
  lastPaymentDate: Date | null;
}

export interface SituationTotals {
  expected: number;
  paid: number;
  remaining: number;
  /** Ce qui devait être payé à la date de la situation. */
  dueExpected: number;
  /** Reste à payer sur les lignes échues. */
  arrears: number;
}

export interface StudentSituation {
  enrollmentId: string;
  firstName: string;
  lastName: string;
  className: string;
  classRoomId: string;
  schoolYearLabel: string;
  lines: SituationLine[];
  totals: SituationTotals;
  payments: { receiptNumber: string; date: Date; amount: number }[];
}

export interface ClassStudentRow {
  enrollmentId: string;
  firstName: string;
  lastName: string;
  lines: SituationLine[];
  totals: SituationTotals;
}

export interface ClassSituation {
  classRoomId: string;
  className: string;
  schoolYearLabel: string;
  students: ClassStudentRow[];
  totals: SituationTotals;
  lateCount: number;
}

export interface SchoolClassRow {
  classRoomId: string;
  className: string;
  effectif: number;
  lateCount: number;
  totals: SituationTotals;
}

export interface SchoolSituation {
  schoolYearLabel: string;
  classes: SchoolClassRow[];
  effectif: number;
  lateCount: number;
  totals: SituationTotals;
}

interface ScheduleRow {
  category: string;
  periodCode: string;
  expectedAmount: number;
  paidAmount: number;
  status: string;
  lastPaymentDate: Date | null;
}

/** Les 11 lignes de scolarité dans l'ordre de la fiche : frais généraux puis juillet à juin. */
const ORDER = [
  { code: FRAIS_GENERAUX_PERIOD.periodCode, category: "FRAIS_GENERAUX", label: "Frais généraux", shortLabel: "F. gén." },
  ...TEN_MONTH_PERIODS.map((p) => ({
    code: p.periodCode,
    category: "SCOLARITE",
    label: p.receiptTuitionLabel.replace(/^Scolarité\s+/, ""),
    shortLabel: p.shortLabel,
  })),
];

export const SITUATION_COLUMNS = ORDER.map(({ code, label, shortLabel }) => ({ code, label, shortLabel }));

const EXEMPT = new Set(["EXONERE", "NON_APPLICABLE"]);

export function buildSituationLines(schedules: ScheduleRow[], currentPeriod: string): SituationLine[] {
  return ORDER.map((o) => {
    const s = schedules.find((x) => x.category === o.category && x.periodCode === o.code);
    const status = (s?.status ?? "NON_APPLICABLE") as LineStatus;
    const exempt = EXEMPT.has(status);
    const expected = exempt ? 0 : (s?.expectedAmount ?? 0);
    const paid = s?.paidAmount ?? 0;
    return {
      code: o.code,
      label: o.label,
      shortLabel: o.shortLabel,
      expected,
      paid,
      remaining: Math.max(0, expected - paid),
      status,
      due: o.category === "FRAIS_GENERAUX" || o.code <= currentPeriod,
      lastPaymentDate: s?.lastPaymentDate ?? null,
    };
  });
}

export function emptyTotals(): SituationTotals {
  return { expected: 0, paid: 0, remaining: 0, dueExpected: 0, arrears: 0 };
}

export function addTotals(a: SituationTotals, b: SituationTotals): SituationTotals {
  return {
    expected: a.expected + b.expected,
    paid: a.paid + b.paid,
    remaining: a.remaining + b.remaining,
    dueExpected: a.dueExpected + b.dueExpected,
    arrears: a.arrears + b.arrears,
  };
}

export function summarizeLines(lines: SituationLine[]): SituationTotals {
  const t = emptyTotals();
  for (const l of lines) {
    t.expected += l.expected;
    t.paid += l.paid;
    t.remaining += l.remaining;
    if (l.due) {
      t.dueExpected += l.expected;
      t.arrears += l.remaining;
    }
  }
  return t;
}

function periodOf(today: string) {
  return currentPeriodCode(new Date(`${today}T12:00:00Z`));
}

const SCHEDULE_SELECT = {
  category: true,
  periodCode: true,
  expectedAmount: true,
  paidAmount: true,
  status: true,
  lastPaymentDate: true,
} as const;

const TUITION_CATEGORIES = { in: ["FRAIS_GENERAUX", "SCOLARITE"] as ("FRAIS_GENERAUX" | "SCOLARITE")[] };

export async function getStudentSituation(enrollmentId: string, today: string): Promise<StudentSituation | null> {
  const e = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      student: { select: { firstName: true, lastName: true } },
      classRoom: { select: { id: true, name: true } },
      schoolYear: { select: { label: true } },
      feeSchedules: { where: { category: TUITION_CATEGORIES }, select: SCHEDULE_SELECT },
      receipts: {
        where: { receiptType: "SCOLARITE", status: "ACTIF" },
        select: { receiptNumber: true, amount: true, payment: { select: { paymentDate: true } } },
        orderBy: { issuedAt: "asc" },
      },
    },
  });
  if (!e) return null;
  const lines = buildSituationLines(e.feeSchedules, periodOf(today));
  return {
    enrollmentId: e.id,
    firstName: e.student.firstName,
    lastName: e.student.lastName,
    className: e.classRoom.name,
    classRoomId: e.classRoom.id,
    schoolYearLabel: e.schoolYear.label,
    lines,
    totals: summarizeLines(lines),
    payments: e.receipts.map((r) => ({ receiptNumber: r.receiptNumber, date: r.payment.paymentDate, amount: r.amount })),
  };
}

export async function getClassSituation(classRoomId: string, today: string): Promise<ClassSituation | null> {
  const c = await prisma.classRoom.findUnique({
    where: { id: classRoomId },
    include: {
      schoolYear: { select: { label: true } },
      enrollments: {
        where: { status: "ACTIF" },
        select: {
          id: true,
          student: { select: { firstName: true, lastName: true } },
          feeSchedules: { where: { category: TUITION_CATEGORIES }, select: SCHEDULE_SELECT },
        },
        orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
      },
    },
  });
  if (!c) return null;
  const period = periodOf(today);
  const students = c.enrollments.map((e) => {
    const lines = buildSituationLines(e.feeSchedules, period);
    return {
      enrollmentId: e.id,
      firstName: e.student.firstName,
      lastName: e.student.lastName,
      lines,
      totals: summarizeLines(lines),
    };
  });
  return {
    classRoomId: c.id,
    className: c.name,
    schoolYearLabel: c.schoolYear.label,
    students,
    totals: students.reduce((t, s) => addTotals(t, s.totals), emptyTotals()),
    lateCount: students.filter((s) => s.totals.arrears > 0).length,
  };
}

export async function getSchoolSituation(today: string): Promise<SchoolSituation> {
  const schoolYear = await getActiveSchoolYear();
  const period = periodOf(today);
  const classes = await prisma.classRoom.findMany({
    where: { schoolYearId: schoolYear.id },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      enrollments: {
        where: { status: "ACTIF" },
        select: { feeSchedules: { where: { category: TUITION_CATEGORIES }, select: SCHEDULE_SELECT } },
      },
    },
  });
  const rows: SchoolClassRow[] = classes
    .filter((c) => c.enrollments.length > 0)
    .map((c) => {
      const perStudent = c.enrollments.map((e) => summarizeLines(buildSituationLines(e.feeSchedules, period)));
      return {
        classRoomId: c.id,
        className: c.name,
        effectif: perStudent.length,
        lateCount: perStudent.filter((t) => t.arrears > 0).length,
        totals: perStudent.reduce(addTotals, emptyTotals()),
      };
    });
  return {
    schoolYearLabel: schoolYear.label,
    classes: rows,
    effectif: rows.reduce((n, r) => n + r.effectif, 0),
    lateCount: rows.reduce((n, r) => n + r.lateCount, 0),
    totals: rows.reduce((t, r) => addTotals(t, r.totals), emptyTotals()),
  };
}

export type SituationScope = "ecole" | "classe" | "eleve";

export type ResolvedSituation =
  | { kind: "eleve"; situation: StudentSituation; subject: string }
  | { kind: "classe"; situation: ClassSituation; subject: string }
  | { kind: "ecole"; situation: SchoolSituation; subject: string };

export function parseScope(value: string | null | undefined): SituationScope {
  return value === "classe" || value === "eleve" ? value : "ecole";
}

/** Situation demandée par les paramètres de la page ou du téléchargement ; null s'il manque l'élève ou la classe. */
export async function resolveSituation(
  params: { portee?: string | null; classe?: string | null; eleve?: string | null },
  today: string
): Promise<ResolvedSituation | null> {
  const scope = parseScope(params.portee);
  if (scope === "eleve") {
    if (!params.eleve) return null;
    const s = await getStudentSituation(params.eleve, today);
    return s ? { kind: "eleve", situation: s, subject: `${s.lastName} ${s.firstName}` } : null;
  }
  if (scope === "classe") {
    if (!params.classe) return null;
    const c = await getClassSituation(params.classe, today);
    return c ? { kind: "classe", situation: c, subject: `Classe ${c.className}` } : null;
  }
  return { kind: "ecole", situation: await getSchoolSituation(today), subject: "ECOLE" };
}
