import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { createOtherIncome } from "@/lib/domain/other-income";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";

const schema = z.object({
  incomeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  rubric: z.string().trim().min(1, "Choisissez une rubrique.").max(60),
  payerName: z.string().trim().min(2, "Indiquez le nom du payeur.").max(120),
  designation: z.string().trim().min(2, "Désignation requise.").max(200),
  amount: z.number().int().positive("Le montant doit être supérieur à 0.").max(100_000_000),
  paymentMethod: z.enum(["ESPECES", "WAVE", "ORANGE_MONEY", "VIREMENT_BOA", "CHEQUE"]),
  externalRef: z.string().max(60).optional().nullable(),
  chequeBank: z.string().max(60).optional().nullable(),
  chequeIssuer: z.string().max(120).optional().nullable(),
  observations: z.string().max(300).optional().nullable(),
});

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }
    const d = parsed.data;
    if (d.paymentMethod === "CHEQUE" && !d.externalRef?.trim()) {
      return NextResponse.json({ error: "Indiquez le numéro du chèque." }, { status: 400 });
    }
    const schoolYear = await getActiveSchoolYear();
    const income = await prisma.$transaction((tx) =>
      createOtherIncome(tx, {
        ...d,
        incomeDate: new Date(`${d.incomeDate}T12:00:00Z`),
        userId: user.id,
        userName: user.name,
        schoolYearLabel: schoolYear.label.replace("-", "/"),
      })
    );
    return NextResponse.json({ income: { id: income.id, receiptNumber: income.receiptNumber } }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
