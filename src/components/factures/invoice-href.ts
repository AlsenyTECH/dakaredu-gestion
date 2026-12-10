/** Adresse de la page Factures (utilisable côté serveur et navigateur). */
export type InvoiceQuery = { portee: "classe" | "eleve"; classe?: string; eleve?: string; date: string; tous?: string };

export function invoiceHref(q: InvoiceQuery) {
  const p = new URLSearchParams();
  if (q.portee === "eleve") p.set("portee", "eleve");
  if (q.classe) p.set("classe", q.classe);
  if (q.eleve) p.set("eleve", q.eleve);
  p.set("date", q.date);
  if (q.tous) p.set("tous", q.tous);
  return `/factures?${p.toString()}`;
}
