import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import {
  getNextReceiptSequence,
  getSettings,
  setNextReceiptSequence,
  updateSettings,
} from "@/lib/domain/settings";

const schema = z.object({
  bilanResponsableWord: z.string().trim().min(1).max(80).optional(),
  bilanCaissiereWord: z.string().trim().min(1).max(80).optional(),
  bilanResponsableExcel: z.string().trim().min(1).max(80).optional(),
  bilanCaissierExcel: z.string().trim().min(1).max(80).optional(),
  nextReceiptSequence: z.number().int().min(1).max(9999).optional(),
});

export async function GET() {
  try {
    await requireSessionUser();
    const now = new Date();
    return NextResponse.json({
      settings: await getSettings(),
      nextReceiptSequence: await getNextReceiptSequence(now),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Données invalides." }, { status: 400 });
    }
    const { nextReceiptSequence, ...names } = parsed.data;
    await updateSettings(names);
    if (nextReceiptSequence !== undefined) {
      await prisma.$transaction((tx) => setNextReceiptSequence(tx, new Date(), nextReceiptSequence));
    }
    await prisma.auditLog.create({
      data: { userId: user.id, action: "SETTINGS_UPDATED", entityType: "AppSetting", entityId: "-", details: parsed.data },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
