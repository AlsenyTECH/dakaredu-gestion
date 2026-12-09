import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getPaymentReceiptsForPrint } from "@/lib/receipts/print";
import { ReceiptSheet } from "@/components/print/receipt-sheet";

export const metadata: Metadata = { title: "Impression du reçu" };
export const dynamic = "force-dynamic";

/**
 * Les reçus d'un paiement, seuls sur la page : la caisse charge cette page dans un cadre
 * invisible et lance l'impression sans quitter l'écran d'encaissement.
 */
export default async function PrintPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const docs = await getPaymentReceiptsForPrint(id);
  if (!docs) notFound();
  return (
    <div className="a4-stage print-root">
      {docs.map((d) => (
        <ReceiptSheet key={d.id} snapshot={d.snapshot} qrDataUrl={d.qrDataUrl} isCancelled={d.cancelled} />
      ))}
    </div>
  );
}
