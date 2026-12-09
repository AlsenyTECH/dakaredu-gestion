export function formatCFA(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat("fr-FR").format(safe).replace(/\u202f|\u00a0/g, " ")} F CFA`;
}

export function formatAmountPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat("fr-FR").format(safe).replace(/\u202f|\u00a0/g, " ");
}

export function formatDateFR(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

export function formatDateSlashFR(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`;
}

const FRENCH_MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export function formatLongDateDakar(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return `Dakar, le ${d.getUTCDate()} ${FRENCH_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function getMonthGroupLabelForDate(date: Date): string {
  const m = date.getUTCMonth() + 1;
  switch (m) {
    case 7:
      return "A-juillet";
    case 8:
      return "B-Aout";
    case 9:
      return "C-Septembre";
    case 10:
      return "D-Octobre";
    case 11:
      return "E-Novembre";
    case 12:
      return "F-Décembre";
    case 1:
      return "G-Janvier";
    case 2:
      return "H-Février";
    case 3:
      return "I-Mars";
    case 4:
      return "J-Avril";
    case 5:
      return "K-Mai";
    case 6:
      return "L-Juin";
    default:
      return "";
  }
}
