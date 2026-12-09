import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";

const createPaymentSchema = z.object({
  paymentMethod: z.enum([
    "ESPECES",
    "WAVE",
    "ORANGE_MONEY",
    "VIREMENT_BOA",
    "CHEQUE",
  ]),
  externalRef: z.string().max(120).optional().nullable(),
  paymentDate: z.string().optional(),
  notes: z.string().max(500).optional().nullable(),
  idempotencyKey: z.string().max(100).optional().nullable(),
  allocations: z
    .array(
      z.object({
        feeScheduleId: z.string().min(1),
        amount: z.number().int().positive("Le montant doit être supérieur à 0."),
      })
    )
    .min(1, "Sélectionnez au moins un mois ou frais à encaisser."),
});

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser(["ADMIN", "COMPTABLE"]);
    const schoolYear = await getActiveSchoolYear();
    const body = await req.json();

    const parsed = createPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const paymentDate = d.paymentDate
      ? new Date(`${d.paymentDate}T12:00:00Z`)
      : new Date();
    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: "Date de paiement invalide." }, { status: 400 });
    }

    const result = await prisma.$transaction((tx) =>
      recordPaymentWithSeparatedReceipts(tx, {
        schoolYearId: schoolYear.id,
        cashierId: user.id,
        cashierName: user.name,
        paymentMethod: d.paymentMethod,
        externalRef: d.externalRef,
        paymentDate,
        notes: d.notes,
        idempotencyKey: d.idempotencyKey,
        allocations: d.allocations,
      })
    );

    return NextResponse.json({ payment: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
