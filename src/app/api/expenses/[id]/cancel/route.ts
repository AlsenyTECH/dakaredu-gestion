import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { cancelExpense } from "@/lib/domain/expenses";
import { handleApiError } from "@/lib/domain/queries";

const schema = z.object({ reason: z.string().trim().min(3, "Motif d'annulation requis (3 caractères minimum).") });

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }
    await prisma.$transaction((tx) => cancelExpense(tx, id, user.id, parsed.data.reason));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
