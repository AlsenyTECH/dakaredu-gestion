import type { Prisma } from "@prisma/client";
import { AccountingError } from "./accounting";

export interface CreateExpenseInput {
  expenseDate: Date;
  designation: string;
  amount: number;
  observations?: string | null;
  userId: string;
}

export async function createExpense(tx: Prisma.TransactionClient, input: CreateExpenseInput) {
  const designation = input.designation.trim();
  if (!designation) throw new AccountingError("La désignation de la dépense est obligatoire.");
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AccountingError("Le montant de la dépense doit être un entier positif en F CFA.");
  }
  const expense = await tx.expense.create({
    data: {
      expenseDate: input.expenseDate,
      designation,
      amount: input.amount,
      observations: input.observations?.trim() || null,
      createdById: input.userId,
    },
  });
  await tx.auditLog.create({
    data: {
      userId: input.userId,
      action: "EXPENSE_CREATED",
      entityType: "Expense",
      entityId: expense.id,
      details: { designation, amount: input.amount },
    },
  });
  return expense;
}

/** Une dépense n'est jamais supprimée : elle est annulée avec un motif et sort du bilan. */
export async function cancelExpense(
  tx: Prisma.TransactionClient,
  expenseId: string,
  userId: string,
  reason: string
) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new AccountingError("Le motif d'annulation est obligatoire.");
  const expense = await tx.expense.findUnique({ where: { id: expenseId } });
  if (!expense) throw new AccountingError("Dépense introuvable.", 404);
  if (expense.status === "ANNULE") throw new AccountingError("Cette dépense est déjà annulée.");
  await tx.expense.update({
    where: { id: expenseId },
    data: { status: "ANNULE", cancelledAt: new Date(), cancelledById: userId, cancelReason: cleanReason },
  });
  await tx.auditLog.create({
    data: {
      userId,
      action: "EXPENSE_CANCELLED",
      entityType: "Expense",
      entityId: expenseId,
      details: { reason: cleanReason, amount: expense.amount, designation: expense.designation },
    },
  });
}
