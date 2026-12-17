import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { dayRangeUTC, parseDayParam, todayISO } from "@/lib/domain/dates";
import { getRubricLists } from "@/lib/domain/settings";
import { PAYMENT_METHOD_LABELS } from "@/lib/domain/constants";
import { OtherIncomeClient } from "@/components/other-income/other-income-client";

export const metadata: Metadata = { title: "Autres recettes" };
export const dynamic = "force-dynamic";

export default async function OtherIncomesPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const { jour } = await searchParams;
  const day = parseDayParam(jour);
  const { start, end } = dayRangeUTC(day);
  const [incomes, lists] = await Promise.all([
    prisma.otherIncome.findMany({
      where: { incomeDate: { gte: start, lt: end } },
      orderBy: { createdAt: "asc" },
    }),
    getRubricLists(),
  ]);

  return (
    <OtherIncomeClient
      day={day}
      today={todayISO()}
      rubrics={lists.otherIncomeRubrics}
      incomes={incomes.map((x) => ({
        id: x.id,
        receiptNumber: x.receiptNumber,
        rubric: x.rubric,
        payerName: x.payerName,
        designation: x.designation,
        amount: x.amount,
        method: PAYMENT_METHOD_LABELS[x.paymentMethod],
        cancelled: x.status === "ANNULE",
        cancelReason: x.cancelReason,
      }))}
    />
  );
}
