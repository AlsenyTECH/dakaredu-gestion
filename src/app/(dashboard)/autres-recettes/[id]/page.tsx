import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { receiptQrDataUrl } from "@/lib/receipts/print";
import { ReceiptSheet } from "@/components/print/receipt-sheet";
import { OtherIncomeActions } from "@/components/other-income/other-income-actions";
import { formatDateFR } from "@/lib/domain/formatters";

export const metadata: Metadata = { title: "Reçu de recette" };
export const dynamic = "force-dynamic";

export default async function OtherIncomeReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ imprimer?: string }>;
}) {
  const { id } = await params;
  const { imprimer } = await searchParams;
  const income = await prisma.otherIncome.findUnique({
    where: { id },
    include: { cancelledBy: { select: { name: true } } },
  });
  if (!income) notFound();

  const snapshot = income.snapshotData as unknown as ReceiptSnapshotData;
  const qrDataUrl = await receiptQrDataUrl(income.verificationToken);
  const cancelled = income.status === "ANNULE";
  const day = income.incomeDate.toISOString().slice(0, 10);

  return (
    <div className="page" style={{ maxWidth: "none" }}>
      <header className="page-head no-print">
        <div>
          <p className="small" style={{ margin: 0 }}>
            <Link className="link" href={`/autres-recettes?jour=${day}`}>
              Autres recettes
            </Link>
          </p>
          <h1 className="h1 num">Reçu n° {income.receiptNumber}</h1>
          {cancelled ? (
            <p className="lead">
              <span className="st st-danger">Annulée</span> le {formatDateFR(income.cancelledAt)}
              {income.cancelledBy ? ` par ${income.cancelledBy.name}` : ""} — motif : {income.cancelReason}
            </p>
          ) : (
            <p className="lead">
              {income.rubric} · {income.payerName}
              {income.observations ? ` · ${income.observations}` : ""}
            </p>
          )}
        </div>
        <OtherIncomeActions id={income.id} cancelled={cancelled} autoPrint={imprimer === "1" && !cancelled} />
      </header>
      <div className="a4-stage print-root">
        <ReceiptSheet snapshot={snapshot} qrDataUrl={qrDataUrl} isCancelled={cancelled} />
      </div>
    </div>
  );
}
