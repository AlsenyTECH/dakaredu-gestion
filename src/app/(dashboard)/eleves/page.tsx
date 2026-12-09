import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { ElevesClient } from "@/components/eleves-client";

export const dynamic = "force-dynamic";

export default async function ElevesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const schoolYear = await getActiveSchoolYear();

  const [classRooms, enrollments] = await Promise.all([
    prisma.classRoom.findMany({
      where: { schoolYearId: schoolYear.id },
      include: { feeTier: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.enrollment.findMany({
      where: { schoolYearId: schoolYear.id },
      include: {
        student: { include: { family: true } },
        classRoom: true,
        feeSchedules: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ orderNumber: "asc" }, { student: { lastName: "asc" } }],
    }),
  ]);

  const serializedEnrollments = enrollments.map((e) => {
    const scolariteTotalPaid = e.feeSchedules
      .filter((s) => s.category === "FRAIS_GENERAUX" || s.category === "SCOLARITE")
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
      id: e.id,
      orderNumber: e.orderNumber,
      matricule: e.student.matricule,
      firstName: e.student.firstName,
      lastName: e.student.lastName,
      className: e.classRoom.name,
      classRoomId: e.classRoomId,
      section: e.classRoom.section,
      isSocialCase: e.isSocialCase,
      socialCaseLabel: e.socialCaseLabel,
      transportZone: e.transportZone,
      scolariteTotalPaid,
      scolariteTotalExpected,
      scolariteBalance: Math.max(0, scolariteTotalExpected - scolariteTotalPaid),
      transportTotalPaid,
      transportTotalExpected,
      transportBalance: Math.max(0, transportTotalExpected - transportTotalPaid),
      schedulesByCode: Object.fromEntries(
        e.feeSchedules
          .filter((s) => s.category === "FRAIS_GENERAUX" || s.category === "SCOLARITE")
          .map((s) => [
            s.periodCode,
            {
              paidAmount: s.paidAmount,
              expectedAmount: s.expectedAmount,
              status: s.status,
            },
          ])
      ),
    };
  });

  return (
    <ElevesClient
      schoolYearLabel={schoolYear.label}
      julyLabel={schoolYear.julyColumnLabel}
      classRooms={classRooms.map((c) => ({
        id: c.id,
        name: c.name,
        section: c.section,
        registrationFee: c.feeTier.registrationFee,
        monthlyTuition: c.feeTier.monthlyTuition,
      }))}
      initialEnrollments={serializedEnrollments}
    />
  );
}
