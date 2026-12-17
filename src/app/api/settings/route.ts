import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import {
  getNextReceiptSequence,
  getRubricLists,
  getSettings,
  setNextReceiptSequence,
  updateRubricLists,
  updateSettings,
} from "@/lib/domain/settings";
import {
  UNIFORM_CODES,
  getUniformPrices,
  updateUniformPrices,
  type UniformCode,
  type UniformPrices,
} from "@/lib/domain/uniform";

const schema = z.object({
  bilanResponsableWord: z.string().trim().min(1).max(80).optional(),
  bilanCaissiereWord: z.string().trim().min(1).max(80).optional(),
  bilanResponsableExcel: z.string().trim().min(1).max(80).optional(),
  bilanCaissierExcel: z.string().trim().min(1).max(80).optional(),
  sidebarShowSituation: z.enum(["oui", "non"]).optional(),
  nextReceiptSequence: z.number().int().min(1).max(9999).optional(),
  otherIncomeRubrics: z.array(z.string().max(200)).max(60).optional(),
  customAnnexRubrics: z.array(z.string().max(200)).max(60).optional(),
  uniformPrices: z
    .object(
      Object.fromEntries(
        UNIFORM_CODES.map((c) => [c, z.number().int().positive("Chaque prix d'uniforme doit être supérieur à 0.")])
      ) as Record<UniformCode, z.ZodNumber>
    )
    .optional(),
});

export async function GET() {
  try {
    await requireSessionUser();
    const now = new Date();
    return NextResponse.json({
      settings: await getSettings(),
      nextReceiptSequence: await getNextReceiptSequence(now),
      uniformPrices: await getUniformPrices(),
      ...(await getRubricLists()),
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
    const { nextReceiptSequence, uniformPrices, otherIncomeRubrics, customAnnexRubrics, ...names } = parsed.data;
    // Listes vérifiées avant tout enregistrement : une liste refusée n'enregistre rien.
    await updateRubricLists({ otherIncomeRubrics, customAnnexRubrics });
    await updateSettings(names);
    if (uniformPrices) await updateUniformPrices(uniformPrices as UniformPrices);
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
