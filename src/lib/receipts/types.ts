export interface ScolariteSnapshotRow {
  periodCode: string;
  label: string;
  cumulativePaidAmount: number;
  /** Montant déjà réglé avant ce reçu (= cumul − payé ce jour). */
  previouslyPaidAmount: number;
  paidTodayAmount: number;
  dateLabel: string;
  isExempt: boolean;
}

export interface TransportSnapshotLine {
  periodCode: string;
  designation: string;
  amount: number;
  dateLabel: string;
}

export interface ReceiptSnapshotData {
  version: 1;
  receiptNumber: string;
  receiptType: "SCOLARITE" | "TRANSPORT" | "AUTRE";
  schoolYearLabel: string;
  issuedAtIso: string;
  dateHeaderText: string; // ex: "Dakar, le 8 Décembre 2026"
  student: {
    matricule: string;
    firstName: string;
    lastName: string;
    className: string;
    birthDateText: string;
    birthPlace: string;
  };
  paymentMethodLabel: string;
  externalRef?: string | null;
  cashierName: string;
  paidTodayAmount: number;
  cumulativeTotalAmount: number;
  verificationToken: string;
  // Rempli pour receiptType === "SCOLARITE" (Option 2 : récapitulatif annuel à jour)
  scolariteRows?: ScolariteSnapshotRow[];
  vacationCourseRow?: {
    amount: number;
    previouslyPaidAmount?: number;
    paidTodayAmount: number;
    dateLabel: string;
  } | null;
  // Rempli pour receiptType === "TRANSPORT"
  transportLines?: TransportSnapshotLine[];
  transportZoneLabel?: string;
  // Rempli pour receiptType === "AUTRE" (uniforme, cantine, arriérés...)
  otherLines?: { designation: string; amount: number }[];
  chequeBank?: string | null;
  chequeIssuer?: string | null;
  /** Recette hors élèves : le bloc d'identité montre le payeur et la rubrique (« student » est vide). */
  payer?: { name: string; rubric: string };
  /** Reçu établi après coup pour un versement antérieur à l'application. */
  retro?: { establishedOnText: string; paymentDateText: string; paperReceiptRef?: string };
}
