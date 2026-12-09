import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

vi.mock("@/lib/auth/session", async (orig) => {
  const mod = await orig<typeof import("@/lib/auth/session")>();
  return {
    ...mod,
    requireSessionUser: async () => ({ id: "x", username: "t", name: "T", mustChangePassword: false }),
  };
});

describe("Confidentialité des réponses API", () => {
  it("le dossier élève ne renvoie jamais l'empreinte du mot de passe du caissier", async () => {
    const { schoolYear, enrollment, find } = await createTestEnrollment();
    const user = await getTestUser();
    await prisma.$transaction((tx) =>
      recordPaymentWithSeparatedReceipts(tx, {
        schoolYearId: schoolYear.id,
        cashierId: user.id,
        cashierName: user.name,
        paymentMethod: "ESPECES",
        paymentDate: new Date("2026-12-04T12:00:00Z"),
        allocations: [{ feeScheduleId: find("SCOLARITE", "2026-10").id, amount: 45000 }],
      })
    );
    const { GET } = await import("@/app/api/students/[id]/route");
    const res = await GET(new Request("http://x"), { params: Promise.resolve({ id: enrollment.id }) });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Caisse Test");
    expect(text).not.toContain("passwordHash");
  });
});
