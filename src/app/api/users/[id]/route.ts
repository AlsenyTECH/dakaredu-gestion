import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";

const schema = z.object({
  isActive: z.boolean().optional(),
  resetPassword: z.string().min(PASSWORD_MIN_LENGTH).max(200).optional(),
});

/** Désactiver / réactiver un compte, ou lui donner un nouveau mot de passe provisoire. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireSessionUser();
    const { id } = await context.params;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: `Mot de passe provisoire : au moins ${PASSWORD_MIN_LENGTH} caractères.` },
        { status: 400 }
      );
    }
    if (id === me.id && parsed.data.isActive === false) {
      return NextResponse.json({ error: "Vous ne pouvez pas désactiver votre propre compte." }, { status: 400 });
    }
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });

    const data: Record<string, unknown> = {};
    if (parsed.data.isActive !== undefined) {
      data.isActive = parsed.data.isActive;
      data.sessionVersion = { increment: 1 };
    }
    if (parsed.data.resetPassword) {
      data.passwordHash = await bcrypt.hash(parsed.data.resetPassword, 12);
      data.mustChangePassword = true;
      data.failedLoginCount = 0;
      data.lockedUntil = null;
      data.sessionVersion = { increment: 1 };
    }
    await prisma.user.update({ where: { id }, data });
    await prisma.auditLog.create({
      data: {
        userId: me.id,
        action: parsed.data.resetPassword ? "USER_PASSWORD_RESET" : parsed.data.isActive ? "USER_ENABLED" : "USER_DISABLED",
        entityType: "User",
        entityId: id,
        details: { username: target.username },
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
