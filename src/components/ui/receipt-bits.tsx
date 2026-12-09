import type { ReceiptType } from "@prisma/client";

const TYPE_LABELS: Record<ReceiptType, string> = {
  SCOLARITE: "Scolarité",
  TRANSPORT: "Transport",
  AUTRE: "Autre paiement",
};

export function ReceiptTypeLabel({ type, cancelled }: { type: ReceiptType; cancelled?: boolean }) {
  return (
    <span>
      {TYPE_LABELS[type]}
      {cancelled && (
        <>
          {" "}
          <span className="st st-danger">Annulé</span>
        </>
      )}
    </span>
  );
}

export function receiptStudentName(s: { firstName: string; lastName: string }) {
  return `${s.firstName} ${s.lastName}`;
}
