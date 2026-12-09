import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { buildInitialSchedulesData } from "@/lib/domain/accounting";
import { TRANSPORT_ZONE_INFO } from "@/lib/domain/constants";
import { getMonthGroupLabelForDate } from "@/lib/domain/formatters";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const schoolYear = await getActiveSchoolYear();
    const { searchParams } = new URL(req.url);

    const search = (searchParams.get("q") || "").trim();
    const classId = searchParams.get("classId") || "";
    const section = searchParams.get("section") || "";
    const filter = searchParams.get("filter") || ""; // "transport" | "social" | "impayes"

    const whereClause: Record<string, unknown> = {
      schoolYearId: schoolYear.id,
    };

    if (classId) {
      whereClause.classRoomId = classId;
    }
    if (section) {
      whereClause.classRoom = { section };
    }
    if (filter === "transport") {
      whereClause.transportZone = { not: "AUCUN" };
    } else if (filter === "social") {
      whereClause.isSocialCase = true;
    }

    if (search) {
      whereClause.OR = [
        { student: { firstName: { contains: search, mode: "insensitive" } } },
        { student: { lastName: { contains: search, mode: "insensitive" } } },
        { student: { matricule: { contains: search, mode: "insensitive" } } },
        { classRoom: { name: { contains: search, mode: "insensitive" } } },
        { legacyReceiptRaw: { contains: search, mode: "insensitive" } },
      ];
    }

    const enrollments = await prisma.enrollment.findMany({
      where: whereClause,
      include: {
        student: {
          include: { family: true },
        },
        classRoom: {
          include: { feeTier: true },
        },
        feeSchedules: {
          orderBy: { sortOrder: "asc" },
        },
        receipts: {
          where: { status: "ACTIF" },
          orderBy: { issuedAt: "desc" },
          take: 5,
        },
      },
      orderBy: [
        { orderNumber: "asc" },
        { student: { lastName: "asc" } },
      ],
    });

    const enriched = enrollments
      .map((e) => {
        const scolariteTotalPaid = e.feeSchedules
          .filter(
            (s) =>
              s.category === "FRAIS_GENERAUX" || s.category === "SCOLARITE"
          )
          .reduce((acc, s) => acc + s.paidAmount, 0);
        const scolariteTotalExpected = e.feeSchedules
          .filter(
            (s) =>
              (s.category === "FRAIS_GENERAUX" || s.category === "SCOLARITE") &&
              s.status !== "EXONERE" &&
              s.status !== "NON_APPLICABLE"
          )
          .reduce((acc, s) => acc + s.expectedAmount, 0);

        const transportTotalPaid = e.feeSchedules
          .filter((s) => s.category === "TRANSPORT")
          .reduce((acc, s) => acc + s.paidAmount, 0);
        const transportTotalExpected = e.feeSchedules
          .filter(
            (s) =>
              s.category === "TRANSPORT" &&
              s.status !== "EXONERE" &&
              s.status !== "NON_APPLICABLE"
          )
          .reduce((acc, s) => acc + s.expectedAmount, 0);

        return {
          ...e,
          summary: {
            scolariteTotalPaid,
            scolariteTotalExpected,
            scolariteBalance: Math.max(0, scolariteTotalExpected - scolariteTotalPaid),
            transportTotalPaid,
            transportTotalExpected,
            transportBalance: Math.max(0, transportTotalExpected - transportTotalPaid),
          },
        };
      })
      .filter((e) => {
        if (filter === "impayes") {
          return (
            e.summary.scolariteBalance > 0 || e.summary.transportBalance > 0
          );
        }
        return true;
      });

    return NextResponse.json({
      schoolYear,
      students: enriched,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const createStudentSchema = z.object({
  firstName: z.string().min(1, "Le prénom est requis."),
  lastName: z.string().min(1, "Le nom est requis."),
  birthDate: z.string().optional().nullable(),
  birthPlace: z.string().optional().nullable(),
  classRoomId: z.string().min(1, "La classe est requise."),
  parentPhone: z.string().optional().nullable(),
  parentName: z.string().optional().nullable(),
  familyId: z.string().optional().nullable(),
  isSocialCase: z.boolean().default(false),
  socialCaseLabel: z.string().optional().nullable(),
  customRegistrationFee: z.number().int().min(0).optional().nullable(),
  customMonthlyTuition: z.number().int().min(0).optional().nullable(),
  isFreeTuition: z.boolean().default(false),
  includeVacationCourse: z.boolean().default(false),
  transportZone: z
    .enum(["AUCUN", "ZONE_1", "ZONE_2", "ZONE_3", "PERSONNALISE"])
    .default("AUCUN"),
  transportMonthlyFee: z.number().int().min(0).optional(),
  activeTransportPeriodCodes: z.array(z.string()).optional(),
  observations: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser(["ADMIN", "COMPTABLE", "SECRETARIAT"]);
    const schoolYear = await getActiveSchoolYear();
    const body = await req.json();

    const parsed = createStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const classRoom = await prisma.classRoom.findUnique({
      where: { id: d.classRoomId },
      include: { feeTier: true },
    });

    if (!classRoom || classRoom.schoolYearId !== schoolYear.id) {
      return NextResponse.json(
        { error: "Classe introuvable pour l'année scolaire active." },
        { status: 404 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      let familyId = d.familyId || null;
      if (!familyId && (d.parentPhone || d.parentName)) {
        const fam = await tx.family.create({
          data: {
            primaryContactName:
              d.parentName?.trim() || `Parent ${d.lastName.trim()}`,
            phone: d.parentPhone?.trim() || null,
            whatsappPhone: d.parentPhone?.trim() || null,
          },
        });
        familyId = fam.id;
      }

      const studentCount = await tx.student.count();
      const matricule = `EDU-${schoolYear.startYear}-${String(studentCount + 1).padStart(4, "0")}`;

      const maxOrder = await tx.enrollment.aggregate({
        where: { schoolYearId: schoolYear.id },
        _max: { orderNumber: true },
      });
      const orderNumber = (maxOrder._max.orderNumber ?? 0) + 1;

      const parsedBirth = d.birthDate ? new Date(`${d.birthDate}T00:00:00Z`) : null;
      const student = await tx.student.create({
        data: {
          matricule,
          familyId,
          firstName: d.firstName.trim(),
          lastName: d.lastName.trim().toUpperCase(),
          birthDate:
            parsedBirth && !Number.isNaN(parsedBirth.getTime())
              ? parsedBirth
              : null,
          birthPlace: d.birthPlace?.trim() || null,
        },
      });

      const resolvedTransportFee =
        d.transportZone === "AUCUN"
          ? 0
          : d.transportMonthlyFee ??
            TRANSPORT_ZONE_INFO[d.transportZone].defaultFee;

      const now = new Date();
      const enrollment = await tx.enrollment.create({
        data: {
          schoolYearId: schoolYear.id,
          studentId: student.id,
          classRoomId: classRoom.id,
          orderNumber,
          entryMonthLabel: getMonthGroupLabelForDate(now),
          registrationDate: now,
          isSocialCase: d.isSocialCase,
          socialCaseLabel: d.socialCaseLabel?.trim() || null,
          customRegistrationFee: d.customRegistrationFee ?? null,
          customMonthlyTuition: d.customMonthlyTuition ?? null,
          isFreeTuition: d.isFreeTuition,
          transportZone: d.transportZone,
          transportMonthlyFee: resolvedTransportFee,
          observations: d.observations?.trim() || null,
          status: "ACTIF",
        },
      });

      const scheduleData = buildInitialSchedulesData({
        enrollmentId: enrollment.id,
        registrationFee:
          d.customRegistrationFee ?? classRoom.feeTier.registrationFee,
        monthlyTuition:
          d.customMonthlyTuition ?? classRoom.feeTier.monthlyTuition,
        vacationCourseFee: classRoom.feeTier.vacationCourseFee,
        includeVacationCourse: d.includeVacationCourse,
        isFreeTuition: d.isFreeTuition,
        transportMonthlyFee: resolvedTransportFee,
        activeTransportPeriodCodes: d.activeTransportPeriodCodes,
      });

      await tx.feeSchedule.createMany({ data: scheduleData });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "STUDENT_ENROLLED",
          entityType: "Enrollment",
          entityId: enrollment.id,
          details: {
            matricule,
            name: `${student.firstName} ${student.lastName}`,
            className: classRoom.name,
          },
        },
      });

      return enrollment;
    });

    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
