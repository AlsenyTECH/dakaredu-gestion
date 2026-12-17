import { NextResponse } from "next/server";
import { z } from "zod";
import { UNIFORM_CODES, UNIFORM_MAX_QUANTITY } from "@/lib/domain/uniform";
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
  chequeBank: z.string().max(80).optional().nullable(),
  chequeIssuer: z.string().max(120).optional().nullable(),
  allocations: z
    .array(
      z.object({
        feeScheduleId: z.string().min(1),
        amount: z.number().int().positive("Le montant doit être supérieur à 0."),
      })
    )
    .max(60),
  annexLines: z
    .array(
      z.object({
        enrollmentId: z.string().min(1),
        rubric: z.enum([
          "CANTINE",
          "CAMP",
          "SCOLARITE_ANTERIEURE",
          "FASCICULES_ARRIERES",
          "UNIFORMES_ARRIERES",
          "BEFEM_ARRIERES",
          "AUTRE",
        ]),
        label: z.string().max(80).optional().nullable(),
        amount: z.number().int().positive("Le montant doit être supérieur à 0."),
      })
    )
    .max(20)
    .optional(),
  // L'uniforme se choisit par articles : le prix vient du tarif, pas de la saisie.
  uniform: z
    .object({
      enrollmentId: z.string().min(1),
      items: z
        .array(z.object({ code: z.enum(UNIFORM_CODES), quantity: z.number().int().min(1).max(UNIFORM_MAX_QUANTITY) }))
        .max(UNIFORM_CODES.length * 2),
    })
    .optional()
    .nullable(),
});

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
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
        chequeBank: d.chequeBank,
        chequeIssuer: d.chequeIssuer,
        allocations: d.allocations,
        annexLines: d.annexLines,
        uniform: d.uniform,
      })
    );

    return NextResponse.json({ payment: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
