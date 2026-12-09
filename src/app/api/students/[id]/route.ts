import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { computeFeeStatus } from "@/lib/domain/accounting";
import { TRANSPORT_ZONE_INFO } from "@/lib/domain/constants";
import { handleApiError } from "@/lib/domain/queries";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSessionUser();
    const { id } = await context.params;

    const enrollment = await prisma.enrollment.findUnique({
      where: { id },
      include: {
        schoolYear: true,
        student: {
          include: {
            family: {
              include: {
                students: {
                  include: {
                    enrollments: {
                      include: { classRoom: true },
                    },
                  },
                },
              },
            },
          },
        },
        classRoom: { include: { feeTier: true } },
        feeSchedules: {
          orderBy: { sortOrder: "asc" },
          include: {
            allocations: {
              where: { payment: { status: "VALIDE" } },
              include: {
                payment: {
                  include: { receipts: true, cashier: { select: { name: true } } },
                },
              },
              orderBy: { effectiveDate: "asc" },
            },
          },
        },
        receipts: {
          orderBy: { issuedAt: "desc" },
          include: {
            payment: {
              include: { cashier: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!enrollment) {
      return NextResponse.json(
        { error: "Dossier élève introuvable." },
        { status: 404 }
      );
    }

    return NextResponse.json({ enrollment });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateEnrollmentSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  birthDate: z.string().nullable().optional(),
  birthPlace: z.string().nullable().optional(),
  parentPhone: z.string().nullable().optional(),
  parentName: z.string().nullable().optional(),
  classRoomId: z.string().optional(),
  isSocialCase: z.boolean().optional(),
  socialCaseLabel: z.string().nullable().optional(),
  customRegistrationFee: z.number().int().min(0).nullable().optional(),
  customMonthlyTuition: z.number().int().min(0).nullable().optional(),
  isFreeTuition: z.boolean().optional(),
  includeVacationCourse: z.boolean().optional(),
  transportZone: z
    .enum(["AUCUN", "ZONE_1", "ZONE_2", "ZONE_3", "PERSONNALISE"])
    .optional(),
  transportMonthlyFee: z.number().int().min(0).optional(),
  activeTransportPeriodCodes: z.array(z.string()).optional(),
  exemptScolaritePeriodCodes: z.array(z.string()).optional(),
  observations: z.string().nullable().optional(),
  status: z.enum(["ACTIF", "ABANDON", "DIPLOME"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = await req.json();

    const parsed = updateEnrollmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Données invalides." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existing = await prisma.enrollment.findUnique({
      where: { id },
      include: {
        student: { include: { family: true } },
        classRoom: { include: { feeTier: true } },
        feeSchedules: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      if (d.firstName || d.lastName || d.birthDate !== undefined || d.birthPlace !== undefined) {
        const parsedBirth = d.birthDate ? new Date(`${d.birthDate}T00:00:00Z`) : null;
        await tx.student.update({
          where: { id: existing.studentId },
          data: {
            firstName: d.firstName?.trim() ?? existing.student.firstName,
            lastName: d.lastName?.trim().toUpperCase() ?? existing.student.lastName,
            birthDate:
              d.birthDate === undefined
                ? existing.student.birthDate
                : parsedBirth && !Number.isNaN(parsedBirth.getTime())
                  ? parsedBirth
                  : null,
            birthPlace:
              d.birthPlace === undefined
                ? existing.student.birthPlace
                : d.birthPlace?.trim() || null,
          },
        });
      }

      if (d.parentPhone !== undefined || d.parentName !== undefined) {
        if (existing.student.familyId) {
          await tx.family.update({
            where: { id: existing.student.familyId },
            data: {
              primaryContactName:
                d.parentName?.trim() || existing.student.family?.primaryContactName,
              phone: d.parentPhone?.trim() || null,
              whatsappPhone: d.parentPhone?.trim() || null,
            },
          });
        } else if (d.parentPhone || d.parentName) {
          const fam = await tx.family.create({
            data: {
              primaryContactName:
                d.parentName?.trim() || `Parent ${existing.student.lastName}`,
              phone: d.parentPhone?.trim() || null,
              whatsappPhone: d.parentPhone?.trim() || null,
            },
          });
          await tx.student.update({
            where: { id: existing.studentId },
            data: { familyId: fam.id },
          });
        }
      }

      let activeTier = existing.classRoom.feeTier;
      if (d.classRoomId && d.classRoomId !== existing.classRoomId) {
        const nextClass = await tx.classRoom.findUnique({
          where: { id: d.classRoomId },
          include: { feeTier: true },
        });
        if (nextClass) {
          activeTier = nextClass.feeTier;
        }
      }

      const nextTransportZone = d.transportZone ?? existing.transportZone;
      const nextTransportFee =
        nextTransportZone === "AUCUN"
          ? 0
          : d.transportMonthlyFee ??
            (d.transportZone
              ? TRANSPORT_ZONE_INFO[nextTransportZone].defaultFee
              : existing.transportMonthlyFee);

      const nextIsFree = d.isFreeTuition ?? existing.isFreeTuition;
      const nextCustomReg =
        d.customRegistrationFee === undefined
          ? existing.customRegistrationFee
          : d.customRegistrationFee;
      const nextCustomTuition =
        d.customMonthlyTuition === undefined
          ? existing.customMonthlyTuition
          : d.customMonthlyTuition;

      await tx.enrollment.update({
        where: { id },
        data: {
          classRoomId: d.classRoomId ?? existing.classRoomId,
          isSocialCase: d.isSocialCase ?? existing.isSocialCase,
          socialCaseLabel:
            d.socialCaseLabel === undefined
              ? existing.socialCaseLabel
              : d.socialCaseLabel?.trim() || null,
          customRegistrationFee: nextCustomReg,
          customMonthlyTuition: nextCustomTuition,
          isFreeTuition: nextIsFree,
          transportZone: nextTransportZone,
          transportMonthlyFee: nextTransportFee,
          observations:
            d.observations === undefined
              ? existing.observations
              : d.observations?.trim() || null,
          status: d.status ?? existing.status,
        },
      });

      // Mettre à jour les échéances Scolarité & Frais généraux si tarif ou exonérations changent
      const exemptSet = d.exemptScolaritePeriodCodes
        ? new Set(d.exemptScolaritePeriodCodes)
        : null;

      // Les frais de scolarité ne sont recalculés que si un champ tarifaire est modifié :
      // une inscription au transport ne doit pas toucher aux exonérations ni aux montants repris de la fiche.
      const touchesTuition =
        (d.classRoomId !== undefined && d.classRoomId !== existing.classRoomId) ||
        d.isFreeTuition !== undefined ||
        d.customRegistrationFee !== undefined ||
        d.customMonthlyTuition !== undefined ||
        d.exemptScolaritePeriodCodes !== undefined;
      const touchesTransport =
        d.transportZone !== undefined ||
        d.transportMonthlyFee !== undefined ||
        d.activeTransportPeriodCodes !== undefined;

      for (const sched of existing.feeSchedules) {
        if ((sched.category === "FRAIS_GENERAUX" || sched.category === "SCOLARITE") && !touchesTuition) {
          continue;
        }
        if (sched.category === "TRANSPORT" && !touchesTransport) {
          continue;
        }
        if (sched.category === "FRAIS_GENERAUX") {
          const isExempt =
            nextIsFree ||
            (exemptSet ? exemptSet.has(sched.periodCode) : sched.status === "EXONERE");
          const expected = isExempt ? 0 : nextCustomReg ?? activeTier.registrationFee;
          const finalExpected = Math.max(sched.paidAmount, expected);
          const nextStatus =
            isExempt && sched.paidAmount === 0
              ? "EXONERE"
              : computeFeeStatus(finalExpected, sched.paidAmount);
          await tx.feeSchedule.update({
            where: { id: sched.id },
            data: {
              expectedAmount:
                nextStatus === "EXONERE" ? 0 : finalExpected,
              status: nextStatus,
            },
          });
        } else if (sched.category === "COURS_VACANCES" && d.includeVacationCourse !== undefined) {
          if (sched.paidAmount === 0) {
            await tx.feeSchedule.update({
              where: { id: sched.id },
              data: {
                expectedAmount: d.includeVacationCourse
                  ? activeTier.vacationCourseFee
                  : 0,
                status: d.includeVacationCourse ? "NON_PAYE" : "NON_APPLICABLE",
              },
            });
          }
        } else if (sched.category === "SCOLARITE") {
          const isExempt =
            nextIsFree ||
            (exemptSet
              ? exemptSet.has(sched.periodCode)
              : sched.status === "EXONERE");
          const expected = isExempt
            ? 0
            : nextCustomTuition ?? activeTier.monthlyTuition;
          const finalExpected = Math.max(sched.paidAmount, expected);
          const nextStatus =
            isExempt && sched.paidAmount === 0
              ? "EXONERE"
              : computeFeeStatus(finalExpected, sched.paidAmount);
          await tx.feeSchedule.update({
            where: { id: sched.id },
            data: {
              expectedAmount: nextStatus === "EXONERE" ? 0 : finalExpected,
              status: nextStatus,
            },
          });
        } else if (sched.category === "TRANSPORT") {
          const activeSet = d.activeTransportPeriodCodes
            ? new Set(d.activeTransportPeriodCodes)
            : null;
          const isActive =
            nextTransportZone !== "AUCUN" &&
            nextTransportFee > 0 &&
            (activeSet
              ? activeSet.has(sched.periodCode)
              : sched.status !== "NON_APPLICABLE" || sched.periodCode !== "2026-07");

          if (sched.paidAmount === 0) {
            await tx.feeSchedule.update({
              where: { id: sched.id },
              data: {
                expectedAmount: isActive ? nextTransportFee : 0,
                status: isActive ? "NON_PAYE" : "NON_APPLICABLE",
              },
            });
          } else {
            const finalExpected = Math.max(sched.paidAmount, isActive ? nextTransportFee : sched.paidAmount);
            await tx.feeSchedule.update({
              where: { id: sched.id },
              data: {
                expectedAmount: finalExpected,
                status: computeFeeStatus(finalExpected, sched.paidAmount),
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "ENROLLMENT_UPDATED",
          entityType: "Enrollment",
          entityId: id,
          details: { updatedFields: Object.keys(d) },
        },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
