import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { cancelExpense, createExpense } from "@/lib/domain/expenses";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

const day = new Date("2026-12-04T12:00:00Z");

async function pay(input: Omit<Parameters<typeof recordPaymentWithSeparatedReceipts>[1], "schoolYearId" | "cashierId" | "cashierName" | "paymentDate"> & { schoolYearId: string }) {
  const user = await getTestUser();
  return prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      cashierId: user.id,
      cashierName: user.name,
      paymentDate: day,
      ...input,
    })
  );
}

describe("Encaissement mixte", () => {
  it("produit un reçu Scolarité, un reçu Transport et un reçu Autre pour l'uniforme", async () => {
    const { schoolYear, enrollment, find } = await createTestEnrollment();
    const result = await pay({
      schoolYearId: schoolYear.id,
      paymentMethod: "ESPECES",
      allocations: [
        { feeScheduleId: find("SCOLARITE", "2026-10").id, amount: 45000 },
        { feeScheduleId: find("TRANSPORT", "2026-10").id, amount: 30000 },
      ],
      annexLines: [{ enrollmentId: enrollment.id, rubric: "UNIFORME", amount: 5000 }],
    });
    expect(result.totalAmount).toBe(80000);
    expect(result.receipts.map((r) => r.receiptType).sort()).toEqual(["AUTRE", "SCOLARITE", "TRANSPORT"]);
    const autre = result.receipts.find((r) => r.receiptType === "AUTRE")!;
    expect(autre.amount).toBe(5000);
    const lines = await prisma.annexLine.findMany({ where: { paymentId: result.id } });
    expect(lines).toHaveLength(1);
    expect(lines[0].label).toBe("UNIFORME");
  });

  it("accepte un encaissement uniquement annexe (arriérés de scolarité 2025/2026)", async () => {
    const { schoolYear, enrollment } = await createTestEnrollment();
    const result = await pay({
      schoolYearId: schoolYear.id,
      paymentMethod: "ORANGE_MONEY",
      externalRef: "OM-123",
      allocations: [],
      annexLines: [{ enrollmentId: enrollment.id, rubric: "SCOLARITE_ANTERIEURE", amount: 20000 }],
    });
    expect(result.receipts).toHaveLength(1);
    expect(result.receipts[0].receiptType).toBe("AUTRE");
  });

  it("enregistre la banque et l'émetteur d'un chèque", async () => {
    const { schoolYear, find } = await createTestEnrollment();
    const result = await pay({
      schoolYearId: schoolYear.id,
      paymentMethod: "CHEQUE",
      externalRef: "0012345",
      chequeBank: "CBAO",
      chequeIssuer: "M. Diene",
      allocations: [{ feeScheduleId: find("SCOLARITE", "2026-11").id, amount: 45000 }],
    });
    const p = await prisma.payment.findUniqueOrThrow({ where: { id: result.id } });
    expect(p.chequeBank).toBe("CBAO");
    expect(p.chequeIssuer).toBe("M. Diene");
  });

  it("refuse le second de deux encaissements simultanés du même mois", async () => {
    const { schoolYear, find } = await createTestEnrollment();
    const sched = find("SCOLARITE", "2026-12");
    const attempt = () =>
      pay({
        schoolYearId: schoolYear.id,
        paymentMethod: "ESPECES",
        allocations: [{ feeScheduleId: sched.id, amount: 45000 }],
      });
    const results = await Promise.allSettled([attempt(), attempt(), attempt()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const after = await prisma.feeSchedule.findUniqueOrThrow({ where: { id: sched.id } });
    expect(after.paidAmount).toBe(45000);
    expect(after.status).toBe("SOLDE");
  });

  it("montre « déjà payé » et « payé ce jour » séparément sur le reçu Scolarité", async () => {
    const { schoolYear, find } = await createTestEnrollment();
    await pay({
      schoolYearId: schoolYear.id,
      paymentMethod: "ESPECES",
      allocations: [{ feeScheduleId: find("SCOLARITE", "2026-10").id, amount: 45000 }],
    });
    const second = await pay({
      schoolYearId: schoolYear.id,
      paymentMethod: "ESPECES",
      allocations: [{ feeScheduleId: find("SCOLARITE", "2026-11").id, amount: 45000 }],
    });
    const snap = second.receipts[0].snapshotData as {
      scolariteRows: { periodCode: string; label: string; previouslyPaidAmount: number; paidTodayAmount: number }[];
    };
    const oct = snap.scolariteRows.find((r) => r.periodCode === "2026-10")!;
    const nov = snap.scolariteRows.find((r) => r.periodCode === "2026-11")!;
    expect(oct).toMatchObject({ previouslyPaidAmount: 45000, paidTodayAmount: 0 });
    expect(nov).toMatchObject({ previouslyPaidAmount: 0, paidTodayAmount: 45000 });
    expect(snap.scolariteRows.find((r) => r.periodCode === "2026-07")!.label).toBe("Scolarité Juillet 2026");
  });
});

describe("Plusieurs mois à la fois", () => {
  it("regroupe trois mensualités payées ensemble sur un seul reçu Scolarité", async () => {
    const { schoolYear, find } = await createTestEnrollment();
    const result = await pay({
      schoolYearId: schoolYear.id,
      paymentMethod: "ESPECES",
      allocations: ["2026-10", "2026-11", "2026-12"].map((code) => ({
        feeScheduleId: find("SCOLARITE", code).id,
        amount: 45000,
      })),
    });
    expect(result.receipts).toHaveLength(1);
    expect(result.receipts[0].receiptType).toBe("SCOLARITE");
    expect(result.receipts[0].amount).toBe(135000);
    const snap = result.receipts[0].snapshotData as {
      scolariteRows: { periodCode: string; paidTodayAmount: number }[];
    };
    const today = snap.scolariteRows.filter((r) => r.paidTodayAmount > 0).map((r) => r.periodCode);
    expect(today).toEqual(["2026-10", "2026-11", "2026-12"]);
  });
});

describe("Dépenses", () => {
  it("enregistre puis annule une dépense avec motif, sans la supprimer", async () => {
    const user = await getTestUser();
    const e = await prisma.$transaction((tx) =>
      createExpense(tx, { expenseDate: day, designation: "FRAIS PHOTOCOPIE+IMPRESSION", amount: 5500, userId: user.id })
    );
    await prisma.$transaction((tx) => cancelExpense(tx, e.id, user.id, "Saisie en double"));
    const after = await prisma.expense.findUniqueOrThrow({ where: { id: e.id } });
    expect(after.status).toBe("ANNULE");
    expect(after.cancelReason).toBe("Saisie en double");
    await expect(prisma.$transaction((tx) => cancelExpense(tx, e.id, user.id, "Encore"))).rejects.toThrow(
      "déjà annulée"
    );
  });
});
