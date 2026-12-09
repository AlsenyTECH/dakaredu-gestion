/** Les dates de paiement sont enregistrées à 12:00 UTC ; Dakar est en UTC toute l'année. */
export function todayISO(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function parseDayParam(value: string | null | undefined): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    return value;
  }
  return todayISO();
}

export function dayRangeUTC(day: string): { start: Date; end: Date } {
  const start = new Date(`${day}T00:00:00Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}
