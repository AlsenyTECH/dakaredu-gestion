import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import type { ReceiptSnapshotData } from "./types";

export interface PrintableReceipt {
  id: string;
  receiptNumber: string;
  snapshot: ReceiptSnapshotData;
  qrDataUrl: string;
  cancelled: boolean;
}

const TYPE_ORDER: Record<ReceiptSnapshotData["receiptType"], number> = { SCOLARITE: 0, TRANSPORT: 1, AUTRE: 2 };

/** QR code du reçu : il renvoie vers la page publique de vérification. */
export function receiptQrDataUrl(verificationToken: string): Promise<string> {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return QRCode.toDataURL(`${baseUrl}/verifier/${verificationToken}`, {
    margin: 0,
    width: 160,
    errorCorrectionLevel: "M",
  });
}

/** Tous les reçus d'un paiement, prêts à imprimer d'un coup (Scolarité, puis Transport, puis Autre). */
export async function getPaymentReceiptsForPrint(paymentId: string): Promise<PrintableReceipt[] | null> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: {
      cancelledAt: true,
      receipts: { select: { id: true, receiptNumber: true, status: true, verificationToken: true, snapshotData: true } },
    },
  });
  if (!payment) return null;
  const docs = await Promise.all(
    payment.receipts.map(async (r) => ({
      id: r.id,
      receiptNumber: r.receiptNumber,
      snapshot: r.snapshotData as unknown as ReceiptSnapshotData,
      qrDataUrl: await receiptQrDataUrl(r.verificationToken),
      cancelled: r.status === "ANNULE",
    }))
  );
  return docs.sort((a, b) => TYPE_ORDER[a.snapshot.receiptType] - TYPE_ORDER[b.snapshot.receiptType]);
}
