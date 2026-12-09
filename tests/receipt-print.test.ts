import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { getPaymentReceiptsForPrint } from "@/lib/receipts/print";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

describe("Impression des reçus d'un paiement depuis la caisse", () => {
  it("rend tous les reçus du paiement, Scolarité d'abord, chacun avec son QR code", async () => {
    const { schoolYear, enrollment, find } = await createTestEnrollment();
    const user = await getTestUser();
    const payment = await prisma.$transaction((tx) =>
      recordPaymentWithSeparatedReceipts(tx, {
        schoolYearId: schoolYear.id,
        cashierId: user.id,
        cashierName: user.name,
        paymentDate: new Date("2026-12-04T12:00:00Z"),
        paymentMethod: "ESPECES",
        allocations: [
          { feeScheduleId: find("TRANSPORT", "2026-10").id, amount: 30000 },
          { feeScheduleId: find("SCOLARITE", "2026-10").id, amount: 45000 },
        ],
        annexLines: [{ enrollmentId: enrollment.id, rubric: "UNIFORME", amount: 5000 }],
      })
    );

    const docs = await getPaymentReceiptsForPrint(payment.id);
    expect(docs).not.toBeNull();
    expect(docs!.map((d) => d.snapshot.receiptType)).toEqual(["SCOLARITE", "TRANSPORT", "AUTRE"]);
    for (const d of docs!) {
      expect(d.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);
      expect(d.cancelled).toBe(false);
    }
  });

  it("renvoie null pour un paiement inconnu", async () => {
    expect(await getPaymentReceiptsForPrint("paiement-inexistant")).toBeNull();
  });
});
