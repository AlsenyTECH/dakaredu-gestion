import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { ReceiptViewerClient } from "@/components/receipt-viewer-client";

export const dynamic = "force-dynamic";

export default async function ReceiptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;

  const receipt = await prisma.receipt.findUnique({
    where: { id },
    include: {
      payment: {
        include: {
          cashier: { select: { name: true } },
          cancelledBy: { select: { name: true } },
        },
      },
    },
  });

  if (!receipt) {
    notFound();
  }

  const snapshot = receipt.snapshotData as unknown as ReceiptSnapshotData;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verifyUrl = `${baseUrl.replace(/\/$/, "")}/verifier/${snapshot.verificationToken}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 1,
    width: 140,
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  return (
    <ReceiptViewerClient
      receiptId={receipt.id}
      paymentId={receipt.paymentId}
      snapshot={snapshot}
      qrDataUrl={qrDataUrl}
      isCancelled={receipt.status === "ANNULE"}
      cancelReason={receipt.payment.cancelReason}
      isAdmin={user.role === "ADMIN"}
    />
  );
}
