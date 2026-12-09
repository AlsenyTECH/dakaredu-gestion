import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, handleApiError } from "@/lib/domain/queries";

export async function GET(req: Request) {
  try {
    await requireSessionUser();
    const schoolYear = await getActiveSchoolYear();
    const { searchParams } = new URL(req.url);

    const q = (searchParams.get("q") || "").trim();
    const type = searchParams.get("type") || ""; // SCOLARITE | TRANSPORT
    const method = searchParams.get("method") || "";
    const status = searchParams.get("status") || ""; // ACTIF | ANNULE

    const whereClause: Record<string, unknown> = {
      enrollment: { schoolYearId: schoolYear.id },
    };

    if (type) whereClause.receiptType = type;
    if (status) whereClause.status = status;
    if (method) whereClause.payment = { paymentMethod: method };

    if (q) {
      whereClause.OR = [
        { receiptNumber: { contains: q, mode: "insensitive" } },
        { enrollment: { student: { firstName: { contains: q, mode: "insensitive" } } } },
        { enrollment: { student: { lastName: { contains: q, mode: "insensitive" } } } },
        { enrollment: { student: { matricule: { contains: q, mode: "insensitive" } } } },
      ];
    }

    const receipts = await prisma.receipt.findMany({
      where: whereClause,
      include: {
        enrollment: {
          include: {
            student: true,
            classRoom: true,
          },
        },
        payment: {
          include: {
            cashier: { select: { id: true, name: true, role: true } },
            cancelledBy: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { issuedAt: "desc" },
      take: 250,
    });

    return NextResponse.json({ receipts });
  } catch (err) {
    return handleApiError(err);
  }
}
