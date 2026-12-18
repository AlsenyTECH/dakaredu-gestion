import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { receiptQrDataUrl } from "@/lib/receipts/print";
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
  const qrDataUrl = await receiptQrDataUrl(receipt.verificationToken);
  const cancelled = receipt.status === "ANNULE";
  // Reçu antérieur : rattaché au paiement repris de la fiche, qui ne s'annule pas.
  const isRetro = receipt.payment.paymentMethod === "REPRISE_EXCEL";
  const siblings = isRetro ? [] : receipt.payment.receipts.filter((r) => r.id !== receipt.id);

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
          ) : isRetro ? (
            <p className="lead">Duplicata du reçu du {snapshot.retro?.paymentDateText ?? formatDateFR(receipt.issuedAt)}.</p>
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
          cancellable={!isRetro}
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
