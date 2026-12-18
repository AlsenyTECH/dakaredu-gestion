import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { AccountingError, buildStudentBlock } from "./accounting";
import { formatDateSlashFR, formatLongDateDakar } from "./formatters";
import type { ReceiptSnapshotData, ScolariteSnapshotRow, TransportSnapshotLine } from "../receipts/types";

/**
 * Reçus antérieurs : sur demande (reçu papier perdu), un vrai reçu pour un versement fait avant
 * l'application, tel que la fiche Excel l'a enregistré. Série distincte « A-AAAA-NNNN », datée du
 * jour du versement, avec la situation de l'élève à ce jour-là.
 */

export type RetroReceiptType = "SCOLARITE" | "TRANSPORT";

export interface RetroAllocation {
  day: string; // AAAA-MM-JJ
  receiptType: RetroReceiptType;
  amount: number;
  label: string;
  paymentId: string;
}

export interface RetroEvent {
  day: string;
  receiptType: RetroReceiptType;
  total: number;
  labels: string[];
  paymentId: string;
}

export const RETRO_PAYMENT_METHOD_LABEL = "Paiement enregistré sur la fiche de l'école";

/** Regroupe les versements repris par jour et par type de reçu (scolarité avant transport). */
export function groupRetroEvents(allocs: RetroAllocation[]): RetroEvent[] {
  const map = new Map<string, RetroEvent>();
  for (const a of allocs) {
    const key = `${a.day}|${a.receiptType}`;
    const e = map.get(key) ?? { day: a.day, receiptType: a.receiptType, total: 0, labels: [], paymentId: a.paymentId };
    e.total += a.amount;
    if (!e.labels.includes(a.label)) e.labels.push(a.label);
    map.set(key, e);
  }
  const typeOrder = (t: RetroReceiptType) => (t === "SCOLARITE" ? 0 : 1);
  return [...map.values()].sort((x, y) => x.day.localeCompare(y.day) || typeOrder(x.receiptType) - typeOrder(y.receiptType));
}

const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const noonOf = (day: string) => new Date(`${day}T12:00:00Z`);
const slashDate = (day: string) => day.split("-").reverse().join("/");

async function repriseAllocations(db: Pick<Prisma.TransactionClient, "paymentAllocation">, enrollmentId: string) {
  const rows = await db.paymentAllocation.findMany({
    where: {
      payment: { status: "VALIDE", paymentMethod: "REPRISE_EXCEL" },
      feeSchedule: { enrollmentId },
    },
    include: { feeSchedule: { select: { category: true, periodLabel: true, sortOrder: true } } },
    orderBy: [{ effectiveDate: "asc" }, { feeSchedule: { sortOrder: "asc" } }],
  });
  return rows.map<RetroAllocation>((a) => ({
    day: dayOf(a.effectiveDate),
    receiptType: a.feeSchedule.category === "TRANSPORT" ? "TRANSPORT" : "SCOLARITE",
    amount: a.amount,
    label: a.feeSchedule.periodLabel,
    paymentId: a.paymentId,
  }));
}

/** Reçus antérieurs déjà établis pour l'élève, par « jour|type ». */
async function existingRetroReceipts(db: Pick<Prisma.TransactionClient, "receipt">, enrollmentId: string) {
  const receipts = await db.receipt.findMany({
    where: { enrollmentId, receiptNumber: { startsWith: "A-" } },
    select: { id: true, receiptNumber: true, receiptType: true, issuedAt: true },
  });
  return new Map(receipts.map((r) => [`${dayOf(r.issuedAt)}|${r.receiptType}`, r]));
}

export async function listRetroEvents(enrollmentId: string) {
  const [allocs, existing] = await Promise.all([
    repriseAllocations(prisma, enrollmentId),
    existingRetroReceipts(prisma, enrollmentId),
  ]);
  return groupRetroEvents(allocs).map((e) => {
    const r = existing.get(`${e.day}|${e.receiptType}`);
    return { ...e, receiptId: r?.id, receiptNumber: r?.receiptNumber };
  });
}

/** Prochain numéro de la série des reçus antérieurs : A-2026-0001, A-2026-0002... (jamais réutilisé). */
export async function nextRetroReceiptNumber(tx: Prisma.TransactionClient, year: number): Promise<string> {
  const periodKey = `A${year}`;
  const result = await tx.$queryRaw<{ last_number: number }[]>`
    INSERT INTO "ReceiptSequence" ("periodKey", "lastNumber")
    VALUES (${periodKey}, 1)
    ON CONFLICT ("periodKey")
    DO UPDATE SET "lastNumber" = "ReceiptSequence"."lastNumber" + 1
    RETURNING "lastNumber" AS last_number
  `;
  return `A-${year}-${String(result[0]?.last_number ?? 1).padStart(4, "0")}`;
}

/** Numéro du reçu papier, quand la fiche le donne pour ce jour (premier versement de l'élève). */
function paperReceiptFor(day: string, legacyReceiptRaw: string | null, legacyDatesRaw: string | null) {
  if (!legacyReceiptRaw?.trim() || !legacyDatesRaw) return undefined;
  const m = legacyDatesRaw.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (!m) return undefined;
  const legacyDay = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return legacyDay === day ? legacyReceiptRaw.trim() : undefined;
}

export async function establishRetroReceipt(
  tx: Prisma.TransactionClient,
  input: { enrollmentId: string; day: string; receiptType: RetroReceiptType; userId: string; userName: string }
) {
  const { enrollmentId, day, receiptType } = input;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new AccountingError("Date invalide.");
  // Un seul reçu par versement, même si l'on clique deux fois.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`retro:${enrollmentId}`}))`;
  const existing = (await existingRetroReceipts(tx, enrollmentId)).get(`${day}|${receiptType}`);
  if (existing) return tx.receipt.findUniqueOrThrow({ where: { id: existing.id } });

  const event = groupRetroEvents(await repriseAllocations(tx, enrollmentId)).find(
    (e) => e.day === day && e.receiptType === receiptType
  );
  if (!event) throw new AccountingError("Aucun versement repris de la fiche pour ce jour.", 404);

  const enrollment = await tx.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    include: {
      student: true,
      classRoom: true,
      schoolYear: true,
      feeSchedules: {
        orderBy: { sortOrder: "asc" },
        include: {
          allocations: { where: { payment: { status: "VALIDE" } }, include: { payment: { select: { paymentMethod: true } } } },
        },
      },
    },
  });

  const dayEnd = new Date(`${day}T00:00:00Z`);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
  const isToday = (d: Date) => dayOf(d) === day;
  const scheduleState = (s: (typeof enrollment.feeSchedules)[number]) => {
    const upTo = s.allocations.filter((a) => a.effectiveDate < dayEnd);
    const today = upTo
      .filter((a) => isToday(a.effectiveDate) && a.payment.paymentMethod === "REPRISE_EXCEL")
      .reduce((t, a) => t + a.amount, 0);
    const cumulative = upTo.reduce((t, a) => t + a.amount, 0);
    const last = upTo.reduce<Date | null>((m, a) => (!m || a.effectiveDate > m ? a.effectiveDate : m), null);
    return { today, cumulative, dateLabel: last ? formatDateSlashFR(last) : "" };
  };

  const receiptNumber = await nextRetroReceiptNumber(tx, Number(day.slice(0, 4)));
  const verificationToken = crypto.randomBytes(12).toString("hex");
  const paperReceiptRef = paperReceiptFor(day, enrollment.legacyReceiptRaw, enrollment.legacyDatesRaw);
  const common = {
    version: 1 as const,
    receiptNumber,
    schoolYearLabel: enrollment.schoolYear.label.replace("-", "/"),
    issuedAtIso: noonOf(day).toISOString(),
    dateHeaderText: formatLongDateDakar(noonOf(day)),
    student: buildStudentBlock(enrollment),
    paymentMethodLabel: RETRO_PAYMENT_METHOD_LABEL,
    externalRef: null,
    cashierName: input.userName,
    paidTodayAmount: event.total,
    verificationToken,
    retro: {
      establishedOnText: slashDate(dayOf(new Date())),
      paymentDateText: slashDate(day),
      ...(paperReceiptRef ? { paperReceiptRef } : {}),
    },
  };

  let snapshot: ReceiptSnapshotData;
  if (receiptType === "SCOLARITE") {
    const rows: ScolariteSnapshotRow[] = [];
    let vacationCourseRow: ReceiptSnapshotData["vacationCourseRow"] = null;
    let cumulativeTotal = 0;
    for (const s of enrollment.feeSchedules) {
      if (s.category === "TRANSPORT") continue;
      const st = scheduleState(s);
      if (s.category === "COURS_VACANCES") {
        if (st.cumulative > 0) {
          vacationCourseRow = {
            amount: st.cumulative,
            previouslyPaidAmount: st.cumulative - st.today,
            paidTodayAmount: st.today,
            dateLabel: st.dateLabel,
          };
          cumulativeTotal += st.cumulative;
        }
        continue;
      }
      rows.push({
        periodCode: s.periodCode,
        label: s.periodLabel,
        cumulativePaidAmount: st.cumulative,
        previouslyPaidAmount: st.cumulative - st.today,
        paidTodayAmount: st.today,
        dateLabel: st.dateLabel,
        isExempt: s.status === "EXONERE",
      });
      cumulativeTotal += st.cumulative;
    }
    snapshot = { ...common, receiptType: "SCOLARITE", cumulativeTotalAmount: cumulativeTotal, scolariteRows: rows, vacationCourseRow };
  } else {
    const transportLines: TransportSnapshotLine[] = enrollment.feeSchedules
      .filter((s) => s.category === "TRANSPORT")
      .map((s) => ({ s, st: scheduleState(s) }))
      .filter(({ st }) => st.today > 0)
      .map(({ s, st }) => ({
        periodCode: s.periodCode,
        designation: s.periodLabel,
        amount: st.today,
        dateLabel: formatDateSlashFR(noonOf(day)),
      }));
    snapshot = { ...common, receiptType: "TRANSPORT", cumulativeTotalAmount: event.total, transportLines };
  }

  const receipt = await tx.receipt.create({
    data: {
      paymentId: event.paymentId,
      enrollmentId,
      receiptNumber,
      receiptType,
      amount: event.total,
      issuedAt: noonOf(day),
      verificationToken,
      snapshotData: snapshot as unknown as Prisma.InputJsonValue,
      status: "ACTIF",
    },
  });
  await tx.auditLog.create({
    data: {
      userId: input.userId,
      action: "RETRO_RECEIPT_CREATED",
      entityType: "Receipt",
      entityId: receipt.id,
      details: { receiptNumber, enrollmentId, day, receiptType, amount: event.total },
    },
  });
  return receipt;
}

export interface RetroSearchRow extends RetroEvent {
  enrollmentId: string;
  firstName: string;
  lastName: string;
  className: string;
  receiptId?: string;
  receiptNumber?: string;
}

/**
 * Paiements antérieurs de tous les élèves, pour la page Reçus : recherche par nom (chaque mot dans
 * le prénom ou le nom) et par jour, du plus récent au plus ancien.
 */
export async function searchRetroEvents(opts: {
  words?: string[];
  day?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ total: number; rows: RetroSearchRow[] }> {
  const words = (opts.words ?? []).filter(Boolean);
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = opts.pageSize ?? 50;
  const dayRange = opts.day
    ? (() => {
        const start = new Date(`${opts.day}T00:00:00Z`);
        const end = new Date(start);
        end.setUTCDate(end.getUTCDate() + 1);
        return { gte: start, lt: end };
      })()
    : undefined;

  const allocs = await prisma.paymentAllocation.findMany({
    where: {
      payment: { status: "VALIDE", paymentMethod: "REPRISE_EXCEL" },
      ...(dayRange ? { effectiveDate: dayRange } : {}),
      feeSchedule: {
        enrollment: {
          AND: words.map((w) => ({
            student: {
              OR: [
                { firstName: { contains: w, mode: "insensitive" as const } },
                { lastName: { contains: w, mode: "insensitive" as const } },
              ],
            },
          })),
        },
      },
    },
    select: {
      amount: true,
      effectiveDate: true,
      paymentId: true,
      feeSchedule: {
        select: {
          category: true,
          periodLabel: true,
          sortOrder: true,
          enrollmentId: true,
          enrollment: {
            select: { student: { select: { firstName: true, lastName: true } }, classRoom: { select: { name: true } } },
          },
        },
      },
    },
    orderBy: [{ effectiveDate: "asc" }, { feeSchedule: { sortOrder: "asc" } }],
  });

  // Regroupement par élève, puis par jour et type de reçu
  const byEnrollment = new Map<string, typeof allocs>();
  for (const a of allocs) {
    const list = byEnrollment.get(a.feeSchedule.enrollmentId) ?? [];
    list.push(a);
    byEnrollment.set(a.feeSchedule.enrollmentId, list);
  }
  const existing = await prisma.receipt.findMany({
    where: { enrollmentId: { in: [...byEnrollment.keys()] }, receiptNumber: { startsWith: "A-" } },
    select: { id: true, receiptNumber: true, receiptType: true, issuedAt: true, enrollmentId: true },
  });
  const existingKey = new Map(existing.map((r) => [`${r.enrollmentId}|${dayOf(r.issuedAt)}|${r.receiptType}`, r]));

  const rows: RetroSearchRow[] = [];
  for (const [enrollmentId, list] of byEnrollment) {
    const info = list[0].feeSchedule.enrollment;
    const events = groupRetroEvents(
      list.map((a) => ({
        day: dayOf(a.effectiveDate),
        receiptType: a.feeSchedule.category === "TRANSPORT" ? "TRANSPORT" : "SCOLARITE",
        amount: a.amount,
        label: a.feeSchedule.periodLabel,
        paymentId: a.paymentId,
      }))
    );
    for (const e of events) {
      const r = existingKey.get(`${enrollmentId}|${e.day}|${e.receiptType}`);
      rows.push({
        ...e,
        enrollmentId,
        firstName: info.student.firstName,
        lastName: info.student.lastName,
        className: info.classRoom.name,
        receiptId: r?.id,
        receiptNumber: r?.receiptNumber,
      });
    }
  }
  const typeOrder = (t: RetroReceiptType) => (t === "SCOLARITE" ? 0 : 1);
  rows.sort(
    (x, y) =>
      y.day.localeCompare(x.day) ||
      `${x.lastName} ${x.firstName}`.localeCompare(`${y.lastName} ${y.firstName}`, "fr") ||
      typeOrder(x.receiptType) - typeOrder(y.receiptType)
  );
  return { total: rows.length, rows: rows.slice((page - 1) * pageSize, page * pageSize) };
}
