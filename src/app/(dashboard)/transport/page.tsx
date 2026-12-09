import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { TEN_MONTH_PERIODS } from "@/lib/domain/constants";
import { TransportClient, type TransportStudent } from "@/components/transport/transport-client";

export const metadata: Metadata = { title: "Transport" };
export const dynamic = "force-dynamic";

export default async function TransportPage() {
  const schoolYear = await getActiveSchoolYear();
  const rows = await prisma.enrollment.findMany({
    where: { schoolYearId: schoolYear.id, status: "ACTIF" },
    select: {
      id: true,
      orderNumber: true,
      transportZone: true,
      transportMonthlyFee: true,
      student: { select: { firstName: true, lastName: true } },
      classRoom: { select: { name: true, sortOrder: true } },
      feeSchedules: {
        where: { category: "TRANSPORT" },
        select: { periodCode: true, expectedAmount: true, paidAmount: true, status: true },
      },
    },
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
  });

  const students: TransportStudent[] = rows.map((r) => ({
    id: r.id,
    firstName: r.student.firstName,
    lastName: r.student.lastName,
    className: r.classRoom.name,
    orderNumber: r.orderNumber,
    subscribed: r.transportZone !== "AUCUN",
    monthlyFee: r.transportMonthlyFee,
    activeMonths: r.feeSchedules.filter((s) => s.status !== "NON_APPLICABLE").map((s) => s.periodCode),
    paidMonths: r.feeSchedules.filter((s) => s.paidAmount > 0).map((s) => s.periodCode),
  }));

  const months = TEN_MONTH_PERIODS.map((p) => ({
    code: p.periodCode,
    label: p.receiptTuitionLabel.replace(/^Scolarité /, ""),
  }));

  return <TransportClient students={students} months={months} />;
}
