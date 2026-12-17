import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { updateRubricLists } from "@/lib/domain/settings";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

beforeAll(async () => {
  await updateRubricLists({ customAnnexRubrics: ["Fournitures scolaires", "Sortie pédagogique"] });
});
afterAll(async () => {
  await updateRubricLists({ customAnnexRubrics: [] });
});

async function payAutre(label: string | undefined) {
  const user = await getTestUser();
  const { schoolYear, enrollment } = await createTestEnrollment();
  return prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      schoolYearId: schoolYear.id,
      cashierId: user.id,
      cashierName: user.name,
      paymentDate: new Date(),
      paymentMethod: "ESPECES",
      allocations: [],
      annexLines: [{ enrollmentId: enrollment.id, rubric: "AUTRE", label, amount: 7500 }],
    })
  );
}

describe("Autres paiements des élèves : rubriques ajoutées dans Paramètres", () => {
  it("enregistre la ligne avec le nom de la rubrique, tel qu'écrit dans Paramètres", async () => {
    const payment = await payAutre("  fournitures   SCOLAIRES ");
    const line = await prisma.annexLine.findFirstOrThrow({ where: { paymentId: payment.id } });
    expect(line.rubric).toBe("AUTRE");
    expect(line.label).toBe("Fournitures scolaires");
    expect(payment.receipts.map((r) => r.receiptType)).toEqual(["AUTRE"]);
  });

  it("refuse une rubrique qui n'est pas dans Paramètres, ou sans nom", async () => {
    await expect(payAutre("Loterie")).rejects.toThrow("Rubrique inconnue");
    await expect(payAutre(undefined)).rejects.toThrow("Rubrique inconnue");
  });
});
