import { prisma } from "../prisma";
import { formatAmountPlain } from "./formatters";
import { getActiveSchoolYear } from "./queries";
import { SITUATION_COLUMNS } from "./situation";

/**
 * Impayés à une date : frais généraux et mensualités (sans le transport ni les cours de vacances).
 * Un mois est dû dès le 1er du mois ; un règlement n'est compté que s'il est daté au plus tard ce jour-là.
 */

export interface UnpaidScheduleInput {
  category: "FRAIS_GENERAUX" | "COURS_VACANCES" | "SCOLARITE" | "TRANSPORT";
  periodCode: string;
  expectedAmount: number;
  status: string;
  allocations: { amount: number; effectiveDate: Date; paymentStatus: string }[];
}

export interface UnpaidItem {
  code: string;
  /** « F. gén. », « Oct. »… */
  shortLabel: string;
  due: number;
  /** Une partie a déjà été réglée. */
  partial: boolean;
}

export interface UnpaidStudent {
  enrollmentId: string;
  orderNumber: number | null;
  firstName: string;
  lastName: string;
  items: UnpaidItem[];
  total: number;
}

export interface UnpaidClass {
  classRoomId: string;
  className: string;
  effectif: number;
  students: UnpaidStudent[];
  total: number;
}

export interface UnpaidReport {
  day: string;
  schoolYearLabel: string;
  classes: UnpaidClass[];
  /** Élèves en retard */
  count: number;
  /** Élèves inscrits dans les classes du rapport */
  effectif: number;
  total: number;
}

/** « Juil., Oct. (20 000), Nov. » : le montant entre parenthèses pour un mois en partie réglé. */
export function unpaidMonthsText(items: UnpaidItem[]): string {
  return items.map((i) => (i.partial ? `${i.shortLabel} (${formatAmountPlain(i.due)})` : i.shortLabel)).join(", ");
}

const COLUMN_INDEX = new Map(SITUATION_COLUMNS.map((c, i) => [c.code, i]));

export function computeUnpaid(schedules: UnpaidScheduleInput[], day: string): { items: UnpaidItem[]; total: number } {
  const month = day.slice(0, 7);
  const items: UnpaidItem[] = [];
  for (const s of schedules) {
    if (s.category !== "FRAIS_GENERAUX" && s.category !== "SCOLARITE") continue;
    if (s.category === "SCOLARITE" && s.periodCode > month) continue;
    const column = SITUATION_COLUMNS[COLUMN_INDEX.get(s.periodCode) ?? -1];
    if (!column) continue;
    const paid = s.allocations
      .filter((a) => a.paymentStatus === "VALIDE" && a.effectiveDate.toISOString().slice(0, 10) <= day)
      .reduce((t, a) => t + a.amount, 0);
    if ((s.status === "EXONERE" || s.status === "NON_APPLICABLE") && paid === 0) continue;
    const due = Math.max(0, s.expectedAmount - paid);
    if (due > 0) items.push({ code: s.periodCode, shortLabel: column.shortLabel, due, partial: paid > 0 });
  }
  items.sort((a, b) => (COLUMN_INDEX.get(a.code) ?? 0) - (COLUMN_INDEX.get(b.code) ?? 0));
  return { items, total: items.reduce((t, i) => t + i.due, 0) };
}

export async function getUnpaidReport(opts: { day: string; classRoomId?: string | null }): Promise<UnpaidReport> {
  const schoolYear = await getActiveSchoolYear();
  const enrollments = await prisma.enrollment.findMany({
    where: {
      schoolYearId: schoolYear.id,
      status: "ACTIF",
      ...(opts.classRoomId ? { classRoomId: opts.classRoomId } : {}),
    },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
    select: {
      id: true,
      orderNumber: true,
      student: { select: { firstName: true, lastName: true } },
      classRoom: { select: { id: true, name: true, sortOrder: true } },
      feeSchedules: {
        where: { category: { in: ["FRAIS_GENERAUX", "SCOLARITE"] } },
        select: {
          category: true,
          periodCode: true,
          expectedAmount: true,
          status: true,
          allocations: { select: { amount: true, effectiveDate: true, payment: { select: { status: true } } } },
        },
      },
    },
  });

  const byClass = new Map<string, UnpaidClass & { sortOrder: number }>();
  for (const e of enrollments) {
    const c =
      byClass.get(e.classRoom.id) ??
      { classRoomId: e.classRoom.id, className: e.classRoom.name, sortOrder: e.classRoom.sortOrder, effectif: 0, students: [], total: 0 };
    c.effectif += 1;
    const { items, total } = computeUnpaid(
      e.feeSchedules.map((f) => ({
        ...f,
        allocations: f.allocations.map((a) => ({ amount: a.amount, effectiveDate: a.effectiveDate, paymentStatus: a.payment.status })),
      })),
      opts.day
    );
    if (total > 0) {
      c.students.push({
        enrollmentId: e.id,
        orderNumber: e.orderNumber,
        firstName: e.student.firstName,
        lastName: e.student.lastName,
        items,
        total,
      });
      c.total += total;
    }
    byClass.set(e.classRoom.id, c);
  }
  const classes = [...byClass.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.className.localeCompare(b.className, "fr"))
    .map((c) => ({ classRoomId: c.classRoomId, className: c.className, effectif: c.effectif, students: c.students, total: c.total }));
  return {
    day: opts.day,
    schoolYearLabel: schoolYear.label,
    classes,
    count: classes.reduce((n, c) => n + c.students.length, 0),
    effectif: classes.reduce((n, c) => n + c.effectif, 0),
    total: classes.reduce((t, c) => t + c.total, 0),
  };
}
