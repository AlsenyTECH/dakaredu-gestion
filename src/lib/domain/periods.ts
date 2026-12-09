import { TEN_MONTH_PERIODS } from "./constants";

/**
 * Période du calendrier de 10 mois correspondant à une date.
 * Août et septembre restent rattachés au mois d'avance (Juillet).
 */
export function currentPeriodCode(date: Date = new Date()): string {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  let code = TEN_MONTH_PERIODS[0].periodCode;
  for (const p of TEN_MONTH_PERIODS) {
    if (p.periodCode <= key) code = p.periodCode;
  }
  return code;
}

export function isPeriodDue(periodCode: string, date: Date = new Date()): boolean {
  return periodCode <= currentPeriodCode(date);
}
