import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { RecusClient } from "@/components/recus-client";

export const dynamic = "force-dynamic";

export default async function RecusPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const schoolYear = await getActiveSchoolYear();

  const receipts = await prisma.receipt.findMany({
    where: { enrollment: { schoolYearId: schoolYear.id } },
    include: {
      enrollment: {
        include: { student: true, classRoom: true },
      },
      payment: {
        include: { cashier: { select: { name: true } } },
      },
    },
    orderBy: { issuedAt: "desc" },
    take: 300,
  });

  return (
    <RecusClient
      initialReceipts={receipts.map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        receiptType: r.receiptType,
        amount: r.amount,
        issuedAt: r.issuedAt.toISOString(),
        status: r.status,
        studentName: `${r.enrollment.student.firstName} ${r.enrollment.student.lastName}`,
        matricule: r.enrollment.student.matricule,
        className: r.enrollment.classRoom.name,
        paymentMethod: r.payment.paymentMethod,
        cashierName: r.payment.cashier?.name || "Système",
      }))}
    />
  );
}
