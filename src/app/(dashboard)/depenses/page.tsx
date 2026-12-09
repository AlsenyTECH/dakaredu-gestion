import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { dayRangeUTC, parseDayParam, todayISO } from "@/lib/domain/dates";
import { ExpensesClient } from "@/components/expenses/expenses-client";

export const metadata: Metadata = { title: "Dépenses" };
export const dynamic = "force-dynamic";

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const { jour } = await searchParams;
  const day = parseDayParam(jour);
  const { start, end } = dayRangeUTC(day);
  const expenses = await prisma.expense.findMany({
    where: { expenseDate: { gte: start, lt: end } },
    orderBy: { createdAt: "asc" },
    include: { createdBy: { select: { name: true } }, cancelledBy: { select: { name: true } } },
  });

  return (
    <ExpensesClient
      day={day}
      today={todayISO()}
      expenses={expenses.map((e) => ({
        id: e.id,
        designation: e.designation,
        amount: e.amount,
        observations: e.observations,
        cancelled: e.status === "ANNULE",
        cancelReason: e.cancelReason,
        createdBy: e.createdBy?.name ?? "",
      }))}
    />
  );
}
