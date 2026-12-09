import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, sessionCookieOptions, signSessionToken } from "@/lib/auth/session";
import { failedLoginUpdate, isLocked } from "@/lib/auth/lockout";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Identifiant requis.").max(60),
  password: z.string().min(1, "Mot de passe requis.").max(200),
});

const INVALID = "Identifiant ou mot de passe incorrect.";
// Empreinte factice : le temps de réponse est le même que l'identifiant existe ou non.
const DUMMY_HASH = "$2b$12$Kt9XD/g7i8OMOVvzOWr/9O4EqTG9DJ8cvCwKLMjUxBt41QhaVQRV.";

export async function POST(req: Request) {
  try {
    const parsed = loginSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? INVALID }, { status: 400 });
    }
    const username = parsed.data.username.toLowerCase();
    const now = new Date();
    const user = await prisma.user.findUnique({ where: { username } });

    if (!user || !user.isActive) {
      await bcrypt.compare(parsed.data.password, DUMMY_HASH);
      return NextResponse.json({ error: INVALID }, { status: 401 });
    }

    if (isLocked(user.lockedUntil, now)) {
      const minutes = Math.ceil((user.lockedUntil!.getTime() - now.getTime()) / 60000);
      return NextResponse.json(
        { error: `Trop d'essais. Compte bloqué encore ${minutes} min.` },
        { status: 429 }
      );
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      const update = failedLoginUpdate(user.failedLoginCount, now);
      await prisma.user.update({ where: { id: user.id }, data: update });
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: update.lockedUntil ? "LOGIN_LOCKED" : "LOGIN_FAILED",
          entityType: "User",
          entityId: user.id,
          details: {},
        },
      });
      return NextResponse.json(
        {
          error: update.lockedUntil
            ? "Trop d'essais. Compte bloqué 15 minutes."
            : INVALID,
        },
        { status: update.lockedUntil ? 429 : 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
    });
    await prisma.auditLog.create({
      data: { userId: user.id, action: "LOGIN", entityType: "User", entityId: user.id, details: {} },
    });

    const token = await signSessionToken(user);
    const response = NextResponse.json({
      user: { id: user.id, name: user.name, mustChangePassword: user.mustChangePassword },
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Erreur lors de la connexion." }, { status: 500 });
  }
}
