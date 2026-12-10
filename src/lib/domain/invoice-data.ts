import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { formatDateFR } from "./formatters";
import { buildInvoice, type Invoice } from "./invoice";

export interface StudentInvoice {
  enrollmentId: string;
  firstName: string;
  lastName: string;
  className: string;
  birthDateText: string;
  invoice: Invoice;
}

/** Factures à date des élèves choisis, triées par nom. */
export async function loadInvoices(where: Prisma.EnrollmentWhereInput, day: string): Promise<StudentInvoice[]> {
  const enrollments = await prisma.enrollment.findMany({
    where,
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
    select: {
      id: true,
      student: { select: { firstName: true, lastName: true, birthDate: true, birthPlace: true } },
      classRoom: { select: { name: true } },
      feeSchedules: {
        select: {
          category: true,
          periodCode: true,
          periodLabel: true,
          sortOrder: true,
          expectedAmount: true,
          status: true,
          allocations: {
            select: { amount: true, effectiveDate: true, payment: { select: { status: true } } },
          },
        },
      },
    },
  });

  return enrollments.map((e) => {
    const s = e.student;
    const birthDateText = s.birthDate
      ? `${formatDateFR(s.birthDate)}${s.birthPlace ? ` à ${s.birthPlace}` : ""}`
      : s.birthPlace ?? "";
    return {
      enrollmentId: e.id,
      firstName: s.firstName,
      lastName: s.lastName,
      className: e.classRoom.name,
      birthDateText,
      invoice: buildInvoice(
        e.feeSchedules.map((f) => ({
          ...f,
          allocations: f.allocations.map((a) => ({
            amount: a.amount,
            effectiveDate: a.effectiveDate,
            paymentStatus: a.payment.status,
          })),
        })),
        day
      ),
    };
  });
}
