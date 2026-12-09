import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  requireSessionUser,
  sessionCookieOptions,
  signSessionToken,
} from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";

const schema = z.object({
  currentPassword: z.string().min(1, "Saisissez votre mot de passe actuel."),
  newPassword: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Le nouveau mot de passe doit faire au moins ${PASSWORD_MIN_LENGTH} caractères.`)
    .max(200),
});

export async function POST(req: Request) {
  try {
    const session = await requireSessionUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.id } });
    if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
      return NextResponse.json({ error: "Mot de passe actuel incorrect." }, { status: 400 });
    }
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json(
        { error: "Le nouveau mot de passe doit être différent de l'actuel." },
        { status: 400 }
      );
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(parsed.data.newPassword, 12),
        mustChangePassword: false,
        sessionVersion: { increment: 1 },
      },
    });
    await prisma.auditLog.create({
      data: { userId: user.id, action: "PASSWORD_CHANGED", entityType: "User", entityId: user.id, details: {} },
    });
    // Les autres sessions ouvertes sont déconnectées ; celle-ci reçoit un nouveau jeton.
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, await signSessionToken(updated), sessionCookieOptions());
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
