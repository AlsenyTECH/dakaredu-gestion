import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { cancelPaymentAndReceipts } from "@/lib/domain/accounting";
import { handleApiError } from "@/lib/domain/queries";

const cancelSchema = z.object({
  reason: z.string().min(3, "Veuillez saisir le motif d'annulation (minimum 3 caractères)."),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser(["ADMIN"]);
    const { id } = await context.params;
    const body = await req.json();

    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Motif invalide." },
        { status: 400 }
      );
    }

    await prisma.$transaction((tx) =>
      cancelPaymentAndReceipts(tx, id, user.id, parsed.data.reason)
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
