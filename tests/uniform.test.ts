import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import {
  DEFAULT_UNIFORM_PRICES,
  buildUniformLines,
  getUniformPrices,
  updateUniformPrices,
} from "@/lib/domain/uniform";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

const day = new Date("2026-12-04T12:00:00Z");

describe("Uniforme : calcul des lignes", () => {
  it("vend le pack complet à 70 000", () => {
    expect(buildUniformLines([{ code: "PACK", quantity: 1 }], DEFAULT_UNIFORM_PRICES)).toEqual([
      { label: "UNIFORME – Pack complet", amount: 70000 },
    ]);
  });

  it("détaille chaque article avec sa quantité, aux prix du tarif", () => {
    const lines = buildUniformLines(
      [
        { code: "PANTALON", quantity: 2 },
        { code: "LACOSTE", quantity: 1 },
        { code: "SPORT", quantity: 1 },
      ],
      DEFAULT_UNIFORM_PRICES
    );
    expect(lines).toEqual([
      { label: "UNIFORME – Pantalon × 2", amount: 12000 },
      { label: "UNIFORME – Lacoste", amount: 6000 },
      { label: "UNIFORME – Tenue de sport", amount: 20000 },
    ]);
  });

  it("a les prix de l'école par défaut", () => {
    expect(DEFAULT_UNIFORM_PRICES).toEqual({
      PACK: 70000,
      PANTALON: 6000,
      LACOSTE: 6000,
      TSHIRT: 4000,
      SPORT: 20000,
      PULL: 15000,
    });
  });

  it("regroupe un article choisi deux fois", () => {
    expect(
      buildUniformLines(
        [
          { code: "TSHIRT", quantity: 1 },
          { code: "TSHIRT", quantity: 2 },
        ],
        DEFAULT_UNIFORM_PRICES
      )
    ).toEqual([{ label: "UNIFORME – T-shirt × 3", amount: 12000 }]);
  });

  it("refuse un article inconnu ou une quantité invalide", () => {
    expect(() => buildUniformLines([{ code: "CHAPEAU" as never, quantity: 1 }], DEFAULT_UNIFORM_PRICES)).toThrow(
      "Article d'uniforme inconnu"
    );
    expect(() => buildUniformLines([{ code: "PULL", quantity: 0 }], DEFAULT_UNIFORM_PRICES)).toThrow("quantité");
    expect(() => buildUniformLines([{ code: "PULL", quantity: 1.5 }], DEFAULT_UNIFORM_PRICES)).toThrow("quantité");
  });
});

describe("Uniforme : tarif modifiable", () => {
  it("garde les prix enregistrés et revient au tarif par défaut", async () => {
    await updateUniformPrices({ ...DEFAULT_UNIFORM_PRICES, PULL: 16000 });
    expect((await getUniformPrices()).PULL).toBe(16000);
    await updateUniformPrices(DEFAULT_UNIFORM_PRICES);
    expect(await getUniformPrices()).toEqual(DEFAULT_UNIFORM_PRICES);
  });

  it("refuse un prix nul ou négatif", async () => {
    await expect(updateUniformPrices({ ...DEFAULT_UNIFORM_PRICES, PACK: 0 })).rejects.toThrow("prix");
  });
});

describe("Uniforme : encaissement", () => {
  it("imprime les articles sur le reçu Autre, aux prix du serveur", async () => {
    const { schoolYear, enrollment, find } = await createTestEnrollment();
    const user = await getTestUser();
    const result = await prisma.$transaction((tx) =>
      recordPaymentWithSeparatedReceipts(tx, {
        schoolYearId: schoolYear.id,
        cashierId: user.id,
        cashierName: user.name,
        paymentDate: day,
        paymentMethod: "ESPECES",
        allocations: [{ feeScheduleId: find("SCOLARITE", "2026-10").id, amount: 45000 }],
        uniform: {
          enrollmentId: enrollment.id,
          items: [
            { code: "PANTALON", quantity: 2 },
            { code: "PULL", quantity: 1 },
          ],
        },
      })
    );
    expect(result.totalAmount).toBe(45000 + 12000 + 15000);
    const autre = result.receipts.find((r) => r.receiptType === "AUTRE")!;
    expect(autre.amount).toBe(27000);
    const snap = autre.snapshotData as unknown as ReceiptSnapshotData;
    expect(snap.otherLines).toEqual([
      { designation: "UNIFORME – Pantalon × 2", amount: 12000 },
      { designation: "UNIFORME – Pull", amount: 15000 },
    ]);
    const lines = await prisma.annexLine.findMany({ where: { paymentId: result.id } });
    expect(lines.every((l) => l.rubric === "UNIFORME")).toBe(true);
  });

  it("accepte un encaissement d'uniforme seul (pack)", async () => {
    const { schoolYear, enrollment } = await createTestEnrollment();
    const user = await getTestUser();
    const result = await prisma.$transaction((tx) =>
      recordPaymentWithSeparatedReceipts(tx, {
        schoolYearId: schoolYear.id,
        cashierId: user.id,
        cashierName: user.name,
        paymentDate: day,
        paymentMethod: "WAVE",
        externalRef: "W-1",
        allocations: [],
        uniform: { enrollmentId: enrollment.id, items: [{ code: "PACK", quantity: 1 }] },
      })
    );
    expect(result.receipts).toHaveLength(1);
    expect(result.receipts[0].amount).toBe(70000);
  });
});
