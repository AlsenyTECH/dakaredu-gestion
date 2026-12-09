import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { createExpense } from "@/lib/domain/expenses";
import { handleApiError } from "@/lib/domain/queries";
import { dayRangeUTC, parseDayParam } from "@/lib/domain/dates";

const schema = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  designation: z.string().trim().min(2, "Désignation requise.").max(200),
  amount: z.number().int().positive("Le montant doit être supérieur à 0."),
  observations: z.string().max(300).optional().nullable(),
});

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const { searchParams } = new URL(req.url);
    const day = parseDayParam(searchParams.get("date"));
    const { start, end } = dayRangeUTC(day);
    const expenses = await prisma.expense.findMany({
      where: { expenseDate: { gte: start, lt: end } },
      orderBy: { createdAt: "asc" },
      include: { createdBy: { select: { name: true } } },
    });
    return NextResponse.json({ expenses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }
    const d = parsed.data;
    const expense = await prisma.$transaction((tx) =>
      createExpense(tx, {
        expenseDate: new Date(`${d.expenseDate}T12:00:00Z`),
        designation: d.designation,
        amount: d.amount,
        observations: d.observations,
        userId: user.id,
      })
    );
    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
