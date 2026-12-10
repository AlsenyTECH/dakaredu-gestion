/**
 * Facture à date remise à l'élève pour ses parents (modèle Word « Facture de Paiement »).
 * Prestations échues à la date de la facture (frais généraux, cours de vacances, mensualités et
 * transport des mois déjà commencés) : ce qui est réglé, quand, et ce qui reste dû.
 */

export interface InvoiceScheduleInput {
  category: "FRAIS_GENERAUX" | "COURS_VACANCES" | "SCOLARITE" | "TRANSPORT";
  periodCode: string;
  periodLabel: string;
  sortOrder: number;
  expectedAmount: number;
  status: string;
  allocations: { amount: number; effectiveDate: Date; paymentStatus: string }[];
}

export interface InvoiceRow {
  label: string;
  /** Réglé jusqu'à la date de la facture. */
  paid: number;
  /** Date du dernier règlement (JJ/MM/AAAA), vide si rien n'est réglé. */
  paidDateLabel: string;
  /** Reste à payer sur cette prestation à la date de la facture. */
  dueToDate: number;
  exempt: boolean;
}

export interface Invoice {
  rows: InvoiceRow[];
  totals: { paid: number; dueToDate: number };
}

const ORDER: Record<string, number> = { FRAIS_GENERAUX: 0, COURS_VACANCES: 1, SCOLARITE: 2, TRANSPORT: 3 };

const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

function dayLabel(d: Date) {
  const iso = d.toISOString().slice(0, 10);
  const [y, m, day] = iso.split("-");
  return `${day}/${m}/${y}`;
}

function labelOf(s: InvoiceScheduleInput) {
  if (s.category === "FRAIS_GENERAUX") return "Frais Généraux";
  if (s.category === "COURS_VACANCES") return "Cours de vacances";
  if (s.category === "TRANSPORT") {
    const [y, m] = s.periodCode.split("-");
    return `Transport ${MONTHS[Number(m) - 1]} ${y}`;
  }
  return s.periodLabel;
}

/** `day` au format AAAA-MM-JJ. */
export function buildInvoice(schedules: InvoiceScheduleInput[], day: string): Invoice {
  const month = day.slice(0, 7);
  const selected = schedules
    .filter((s) => s.category in ORDER)
    .filter((s) => !(s.category === "COURS_VACANCES" && s.status === "NON_APPLICABLE"))
    // Transport : seulement les mois d'abonnement (ou déjà réglés)
    .filter(
      (s) =>
        !(
          s.category === "TRANSPORT" &&
          s.status === "NON_APPLICABLE" &&
          !s.allocations.some((a) => a.paymentStatus === "VALIDE")
        )
    )
    // Frais généraux et cours de vacances sont dus dès l'inscription ; un mois, dès le 1er du mois.
    .filter((s) => (s.category !== "SCOLARITE" && s.category !== "TRANSPORT") || s.periodCode <= month)
    .sort((a, b) => ORDER[a.category] - ORDER[b.category] || a.sortOrder - b.sortOrder);

  const rows = selected.map<InvoiceRow>((s) => {
    const counted = s.allocations.filter(
      (a) => a.paymentStatus === "VALIDE" && a.effectiveDate.toISOString().slice(0, 10) <= day
    );
    const paid = counted.reduce((t, a) => t + a.amount, 0);
    const last = counted.reduce<Date | null>((d, a) => (!d || a.effectiveDate > d ? a.effectiveDate : d), null);
    const exempt = s.status === "EXONERE" && paid === 0;
    return {
      label: labelOf(s),
      paid,
      paidDateLabel: last ? dayLabel(last) : "",
      dueToDate: exempt ? 0 : Math.max(0, s.expectedAmount - paid),
      exempt,
    };
  });

  return {
    rows,
    totals: {
      paid: rows.reduce((t, r) => t + r.paid, 0),
      dueToDate: rows.reduce((t, r) => t + r.dueToDate, 0),
    },
  };
}
