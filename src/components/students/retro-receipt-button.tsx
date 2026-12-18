"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

/** Établit le reçu d'un versement antérieur, puis l'ouvre pour impression. */
export function RetroReceiptButton({
  enrollmentId,
  day,
  receiptType,
}: {
  enrollmentId: string;
  day: string;
  receiptType: "SCOLARITE" | "TRANSPORT";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function establish() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ receipt: { id: string } }>("/api/receipts/retro", { body: { enrollmentId, day, receiptType } });
      router.push(`/recus/${res.receipt.id}?imprimer=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-sm" onClick={establish} disabled={busy}>
        {busy ? "Établissement…" : "Établir le duplicata"}
      </button>
      {error && (
        <span className="error-text small" role="alert" style={{ display: "block" }}>
          {error}
        </span>
      )}
    </>
  );
}
