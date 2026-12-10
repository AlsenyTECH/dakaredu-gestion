import { describe, expect, it } from "vitest";
import { buildInvoice, type InvoiceScheduleInput } from "@/lib/domain/invoice";

const paidOn = (day: string, amount: number, status: "VALIDE" | "ANNULE" = "VALIDE") => ({
  amount,
  effectiveDate: new Date(`${day}T12:00:00Z`),
  paymentStatus: status,
});

function sched(
  category: InvoiceScheduleInput["category"],
  periodCode: string,
  periodLabel: string,
  sortOrder: number,
  expectedAmount: number,
  allocations: ReturnType<typeof paidOn>[] = [],
  status = "NON_PAYE"
): InvoiceScheduleInput {
  return { category, periodCode, periodLabel, sortOrder, expectedAmount, status, allocations };
}

const year = [
  sched("FRAIS_GENERAUX", "FRAIS_GEN", "Frais Généraux", 0, 60000, [paidOn("2026-08-21", 60000)]),
  sched("SCOLARITE", "2026-07", "Scolarité Juillet 2026", 1, 40000, [paidOn("2026-07-05", 40000)]),
  sched("SCOLARITE", "2026-10", "Scolarité Octobre 2026", 2, 40000, [paidOn("2026-10-03", 25000)]),
  sched("SCOLARITE", "2026-11", "Scolarité Novembre 2026", 3, 40000),
  sched("SCOLARITE", "2026-12", "Scolarité Décembre 2026", 4, 40000),
  sched("SCOLARITE", "2027-01", "Scolarité Janvier 2027", 5, 40000),
  sched("TRANSPORT", "2026-10", "TRANSPORT OCTOBRE 2026", 2, 25000),
];

describe("Facture à date", () => {
  it("liste frais généraux et mensualités, sans le transport", () => {
    const inv = buildInvoice(year, "2026-12-08");
    expect(inv.rows.map((r) => r.label)).toEqual([
      "Frais Généraux",
      "Scolarité Juillet 2026",
      "Scolarité Octobre 2026",
      "Scolarité Novembre 2026",
      "Scolarité Décembre 2026",
      "Scolarité Janvier 2027",
    ]);
  });

  it("compte dû à date les mois commencés, et le solde annuel sur toute l'année", () => {
    const inv = buildInvoice(year, "2026-12-08");
    const by = Object.fromEntries(inv.rows.map((r) => [r.label, r]));
    expect(by["Scolarité Octobre 2026"]).toMatchObject({ paid: 25000, paidDateLabel: "03/10/2026", dueToDate: 15000, annualBalance: 15000 });
    expect(by["Scolarité Décembre 2026"]).toMatchObject({ paid: 0, paidDateLabel: "", dueToDate: 40000, annualBalance: 40000 });
    expect(by["Scolarité Janvier 2027"]).toMatchObject({ dueToDate: 0, annualBalance: 40000 });
    expect(inv.totals).toEqual({ paid: 125000, dueToDate: 95000, annualBalance: 135000 });
  });

  it("ignore les versements postérieurs à la date de la facture et les paiements annulés", () => {
    const rows = [
      sched("SCOLARITE", "2026-11", "Scolarité Novembre 2026", 3, 40000, [
        paidOn("2026-11-02", 10000, "ANNULE"),
        paidOn("2026-11-05", 20000),
        paidOn("2026-12-20", 20000),
      ]),
    ];
    const inv = buildInvoice(rows, "2026-12-08");
    expect(inv.rows[0]).toMatchObject({ paid: 20000, paidDateLabel: "05/11/2026", dueToDate: 20000, annualBalance: 20000 });
  });

  it("marque un mois exonéré sans rien demander", () => {
    const rows = [sched("SCOLARITE", "2026-10", "Scolarité Octobre 2026", 2, 0, [], "EXONERE")];
    const inv = buildInvoice(rows, "2026-12-08");
    expect(inv.rows[0]).toMatchObject({ exempt: true, dueToDate: 0, annualBalance: 0 });
  });

  it("ajoute le cours de vacances seulement s'il concerne l'élève", () => {
    const rows = [
      sched("COURS_VACANCES", "VACANCES", "Cours de vacances", 0, 0, [], "NON_APPLICABLE"),
      sched("FRAIS_GENERAUX", "FRAIS_GEN", "Frais Généraux", 0, 60000),
    ];
    expect(buildInvoice(rows, "2026-12-08").rows.map((r) => r.label)).toEqual(["Frais Généraux"]);
    rows[0] = sched("COURS_VACANCES", "VACANCES", "Cours de vacances", 0, 25000, [paidOn("2026-07-10", 25000)]);
    expect(buildInvoice(rows, "2026-12-08").rows.map((r) => r.label)).toEqual(["Frais Généraux", "Cours de vacances"]);
  });
});
