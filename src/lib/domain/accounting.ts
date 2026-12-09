import crypto from "node:crypto";
import type {
  FeeCategory,
  FeeStatus,
  PaymentMethod,
  Prisma,
  ReceiptType,
} from "@prisma/client";
import {
  COURS_VACANCES_PERIOD,
  FRAIS_GENERAUX_PERIOD,
  PAYMENT_METHOD_LABELS,
  TEN_MONTH_PERIODS,
  TRANSPORT_ZONE_INFO,
} from "./constants";
import {
  formatDateFR,
  formatDateSlashFR,
  formatLongDateDakar,
} from "./formatters";
import type {
  ReceiptSnapshotData,
  ScolariteSnapshotRow,
  TransportSnapshotLine,
} from "../receipts/types";

export function computeFeeStatus(
  expectedAmount: number,
  paidAmount: number,
  currentStatus?: FeeStatus
): FeeStatus {
  if (currentStatus === "NON_APPLICABLE" && paidAmount === 0) {
    return "NON_APPLICABLE";
  }
  if (currentStatus === "EXONERE" && paidAmount === 0) {
    return "EXONERE";
  }
  if (expectedAmount <= 0 && paidAmount <= 0) {
    return "EXONERE";
  }
  if (paidAmount >= expectedAmount) {
    return "SOLDE";
  }
  if (paidAmount > 0) {
    return "PARTIEL";
  }
  return "NON_PAYE";
}

export interface InitialScheduleInput {
  enrollmentId: string;
  registrationFee: number;
  monthlyTuition: number;
  vacationCourseFee: number;
  includeVacationCourse?: boolean;
  isFreeTuition?: boolean;
  transportMonthlyFee: number;
  activeTransportPeriodCodes?: string[];
}

export function buildInitialSchedulesData(
  input: InitialScheduleInput
): Prisma.FeeScheduleCreateManyInput[] {
  const rows: Prisma.FeeScheduleCreateManyInput[] = [];
  const regExpected = input.isFreeTuition ? 0 : Math.max(0, input.registrationFee);
  const tuitionExpected = input.isFreeTuition ? 0 : Math.max(0, input.monthlyTuition);

  rows.push({
    enrollmentId: input.enrollmentId,
    category: "FRAIS_GENERAUX",
    periodCode: FRAIS_GENERAUX_PERIOD.periodCode,
    periodLabel: FRAIS_GENERAUX_PERIOD.label,
    sortOrder: FRAIS_GENERAUX_PERIOD.sortOrder,
    expectedAmount: regExpected,
    paidAmount: 0,
    status: regExpected === 0 ? "EXONERE" : "NON_PAYE",
  });

  rows.push({
    enrollmentId: input.enrollmentId,
    category: "COURS_VACANCES",
    periodCode: COURS_VACANCES_PERIOD.periodCode,
    periodLabel: COURS_VACANCES_PERIOD.label,
    sortOrder: COURS_VACANCES_PERIOD.sortOrder,
    expectedAmount: input.includeVacationCourse ? input.vacationCourseFee : 0,
    paidAmount: 0,
    status: input.includeVacationCourse ? "NON_PAYE" : "NON_APPLICABLE",
  });

  const defaultTransportSet = new Set(
    input.activeTransportPeriodCodes ??
      (input.transportMonthlyFee > 0
        ? TEN_MONTH_PERIODS.filter((p) => p.periodCode !== "2026-07").map(
            (p) => p.periodCode
          )
        : [])
  );

  for (const period of TEN_MONTH_PERIODS) {
    rows.push({
      enrollmentId: input.enrollmentId,
      category: "SCOLARITE",
      periodCode: period.periodCode,
      periodLabel: period.receiptTuitionLabel,
      sortOrder: period.sortOrder,
      expectedAmount: tuitionExpected,
      paidAmount: 0,
      status: tuitionExpected === 0 ? "EXONERE" : "NON_PAYE",
    });

    const isTransportActive =
      input.transportMonthlyFee > 0 && defaultTransportSet.has(period.periodCode);
    rows.push({
      enrollmentId: input.enrollmentId,
      category: "TRANSPORT",
      periodCode: period.periodCode,
      periodLabel: period.receiptTransportLabel,
      sortOrder: period.sortOrder,
      expectedAmount: isTransportActive ? input.transportMonthlyFee : 0,
      paidAmount: 0,
      status: isTransportActive ? "NON_PAYE" : "NON_APPLICABLE",
    });
  }

  return rows;
}

/**
 * Génère de façon atomique le prochain numéro officiel à 10 chiffres (AAAAMMNNNN).
 * Ex: 2026120001, 2026120002, ...
 */
export async function nextOfficialReceiptNumber(
  tx: Prisma.TransactionClient,
  date: Date
): Promise<string> {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const periodKey = `${year}${month}`;

  const result = await tx.$queryRaw<{ last_number: number }[]>`
    INSERT INTO "ReceiptSequence" ("periodKey", "lastNumber")
    VALUES (${periodKey}, 1)
    ON CONFLICT ("periodKey")
    DO UPDATE SET "lastNumber" = "ReceiptSequence"."lastNumber" + 1
    RETURNING "lastNumber" AS last_number
  `;

  const seq = result[0]?.last_number ?? 1;
  return `${periodKey}${String(seq).padStart(4, "0")}`;
}

export interface AllocationRequestItem {
  feeScheduleId: string;
  amount: number;
}

export interface CreatePaymentInput {
  schoolYearId: string;
  cashierId: string;
  cashierName: string;
  paymentMethod: PaymentMethod;
  externalRef?: string | null;
  paymentDate: Date;
  notes?: string | null;
  idempotencyKey?: string | null;
  allocations: AllocationRequestItem[];
}

export class AccountingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "AccountingError";
    this.status = status;
  }
}

export function mapFeeCategoryToReceiptType(category: FeeCategory): ReceiptType {
  return category === "TRANSPORT" ? "TRANSPORT" : "SCOLARITE";
}

export async function recordPaymentWithSeparatedReceipts(
  tx: Prisma.TransactionClient,
  input: CreatePaymentInput
) {
  if (input.idempotencyKey) {
    const existing = await tx.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { receipts: true, allocations: true },
    });
    if (existing) {
      return existing;
    }
  }

  if (!input.allocations.length) {
    throw new AccountingError("Veuillez sélectionner au moins une prestation à régler.");
  }

  // Fusionner d'éventuelles lignes dupliquées sur le même feeScheduleId
  const mergedMap = new Map<string, number>();
  for (const item of input.allocations) {
    if (!Number.isInteger(item.amount) || item.amount <= 0) {
      throw new AccountingError("Chaque montant versé doit être un entier positif en F CFA.");
    }
    mergedMap.set(item.feeScheduleId, (mergedMap.get(item.feeScheduleId) ?? 0) + item.amount);
  }

  const scheduleIds = Array.from(mergedMap.keys());
  const schedules = await tx.feeSchedule.findMany({
    where: { id: { in: scheduleIds } },
    include: {
      enrollment: {
        include: {
          schoolYear: true,
          student: true,
          classRoom: true,
        },
      },
    },
  });

  if (schedules.length !== scheduleIds.length) {
    throw new AccountingError("Certaines échéances sélectionnées sont introuvables.", 404);
  }

  let totalAmount = 0;
  let primaryFamilyId: string | null = null;

  for (const sched of schedules) {
    if (sched.enrollment.schoolYearId !== input.schoolYearId) {
      throw new AccountingError("Les échéances ne correspondent pas à l'année scolaire active.");
    }
    if (sched.status === "NON_APPLICABLE") {
      throw new AccountingError(
        `La ligne "${sched.periodLabel}" n'est pas activée pour ${sched.enrollment.student.firstName} ${sched.enrollment.student.lastName}.`
      );
    }
    const addAmount = mergedMap.get(sched.id)!;
    const remaining = sched.expectedAmount - sched.paidAmount;
    if (addAmount > remaining) {
      throw new AccountingError(
        `Le montant saisi (${addAmount} F CFA) dépasse le reliquat (${remaining} F CFA) pour "${sched.periodLabel}".`
      );
    }
    totalAmount += addAmount;
    if (!primaryFamilyId && sched.enrollment.student.familyId) {
      primaryFamilyId = sched.enrollment.student.familyId;
    }
  }

  const payment = await tx.payment.create({
    data: {
      schoolYearId: input.schoolYearId,
      familyId: primaryFamilyId,
      cashierId: input.cashierId,
      totalAmount,
      paymentMethod: input.paymentMethod,
      externalRef: input.externalRef || null,
      paymentDate: input.paymentDate,
      notes: input.notes || null,
      idempotencyKey: input.idempotencyKey || null,
      status: "VALIDE",
    },
  });

  // Mettre à jour chaque échéance et créer les allocations
  for (const sched of schedules) {
    const addAmount = mergedMap.get(sched.id)!;
    const newPaid = sched.paidAmount + addAmount;
    const newStatus = computeFeeStatus(sched.expectedAmount, newPaid, sched.status);

    await tx.paymentAllocation.create({
      data: {
        paymentId: payment.id,
        feeScheduleId: sched.id,
        amount: addAmount,
        effectiveDate: input.paymentDate,
      },
    });

    await tx.feeSchedule.update({
      where: { id: sched.id },
      data: {
        paidAmount: newPaid,
        status: newStatus,
        lastPaymentDate: input.paymentDate,
      },
    });
  }

  // Regrouper par (enrollmentId, receiptType) pour générer des reçus SÉPARÉS Scolarité vs Transport
  const groups = new Map<
    string,
    {
      enrollmentId: string;
      receiptType: ReceiptType;
      paidTodayBySchedule: Map<string, number>;
      paidTodayTotal: number;
    }
  >();

  for (const sched of schedules) {
    const receiptType = mapFeeCategoryToReceiptType(sched.category);
    const key = `${sched.enrollmentId}:${receiptType}`;
    const existing = groups.get(key) ?? {
      enrollmentId: sched.enrollmentId,
      receiptType,
      paidTodayBySchedule: new Map<string, number>(),
      paidTodayTotal: 0,
    };
    const amt = mergedMap.get(sched.id)!;
    existing.paidTodayBySchedule.set(sched.id, amt);
    existing.paidTodayTotal += amt;
    groups.set(key, existing);
  }

  const createdReceipts = [];

  for (const group of groups.values()) {
    const enrollment = schedules.find((s) => s.enrollmentId === group.enrollmentId)!.enrollment;
    const receiptNumber = await nextOfficialReceiptNumber(tx, input.paymentDate);
    const verificationToken = crypto.randomBytes(8).toString("hex");

    const studentBirthDateText = enrollment.student.birthDate
      ? `${formatDateFR(enrollment.student.birthDate)}${
          enrollment.student.birthPlace ? ` à ${enrollment.student.birthPlace}` : ""
        }`
      : enrollment.student.birthPlace || "Non renseignée";

    let snapshot: ReceiptSnapshotData;

    if (group.receiptType === "SCOLARITE") {
      // Option 2 : récupérer l'ensemble de l'échéancier Scolarité + Frais Généraux + Cours de vacances à jour
      const allStudentSchedules = await tx.feeSchedule.findMany({
        where: {
          enrollmentId: group.enrollmentId,
          category: { in: ["FRAIS_GENERAUX", "COURS_VACANCES", "SCOLARITE"] },
        },
        orderBy: { sortOrder: "asc" },
      });

      const julyLabel = enrollment.schoolYear.julyColumnLabel || "Juillet 2027";
      const scolariteRows: ScolariteSnapshotRow[] = [];
      let vacationCourseRow: ReceiptSnapshotData["vacationCourseRow"] = null;
      let cumulativeTotal = 0;

      for (const s of allStudentSchedules) {
        const paidToday = group.paidTodayBySchedule.get(s.id) ?? 0;

        if (s.category === "COURS_VACANCES") {
          if (s.paidAmount > 0 || paidToday > 0) {
            vacationCourseRow = {
              amount: s.paidAmount,
              paidTodayAmount: paidToday,
              dateLabel: s.lastPaymentDate ? formatDateSlashFR(s.lastPaymentDate) : "",
            };
            cumulativeTotal += s.paidAmount;
          }
          continue;
        }

        const label =
          s.periodCode === "2026-07"
            ? `Scolarité ${julyLabel}`
            : s.periodLabel;

        scolariteRows.push({
          periodCode: s.periodCode,
          label,
          cumulativePaidAmount: s.paidAmount,
          paidTodayAmount: paidToday,
          dateLabel: s.displayDateNote
            ? s.displayDateNote
            : s.lastPaymentDate
              ? formatDateSlashFR(s.lastPaymentDate)
              : "",
          isExempt: s.status === "EXONERE",
        });

        cumulativeTotal += s.paidAmount;
      }

      snapshot = {
        version: 1,
        receiptNumber,
        receiptType: "SCOLARITE",
        schoolYearLabel: enrollment.schoolYear.label.replace("-", "/"),
        issuedAtIso: input.paymentDate.toISOString(),
        dateHeaderText: formatLongDateDakar(input.paymentDate),
        student: {
          matricule: enrollment.student.matricule,
          firstName: enrollment.student.firstName,
          lastName: enrollment.student.lastName,
          className: enrollment.classRoom.name,
          birthDateText: studentBirthDateText,
          birthPlace: enrollment.student.birthPlace ?? "",
        },
        paymentMethodLabel: PAYMENT_METHOD_LABELS[input.paymentMethod],
        externalRef: input.externalRef,
        cashierName: input.cashierName,
        paidTodayAmount: group.paidTodayTotal,
        cumulativeTotalAmount: cumulativeTotal,
        verificationToken,
        scolariteRows,
        vacationCourseRow,
      };
    } else {
      // Reçu séparé TRANSPORT
      const transportSchedules = schedules
        .filter(
          (s) =>
            s.enrollmentId === group.enrollmentId && s.category === "TRANSPORT"
        )
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const transportLines: TransportSnapshotLine[] = transportSchedules.map((s) => ({
        periodCode: s.periodCode,
        designation: s.periodLabel,
        amount: group.paidTodayBySchedule.get(s.id) ?? 0,
        dateLabel: formatDateSlashFR(input.paymentDate),
      }));

      snapshot = {
        version: 1,
        receiptNumber,
        receiptType: "TRANSPORT",
        schoolYearLabel: enrollment.schoolYear.label.replace("-", "/"),
        issuedAtIso: input.paymentDate.toISOString(),
        dateHeaderText: formatLongDateDakar(input.paymentDate),
        student: {
          matricule: enrollment.student.matricule,
          firstName: enrollment.student.firstName,
          lastName: enrollment.student.lastName,
          className: enrollment.classRoom.name,
          birthDateText: studentBirthDateText,
          birthPlace: enrollment.student.birthPlace ?? "",
        },
        paymentMethodLabel: PAYMENT_METHOD_LABELS[input.paymentMethod],
        externalRef: input.externalRef,
        cashierName: input.cashierName,
        paidTodayAmount: group.paidTodayTotal,
        cumulativeTotalAmount: group.paidTodayTotal,
        verificationToken,
        transportLines,
        transportZoneLabel: TRANSPORT_ZONE_INFO[enrollment.transportZone]?.shortLabel,
      };
    }

    const receipt = await tx.receipt.create({
      data: {
        paymentId: payment.id,
        enrollmentId: group.enrollmentId,
        receiptNumber,
        receiptType: group.receiptType,
        amount: group.paidTodayTotal,
        issuedAt: input.paymentDate,
        verificationToken,
        snapshotData: snapshot as unknown as Prisma.InputJsonValue,
        status: "ACTIF",
      },
    });
    createdReceipts.push(receipt);
  }

  await tx.auditLog.create({
    data: {
      userId: input.cashierId,
      action: "PAYMENT_CREATED",
      entityType: "Payment",
      entityId: payment.id,
      details: {
        totalAmount,
        paymentMethod: input.paymentMethod,
        receiptNumbers: createdReceipts.map((r) => r.receiptNumber),
      },
    },
  });

  return {
    ...payment,
    receipts: createdReceipts,
  };
}

export async function cancelPaymentAndReceipts(
  tx: Prisma.TransactionClient,
  paymentId: string,
  adminUserId: string,
  reason: string
) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new AccountingError("Un motif d'annulation détaillé est obligatoire.");
  }

  const payment = await tx.payment.findUnique({
    where: { id: paymentId },
    include: {
      allocations: { include: { feeSchedule: true } },
      receipts: true,
    },
  });

  if (!payment) {
    throw new AccountingError("Paiement introuvable.", 404);
  }
  if (payment.status === "ANNULE") {
    throw new AccountingError("Ce paiement a déjà été annulé.");
  }

  await tx.payment.update({
    where: { id: paymentId },
    data: {
      status: "ANNULE",
      cancelledAt: new Date(),
      cancelledById: adminUserId,
      cancelReason: cleanReason,
    },
  });

  await tx.receipt.updateMany({
    where: { paymentId },
    data: { status: "ANNULE" },
  });

  for (const alloc of payment.allocations) {
    const remainingAllocations = await tx.paymentAllocation.findMany({
      where: {
        feeScheduleId: alloc.feeScheduleId,
        payment: { status: "VALIDE" },
      },
      orderBy: { effectiveDate: "desc" },
    });

    const newPaid = remainingAllocations.reduce((sum, a) => sum + a.amount, 0);
    const latestDate = remainingAllocations[0]?.effectiveDate ?? null;
    const newStatus = computeFeeStatus(
      alloc.feeSchedule.expectedAmount,
      newPaid,
      alloc.feeSchedule.status === "EXONERE" ? "EXONERE" : undefined
    );

    await tx.feeSchedule.update({
      where: { id: alloc.feeScheduleId },
      data: {
        paidAmount: newPaid,
        status: newStatus,
        lastPaymentDate: latestDate,
      },
    });
  }

  await tx.auditLog.create({
    data: {
      userId: adminUserId,
      action: "PAYMENT_CANCELLED",
      entityType: "Payment",
      entityId: paymentId,
      details: {
        reason: cleanReason,
        totalAmount: payment.totalAmount,
        cancelledReceiptNumbers: payment.receipts.map((r) => r.receiptNumber),
      },
    },
  });
}
