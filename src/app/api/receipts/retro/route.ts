import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import { establishRetroReceipt } from "@/lib/domain/retro-receipts";

const schema = z.object({
  enrollmentId: z.string().min(1),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  receiptType: z.enum(["SCOLARITE", "TRANSPORT"]),
});

/** Établit (ou retrouve) le reçu d'un versement antérieur à l'application. */
export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }
    const receipt = await prisma.$transaction((tx) =>
      establishRetroReceipt(tx, { ...parsed.data, userId: user.id, userName: user.name })
    );
    return NextResponse.json({ receipt: { id: receipt.id, receiptNumber: receipt.receiptNumber } });
  } catch (err) {
    return handleApiError(err);
  }
}
