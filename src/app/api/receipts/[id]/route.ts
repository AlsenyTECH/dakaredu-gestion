import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSessionUser();
    const { id } = await context.params;

    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: {
        enrollment: {
          include: {
            student: true,
            classRoom: true,
            schoolYear: true,
          },
        },
        payment: {
          include: {
            cashier: { select: { id: true, name: true } },
            cancelledBy: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!receipt) {
      return NextResponse.json({ error: "Reçu introuvable." }, { status: 404 });
    }

    return NextResponse.json({ receipt });
  } catch (err) {
    return handleApiError(err);
  }
}
