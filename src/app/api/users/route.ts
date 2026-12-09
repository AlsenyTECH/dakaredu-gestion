import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";

const createSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,30}$/, "Identifiant : 3 à 30 caractères (lettres, chiffres, point, tiret)."),
  name: z.string().trim().min(2, "Nom complet requis.").max(80),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Mot de passe provisoire : au moins ${PASSWORD_MIN_LENGTH} caractères.`)
    .max(200),
});

export async function GET() {
  try {
    await requireSessionUser();
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        username: true,
        name: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ users });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const me = await requireSessionUser();
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }
    const d = parsed.data;
    if (await prisma.user.findUnique({ where: { username: d.username } })) {
      return NextResponse.json({ error: "Cet identifiant est déjà utilisé." }, { status: 409 });
    }
    const user = await prisma.user.create({
      data: {
        username: d.username,
        name: d.name,
        passwordHash: await bcrypt.hash(d.password, 12),
        mustChangePassword: true,
      },
    });
    await prisma.auditLog.create({
      data: {
        userId: me.id,
        action: "USER_CREATED",
        entityType: "User",
        entityId: user.id,
        details: { username: user.username, name: user.name },
      },
    });
    return NextResponse.json({ user: { id: user.id, username: user.username, name: user.name } }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
