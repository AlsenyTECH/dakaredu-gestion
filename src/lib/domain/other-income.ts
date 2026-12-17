import crypto from "node:crypto";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { AccountingError, nextOfficialReceiptNumber } from "./accounting";
import { PAYMENT_METHOD_LABELS } from "./constants";
import { formatLongDateDakar } from "./formatters";
import { findRubric } from "./rubric-lists";
import { getRubricLists } from "./settings";
import type { ReceiptSnapshotData } from "../receipts/types";

export type OtherIncomeMethod = Exclude<PaymentMethod, "REPRISE_EXCEL">;

export interface CreateOtherIncomeInput {
  incomeDate: Date;
  rubric: string;
  payerName: string;
  designation: string;
  amount: number;
  paymentMethod: OtherIncomeMethod;
  externalRef?: string | null;
  chequeBank?: string | null;
  chequeIssuer?: string | null;
  observations?: string | null;
  userId: string;
  userName: string;
  /** « 2026/2027 » */
  schoolYearLabel: string;
}

const clean = (s: string | null | undefined) => s?.replace(/\s+/g, " ").trim() || null;

/**
 * Recette hors élèves (location des locaux, dons...). Elle reçoit un numéro de la série officielle
 * de la caisse et un reçu figé, comme un paiement d'élève.
 */
export async function createOtherIncome(tx: Prisma.TransactionClient, input: CreateOtherIncomeInput) {
  const payerName = clean(input.payerName);
  const designation = clean(input.designation);
  if (!payerName) throw new AccountingError("Le nom du payeur est obligatoire.");
  if (!designation) throw new AccountingError("La désignation de la recette est obligatoire.");
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AccountingError("Le montant de la recette doit être un entier positif en F CFA.");
  }
  if ((input.paymentMethod as PaymentMethod) === "REPRISE_EXCEL" || !(input.paymentMethod in PAYMENT_METHOD_LABELS)) {
    throw new AccountingError("Mode de paiement invalide.");
  }
  const { otherIncomeRubrics } = await getRubricLists(tx);
  const rubric = findRubric(otherIncomeRubrics, input.rubric);
  if (!rubric) throw new AccountingError(`Rubrique inconnue : « ${input.rubric} ». Ajoutez-la dans Paramètres.`);

  const receiptNumber = await nextOfficialReceiptNumber(tx, input.incomeDate);
  const verificationToken = crypto.randomBytes(12).toString("hex");
  const externalRef = clean(input.externalRef);
  const chequeBank = input.paymentMethod === "CHEQUE" ? clean(input.chequeBank) : null;
  const chequeIssuer = input.paymentMethod === "CHEQUE" ? clean(input.chequeIssuer) : null;

  const snapshot: ReceiptSnapshotData = {
    version: 1,
    receiptNumber,
    receiptType: "AUTRE",
    schoolYearLabel: input.schoolYearLabel,
    issuedAtIso: input.incomeDate.toISOString(),
    dateHeaderText: formatLongDateDakar(input.incomeDate),
    student: { matricule: "", firstName: "", lastName: "", className: "", birthDateText: "", birthPlace: "" },
    payer: { name: payerName, rubric },
    paymentMethodLabel: PAYMENT_METHOD_LABELS[input.paymentMethod],
    externalRef,
    chequeBank,
    chequeIssuer,
    cashierName: input.userName,
    paidTodayAmount: input.amount,
    cumulativeTotalAmount: input.amount,
    otherLines: [{ designation, amount: input.amount }],
    verificationToken,
  };

  const income = await tx.otherIncome.create({
    data: {
      incomeDate: input.incomeDate,
      rubric,
      payerName,
      designation,
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      externalRef,
      chequeBank,
      chequeIssuer,
      observations: clean(input.observations),
      receiptNumber,
      verificationToken,
      snapshotData: snapshot as unknown as Prisma.InputJsonValue,
      createdById: input.userId,
    },
  });
  await tx.auditLog.create({
    data: {
      userId: input.userId,
      action: "OTHER_INCOME_CREATED",
      entityType: "OtherIncome",
      entityId: income.id,
      details: { rubric, payerName, designation, amount: input.amount, receiptNumber },
    },
  });
  return income;
}

/** Une recette n'est jamais supprimée : elle est annulée avec un motif et sort du bilan. */
export async function cancelOtherIncome(tx: Prisma.TransactionClient, id: string, userId: string, reason: string) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new AccountingError("Le motif d'annulation est obligatoire.");
  const income = await tx.otherIncome.findUnique({ where: { id } });
  if (!income) throw new AccountingError("Recette introuvable.", 404);
  if (income.status === "ANNULE") throw new AccountingError("Cette recette est déjà annulée.");
  await tx.otherIncome.update({
    where: { id },
    data: { status: "ANNULE", cancelledAt: new Date(), cancelledById: userId, cancelReason: cleanReason },
  });
  await tx.auditLog.create({
    data: {
      userId,
      action: "OTHER_INCOME_CANCELLED",
      entityType: "OtherIncome",
      entityId: id,
      details: { reason: cleanReason, amount: income.amount, receiptNumber: income.receiptNumber },
    },
  });
}
