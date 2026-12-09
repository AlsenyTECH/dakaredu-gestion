import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/domain/queries";
import { generateReceiptPdfBytes } from "@/lib/receipts/generate-pdf";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSessionUser();
    const { id } = await context.params;

    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: {
        enrollment: { include: { student: true } },
      },
    });

    if (!receipt) {
      return NextResponse.json({ error: "Reçu introuvable." }, { status: 404 });
    }

    const reqUrl = new URL(req.url);
    const origin = `${reqUrl.protocol}//${reqUrl.host}`;
    const snapshot = receipt.snapshotData as unknown as ReceiptSnapshotData;

    const pdfBytes = await generateReceiptPdfBytes(snapshot, {
      isCancelled: receipt.status === "ANNULE",
      baseUrl: process.env.NEXT_PUBLIC_APP_URL || origin,
    });

    const safeLastName = receipt.enrollment.student.lastName
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    const prefix = receipt.receiptType === "TRANSPORT" ? "Transport" : "Scolarite";
    const filename = `Recu_${prefix}_${receipt.receiptNumber}_${safeLastName}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
