"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer, FileDown, Ban } from "lucide-react";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { ReceiptPaper } from "./receipt-paper";

interface ReceiptViewerClientProps {
  receiptId: string;
  paymentId: string;
  snapshot: ReceiptSnapshotData;
  qrDataUrl: string;
  isCancelled: boolean;
  cancelReason: string | null;
  isAdmin: boolean;
}

export function ReceiptViewerClient({
  receiptId,
  paymentId,
  snapshot,
  qrDataUrl,
  isCancelled,
  cancelReason,
  isAdmin,
}: ReceiptViewerClientProps) {
  const router = useRouter();
  const [doubleCopy, setDoubleCopy] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  async function handleCancelPayment(e: React.FormEvent) {
    e.preventDefault();
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/payments/${paymentId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCancelError(data.error || "Erreur lors de l'annulation.");
        setCancelling(false);
        return;
      }
      setShowCancelModal(false);
      router.refresh();
    } catch {
      setCancelError("Erreur réseau.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Barre d'actions masquée à l'impression */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <Link
            href="/recus"
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour au journal des reçus</span>
          </Link>
          <h1 className="tabular-nums text-[24px] font-semibold text-slate-900">
            Reçu officiel N° {snapshot.receiptNumber}
          </h1>
          {isCancelled && (
            <p className="mt-1 text-xs font-medium text-rose-700">
              Statut : ANNULÉ {cancelReason ? `(${cancelReason})` : ""}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={doubleCopy}
              onChange={(e) => setDoubleCopy(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#134596]"
            />
            <span>2 exemplaires (Parent + Souche)</span>
          </label>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimer</span>
          </button>

          <a
            href={`/api/receipts/${receiptId}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678]"
          >
            <FileDown className="h-4 w-4" />
            <span>Télécharger PDF</span>
          </a>

          {isAdmin && !isCancelled && (
            <button
              type="button"
              onClick={() => setShowCancelModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Annuler</span>
            </button>
          )}
        </div>
      </div>

      {/* Zone d'impression */}
      <div className="print-only-area mx-auto max-w-[794px] space-y-6">
        <ReceiptPaper
          snapshot={snapshot}
          qrDataUrl={qrDataUrl}
          isCancelled={isCancelled}
          copyLabel={doubleCopy ? "Exemplaire Parent / Élève" : undefined}
          compact={doubleCopy}
        />

        {doubleCopy && (
          <>
            <div className="border-t border-dashed border-slate-400" />
            <ReceiptPaper
              snapshot={snapshot}
              qrDataUrl={qrDataUrl}
              isCancelled={isCancelled}
              copyLabel="Souche Comptabilité"
              compact
            />
          </>
        )}
      </div>

      {/* Modal Annulation ADMIN */}
      {showCancelModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Annulation comptable du reçu {snapshot.receiptNumber}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              L&apos;annulation est irréversible et tracée dans le journal d&apos;audit. Les soldes de l&apos;élève seront recalculés automatiquement.
            </p>
            <form onSubmit={handleCancelPayment} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Motif obligatoire *
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex: Erreur de montant saisi (50 000 au lieu de 45 000)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>
              {cancelError && (
                <p className="text-xs font-medium text-rose-700">{cancelError}</p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
                >
                  {cancelling ? "Annulation..." : "Confirmer l'annulation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
