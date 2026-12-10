/**
 * Facture à date remise à l'élève pour ses parents (modèle Word « Facture de Paiement »).
 * Pour chaque prestation de scolarité : ce qui est réglé (et quand), ce qui est dû à la date
 * de la facture (mois déjà commencés) et le solde sur l'année.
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
  /** Reste à payer sur cette prestation si elle est déjà échue à la date de la facture. */
  dueToDate: number;
  /** Reste à payer sur cette prestation pour l'année. */
  annualBalance: number;
  exempt: boolean;
}

export interface Invoice {
  rows: InvoiceRow[];
  totals: { paid: number; dueToDate: number; annualBalance: number };
}

const ORDER: Record<string, number> = { FRAIS_GENERAUX: 0, COURS_VACANCES: 1, SCOLARITE: 2 };

function dayLabel(d: Date) {
  const iso = d.toISOString().slice(0, 10);
  const [y, m, day] = iso.split("-");
  return `${day}/${m}/${y}`;
}

function labelOf(s: InvoiceScheduleInput) {
  if (s.category === "FRAIS_GENERAUX") return "Frais Généraux";
  if (s.category === "COURS_VACANCES") return "Cours de vacances";
  return s.periodLabel;
}

/** `day` au format AAAA-MM-JJ. */
export function buildInvoice(schedules: InvoiceScheduleInput[], day: string): Invoice {
  const month = day.slice(0, 7);
  const selected = schedules
    .filter((s) => s.category in ORDER)
    .filter((s) => !(s.category === "COURS_VACANCES" && s.status === "NON_APPLICABLE"))
    .sort((a, b) => ORDER[a.category] - ORDER[b.category] || a.sortOrder - b.sortOrder);

  const rows = selected.map<InvoiceRow>((s) => {
    const counted = s.allocations.filter(
      (a) => a.paymentStatus === "VALIDE" && a.effectiveDate.toISOString().slice(0, 10) <= day
    );
    const paid = counted.reduce((t, a) => t + a.amount, 0);
    const last = counted.reduce<Date | null>((d, a) => (!d || a.effectiveDate > d ? a.effectiveDate : d), null);
    const exempt = s.status === "EXONERE" && paid === 0;
    const rest = Math.max(0, s.expectedAmount - paid);
    // Frais généraux et cours de vacances sont dus dès l'inscription ; une mensualité, dès le début de son mois.
    const isDue = s.category !== "SCOLARITE" || s.periodCode <= month;
    return {
      label: labelOf(s),
      paid,
      paidDateLabel: last ? dayLabel(last) : "",
      dueToDate: exempt || !isDue ? 0 : rest,
      annualBalance: exempt ? 0 : rest,
      exempt,
    };
  });

  return {
    rows,
    totals: {
      paid: rows.reduce((t, r) => t + r.paid, 0),
      dueToDate: rows.reduce((t, r) => t + r.dueToDate, 0),
      annualBalance: rows.reduce((t, r) => t + r.annualBalance, 0),
    },
  };
}
