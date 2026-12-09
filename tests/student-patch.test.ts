import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

vi.mock("@/lib/auth/session", async (orig) => {
  const mod = await orig<typeof import("@/lib/auth/session")>();
  return {
    ...mod,
    requireSessionUser: async () => {
      const u = await (await import("./helpers/fixtures")).getTestUser();
      return { id: u.id, username: u.username, name: u.name, mustChangePassword: false };
    },
  };
});

async function patch(id: string, body: unknown) {
  const { PATCH } = await import("@/app/api/students/[id]/route");
  return PATCH(
    new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) }
  );
}

describe("Inscription au transport depuis la page Transport", () => {
  it("abonne l'élève sans toucher aux frais généraux exonérés ni aux mensualités", async () => {
    await getTestUser();
    const { enrollment, find } = await createTestEnrollment({ transportMonthlyFee: 0 });
    const fg = find("FRAIS_GENERAUX", "FRAIS_GEN");
    await prisma.feeSchedule.update({ where: { id: fg.id }, data: { expectedAmount: 0, status: "EXONERE" } });
    const dec = find("SCOLARITE", "2026-12");
    await prisma.feeSchedule.update({ where: { id: dec.id }, data: { expectedAmount: 40000 } });

    const res = await patch(enrollment.id, {
      transportZone: "PERSONNALISE",
      transportMonthlyFee: 30000,
      activeTransportPeriodCodes: ["2026-12", "2027-01"],
    });
    expect(res.status).toBe(200);

    const after = await prisma.feeSchedule.findMany({ where: { enrollmentId: enrollment.id } });
    const get = (c: string, p: string) => after.find((s) => s.category === c && s.periodCode === p)!;
    expect(get("FRAIS_GENERAUX", "FRAIS_GEN").status).toBe("EXONERE");
    expect(get("SCOLARITE", "2026-12").expectedAmount).toBe(40000);
    expect(get("TRANSPORT", "2026-12")).toMatchObject({ expectedAmount: 30000, status: "NON_PAYE" });
    expect(get("TRANSPORT", "2026-11")).toMatchObject({ expectedAmount: 0, status: "NON_APPLICABLE" });
  });
});

describe("Modification du tarif d'un élève", () => {
  it("garde les frais généraux exonérés quand on change la mensualité", async () => {
    const { enrollment, find } = await createTestEnrollment({ transportMonthlyFee: 0 });
    const fg = find("FRAIS_GENERAUX", "FRAIS_GEN");
    await prisma.feeSchedule.update({ where: { id: fg.id }, data: { expectedAmount: 0, status: "EXONERE" } });
    const res = await patch(enrollment.id, { customMonthlyTuition: 40000 });
    expect(res.status).toBe(200);
    const after = await prisma.feeSchedule.findMany({ where: { enrollmentId: enrollment.id } });
    expect(after.find((s) => s.category === "FRAIS_GENERAUX")!.status).toBe("EXONERE");
    expect(after.find((s) => s.periodCode === "2026-12" && s.category === "SCOLARITE")!.expectedAmount).toBe(40000);
  });
});
