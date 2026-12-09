import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { CaisseClient } from "@/components/caisse-client";

export const dynamic = "force-dynamic";

export default async function CaissePage({
  searchParams,
}: {
  searchParams: Promise<{ eleve?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const schoolYear = await getActiveSchoolYear();
  const params = await searchParams;

  const enrollments = await prisma.enrollment.findMany({
    where: { schoolYearId: schoolYear.id, status: "ACTIF" },
    include: {
      student: { include: { family: true } },
      classRoom: true,
      feeSchedules: { orderBy: { sortOrder: "asc" } },
    },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });

  const serialized = enrollments.map((e) => ({
    id: e.id,
    orderNumber: e.orderNumber,
    isSocialCase: e.isSocialCase,
    socialCaseLabel: e.socialCaseLabel,
    transportZone: e.transportZone,
    transportMonthlyFee: e.transportMonthlyFee,
    student: {
      id: e.student.id,
      matricule: e.student.matricule,
      firstName: e.student.firstName,
      lastName: e.student.lastName,
      birthDate: e.student.birthDate?.toISOString() ?? null,
      birthPlace: e.student.birthPlace,
      parentPhone: e.student.family?.whatsappPhone || e.student.family?.phone || null,
    },
    classRoom: {
      id: e.classRoom.id,
      name: e.classRoom.name,
      section: e.classRoom.section,
    },
    feeSchedules: e.feeSchedules.map((s) => ({
      id: s.id,
      category: s.category,
      periodCode: s.periodCode,
      periodLabel:
        s.periodCode === "2026-07"
          ? `Scolarité ${schoolYear.julyColumnLabel}`
          : s.periodLabel,
      expectedAmount: s.expectedAmount,
      paidAmount: s.paidAmount,
      status: s.status,
      lastPaymentDate: s.lastPaymentDate?.toISOString() ?? null,
    })),
  }));

  return (
    <CaisseClient
      initialEnrollments={serialized}
      initialSelectedId={params.eleve || null}
      canRecordPayment={user.role === "ADMIN" || user.role === "COMPTABLE"}
    />
  );
}
