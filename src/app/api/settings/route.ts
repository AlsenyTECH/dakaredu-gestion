import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const schoolYear = await getActiveSchoolYear();

    const [feeTiers, classRooms, users] = await Promise.all([
      prisma.feeTier.findMany({
        where: { schoolYearId: schoolYear.id },
        orderBy: { registrationFee: "asc" },
      }),
      prisma.classRoom.findMany({
        where: { schoolYearId: schoolYear.id },
        include: { feeTier: true },
        orderBy: { sortOrder: "asc" },
      }),
      user.role === "ADMIN"
        ? prisma.user.findMany({
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
              isActive: true,
              createdAt: true,
            },
            orderBy: { createdAt: "asc" },
          })
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      schoolYear,
      feeTiers,
      classRooms,
      users,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateSettingsSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_TIER"),
    tierId: z.string().min(1),
    registrationFee: z.number().int().min(0),
    monthlyTuition: z.number().int().min(0),
    vacationCourseFee: z.number().int().min(0),
  }),
  z.object({
    action: z.literal("UPDATE_SCHOOL_YEAR"),
    julyColumnLabel: z.string().min(3).max(40),
  }),
  z.object({
    action: z.literal("CREATE_USER"),
    email: z.string().email(),
    name: z.string().min(2),
    role: z.enum(["ADMIN", "COMPTABLE", "SECRETARIAT"]),
    password: z.string().min(8, "Mot de passe minimum 8 caractères."),
  }),
  z.object({
    action: z.literal("TOGGLE_USER"),
    userId: z.string().min(1),
    isActive: z.boolean(),
  }),
]);

export async function PATCH(req: Request) {
  try {
    const user = await requireSessionUser(["ADMIN"]);
    const schoolYear = await getActiveSchoolYear();
    const body = await req.json();

    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides." },
        { status: 400 }
      );
    }

    const data = parsed.data;

    if (data.action === "UPDATE_TIER") {
      await prisma.feeTier.update({
        where: { id: data.tierId },
        data: {
          registrationFee: data.registrationFee,
          monthlyTuition: data.monthlyTuition,
          vacationCourseFee: data.vacationCourseFee,
        },
      });
    } else if (data.action === "UPDATE_SCHOOL_YEAR") {
      await prisma.schoolYear.update({
        where: { id: schoolYear.id },
        data: { julyColumnLabel: data.julyColumnLabel.trim() },
      });
    } else if (data.action === "CREATE_USER") {
      const email = data.email.trim().toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return NextResponse.json(
          { error: "Un utilisateur avec cet email existe déjà." },
          { status: 409 }
        );
      }
      const passwordHash = await bcrypt.hash(data.password, 12);
      await prisma.user.create({
        data: {
          email,
          name: data.name.trim(),
          role: data.role,
          passwordHash,
          isActive: true,
        },
      });
    } else if (data.action === "TOGGLE_USER") {
      if (data.userId === user.id) {
        return NextResponse.json(
          { error: "Impossible de désactiver votre propre compte." },
          { status: 400 }
        );
      }
      await prisma.user.update({
        where: { id: data.userId },
        data: { isActive: data.isActive },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
