import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { cancelOtherIncome, createOtherIncome } from "@/lib/domain/other-income";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { getTestUser } from "./helpers/fixtures";

const day = new Date(`${2100 + Math.floor(Math.random() * 7000)}-05-06T12:00:00Z`);

async function base() {
  const user = await getTestUser();
  return {
    incomeDate: day,
    rubric: "Location des locaux",
    payerName: "Société Kër Gi",
    designation: "Loyer de mai",
    amount: 150000,
    paymentMethod: "ESPECES" as const,
    userId: user.id,
    userName: user.name,
    schoolYearLabel: "2026/2027",
  };
}

describe("Autres recettes", () => {
  it("enregistre une recette avec un reçu de la série officielle au nom du payeur", async () => {
    const income = await prisma.$transaction(async (tx) => createOtherIncome(tx, await base()));
    const ym = `${day.getUTCFullYear()}05`;
    expect(income.receiptNumber).toMatch(new RegExp(`^${ym}\\d{4}$`));
    const snap = income.snapshotData as unknown as ReceiptSnapshotData;
    expect(snap.payer).toEqual({ name: "Société Kër Gi", rubric: "Location des locaux" });
    expect(snap.receiptType).toBe("AUTRE");
    expect(snap.otherLines).toEqual([{ designation: "Loyer de mai", amount: 150000 }]);
    expect(snap.paidTodayAmount).toBe(150000);
    expect(snap.receiptNumber).toBe(income.receiptNumber);
    const log = await prisma.auditLog.findFirst({ where: { entityId: income.id, action: "OTHER_INCOME_CREATED" } });
    expect(log).not.toBeNull();
  });

  it("refuse une rubrique absente des Paramètres et un montant nul", async () => {
    const b = await base();
    await expect(prisma.$transaction((tx) => createOtherIncome(tx, { ...b, rubric: "Loterie" }))).rejects.toThrow(
      "Rubrique inconnue"
    );
    await expect(prisma.$transaction((tx) => createOtherIncome(tx, { ...b, amount: 0 }))).rejects.toThrow("montant");
    await expect(prisma.$transaction((tx) => createOtherIncome(tx, { ...b, payerName: " " }))).rejects.toThrow(
      "payeur"
    );
  });

  it("annule une recette une seule fois, avec un motif", async () => {
    const b = await base();
    const income = await prisma.$transaction((tx) => createOtherIncome(tx, b));
    await expect(prisma.$transaction((tx) => cancelOtherIncome(tx, income.id, b.userId, ""))).rejects.toThrow("motif");
    await prisma.$transaction((tx) => cancelOtherIncome(tx, income.id, b.userId, "Erreur de saisie"));
    const after = await prisma.otherIncome.findUniqueOrThrow({ where: { id: income.id } });
    expect(after.status).toBe("ANNULE");
    expect(after.cancelReason).toBe("Erreur de saisie");
    await expect(
      prisma.$transaction((tx) => cancelOtherIncome(tx, income.id, b.userId, "Encore"))
    ).rejects.toThrow("déjà annulée");
  });
});
