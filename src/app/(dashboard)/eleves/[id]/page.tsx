import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { EleveDetailClient } from "@/components/eleve-detail-client";

export const dynamic = "force-dynamic";

export default async function EleveDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;

  const enrollment = await prisma.enrollment.findUnique({
    where: { id },
    include: {
      schoolYear: true,
      student: { include: { family: true } },
      classRoom: { include: { feeTier: true } },
      feeSchedules: { orderBy: { sortOrder: "asc" } },
      receipts: {
        orderBy: { issuedAt: "desc" },
        include: { payment: true },
      },
    },
  });

  if (!enrollment) {
    notFound();
  }

  const classRooms = await prisma.classRoom.findMany({
    where: { schoolYearId: enrollment.schoolYearId },
    include: { feeTier: true },
    orderBy: { sortOrder: "asc" },
  });

  return (
    <EleveDetailClient
      enrollment={{
        id: enrollment.id,
        schoolYearLabel: enrollment.schoolYear.label,
        julyColumnLabel: enrollment.schoolYear.julyColumnLabel,
        orderNumber: enrollment.orderNumber,
        classRoomId: enrollment.classRoomId,
        className: enrollment.classRoom.name,
        isSocialCase: enrollment.isSocialCase,
        socialCaseLabel: enrollment.socialCaseLabel,
        customRegistrationFee: enrollment.customRegistrationFee,
        customMonthlyTuition: enrollment.customMonthlyTuition,
        isFreeTuition: enrollment.isFreeTuition,
        transportZone: enrollment.transportZone,
        transportMonthlyFee: enrollment.transportMonthlyFee,
        observations: enrollment.observations,
        legacyReceiptRaw: enrollment.legacyReceiptRaw,
        student: {
          matricule: enrollment.student.matricule,
          firstName: enrollment.student.firstName,
          lastName: enrollment.student.lastName,
          birthDate: enrollment.student.birthDate?.toISOString().slice(0, 10) ?? "",
          birthPlace: enrollment.student.birthPlace ?? "",
          parentName: enrollment.student.family?.primaryContactName ?? "",
          parentPhone: enrollment.student.family?.whatsappPhone ?? enrollment.student.family?.phone ?? "",
        },
        feeSchedules: enrollment.feeSchedules.map((s) => ({
          id: s.id,
          category: s.category,
          periodCode: s.periodCode,
          periodLabel:
            s.periodCode === "2026-07"
              ? `Scolarité ${enrollment.schoolYear.julyColumnLabel}`
              : s.periodLabel,
          expectedAmount: s.expectedAmount,
          paidAmount: s.paidAmount,
          status: s.status,
          lastPaymentDate: s.lastPaymentDate?.toISOString() ?? null,
        })),
        receipts: enrollment.receipts.map((r) => ({
          id: r.id,
          receiptNumber: r.receiptNumber,
          receiptType: r.receiptType,
          amount: r.amount,
          issuedAt: r.issuedAt.toISOString(),
          status: r.status,
          paymentMethod: r.payment.paymentMethod,
        })),
      }}
      classRooms={classRooms.map((c) => ({
        id: c.id,
        name: c.name,
        registrationFee: c.feeTier.registrationFee,
        monthlyTuition: c.feeTier.monthlyTuition,
      }))}
    />
  );
}
