import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { ReceiptSheet } from "@/components/print/receipt-sheet";
import { ReceiptActions } from "@/components/receipts/receipt-actions";
import { formatDateFR } from "@/lib/domain/formatters";

export const metadata: Metadata = { title: "Reçu" };
export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ imprimer?: string }>;
}) {
  const { id } = await params;
  const { imprimer } = await searchParams;

  const receipt = await prisma.receipt.findUnique({
    where: { id },
    include: {
      payment: {
        include: {
          receipts: { select: { id: true, receiptNumber: true } },
          cancelledBy: { select: { name: true } },
        },
      },
    },
  });
  if (!receipt) notFound();

  const snapshot = receipt.snapshotData as unknown as ReceiptSnapshotData;
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const qrDataUrl = await QRCode.toDataURL(`${baseUrl}/verifier/${receipt.verificationToken}`, {
    margin: 0,
    width: 160,
    errorCorrectionLevel: "M",
  });
  const cancelled = receipt.status === "ANNULE";
  const siblings = receipt.payment.receipts.filter((r) => r.id !== receipt.id);

  return (
    <div className="page" style={{ maxWidth: "none" }}>
      <header className="page-head no-print">
        <div>
          <p className="small" style={{ margin: 0 }}>
            <Link className="link" href="/recus">
              Reçus
            </Link>
          </p>
          <h1 className="h1 num">Reçu n° {receipt.receiptNumber}</h1>
          {cancelled ? (
            <p className="lead">
              <span className="st st-danger">Annulé</span> le {formatDateFR(receipt.payment.cancelledAt)}
              {receipt.payment.cancelledBy ? ` par ${receipt.payment.cancelledBy.name}` : ""} — motif :{" "}
              {receipt.payment.cancelReason}
            </p>
          ) : (
            siblings.length > 0 && (
              <p className="lead">
                Même paiement :{" "}
                {siblings.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && ", "}
                    <Link className="link num" href={`/recus/${s.id}`}>
                      n° {s.receiptNumber}
                    </Link>
                  </span>
                ))}
              </p>
            )
          )}
        </div>
        <ReceiptActions
          paymentId={receipt.paymentId}
          cancelled={cancelled}
          autoPrint={imprimer === "1"}
          receiptCount={receipt.payment.receipts.length}
        />
      </header>
      <div className="a4-stage print-root">
        <ReceiptSheet snapshot={snapshot} qrDataUrl={qrDataUrl} isCancelled={cancelled} />
      </div>
    </div>
  );
}
