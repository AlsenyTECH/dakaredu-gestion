import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";
import { SECTION_LABELS } from "@/lib/domain/constants";

export async function GET() {
  try {
    await requireSessionUser();
    const schoolYear = await getActiveSchoolYear();

    const [enrollments, validPayments, recentReceipts] = await Promise.all([
      prisma.enrollment.findMany({
        where: { schoolYearId: schoolYear.id, status: "ACTIF" },
        include: {
          classRoom: true,
          feeSchedules: true,
        },
      }),
      prisma.payment.findMany({
        where: { schoolYearId: schoolYear.id, status: "VALIDE" },
        orderBy: { paymentDate: "desc" },
      }),
      prisma.receipt.findMany({
        where: { enrollment: { schoolYearId: schoolYear.id } },
        include: {
          enrollment: { include: { student: true, classRoom: true } },
          payment: true,
        },
        orderBy: { issuedAt: "desc" },
        take: 8,
      }),
    ]);

    const todayKey = new Date().toISOString().slice(0, 10);
    let todayTotal = 0;
    let totalCollected = 0;
    const methodTotals: Record<string, number> = {};

    for (const p of validPayments) {
      totalCollected += p.totalAmount;
      if (p.paymentDate.toISOString().slice(0, 10) === todayKey) {
        todayTotal += p.totalAmount;
      }
      methodTotals[p.paymentMethod] =
        (methodTotals[p.paymentMethod] ?? 0) + p.totalAmount;
    }

    let scolariteExpected = 0;
    let scolaritePaid = 0;
    let transportExpected = 0;
    let transportPaid = 0;
    let transportSubscribers = 0;
    let socialCasesCount = 0;

    const sectionStatsMap = new Map<
      string,
      { label: string; students: number; expected: number; paid: number }
    >();

    for (const enr of enrollments) {
      if (enr.transportZone !== "AUCUN") transportSubscribers++;
      if (enr.isSocialCase) socialCasesCount++;

      const secKey = enr.classRoom.section;
      const secEntry = sectionStatsMap.get(secKey) ?? {
        label: SECTION_LABELS[secKey],
        students: 0,
        expected: 0,
        paid: 0,
      };
      secEntry.students++;

      for (const s of enr.feeSchedules) {
        if (s.category === "FRAIS_GENERAUX" || s.category === "SCOLARITE") {
          if (s.status !== "EXONERE" && s.status !== "NON_APPLICABLE") {
            scolariteExpected += s.expectedAmount;
            secEntry.expected += s.expectedAmount;
          }
          scolaritePaid += s.paidAmount;
          secEntry.paid += s.paidAmount;
        } else if (s.category === "TRANSPORT") {
          if (s.status !== "EXONERE" && s.status !== "NON_APPLICABLE") {
            transportExpected += s.expectedAmount;
          }
          transportPaid += s.paidAmount;
        }
      }

      sectionStatsMap.set(secKey, secEntry);
    }

    return NextResponse.json({
      schoolYear,
      kpis: {
        totalStudents: enrollments.length,
        transportSubscribers,
        socialCasesCount,
        todayTotal,
        totalCollected,
        scolariteExpected,
        scolaritePaid,
        transportExpected,
        transportPaid,
      },
      methodTotals,
      sectionBreakdown: Array.from(sectionStatsMap.values()),
      recentReceipts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
