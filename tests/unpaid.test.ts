import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { computeUnpaid, getUnpaidReport, type UnpaidScheduleInput } from "@/lib/domain/unpaid";
import { createTestEnrollment } from "./helpers/fixtures";

const alloc = (amount: number, date: string, paymentStatus = "VALIDE") => ({
  amount,
  effectiveDate: new Date(`${date}T12:00:00Z`),
  paymentStatus,
});
const sched = (
  category: UnpaidScheduleInput["category"],
  periodCode: string,
  expectedAmount: number,
  allocations: ReturnType<typeof alloc>[] = [],
  status = "NON_PAYE"
): UnpaidScheduleInput => ({ category, periodCode, expectedAmount, status, allocations });

const schedules: UnpaidScheduleInput[] = [
  sched("FRAIS_GENERAUX", "FRAIS_GEN", 60000, [alloc(60000, "2026-07-20")], "SOLDE"),
  sched("SCOLARITE", "2026-07", 45000, [alloc(45000, "2026-12-15")], "SOLDE"),
  sched("SCOLARITE", "2026-10", 45000, [alloc(25000, "2026-11-10"), alloc(20000, "2026-11-12", "ANNULE")], "PARTIEL"),
  sched("SCOLARITE", "2026-11", 45000),
  sched("SCOLARITE", "2026-12", 45000),
  sched("SCOLARITE", "2027-01", 0, [], "EXONERE"),
  sched("SCOLARITE", "2027-02", 45000),
  // Le transport et les cours de vacances ne comptent pas dans les impayés
  sched("TRANSPORT", "2026-10", 30000),
  sched("COURS_VACANCES", "VACANCES", 25000),
];

describe("Impayés à date (frais généraux et scolarité, sans le transport)", () => {
  it("compte les mois arrivés à la date, avec ce qui était réglé à cette date", () => {
    const u = computeUnpaid(schedules, "2026-12-05");
    expect(u.items).toEqual([
      // Juillet a été réglé le 15/12 : au 05/12 il était encore dû
      { code: "2026-07", shortLabel: expect.any(String), due: 45000, partial: false },
      { code: "2026-10", shortLabel: expect.any(String), due: 20000, partial: true },
      { code: "2026-11", shortLabel: expect.any(String), due: 45000, partial: false },
      { code: "2026-12", shortLabel: expect.any(String), due: 45000, partial: false },
    ]);
    expect(u.total).toBe(155000);
  });

  it("n'inclut pas le mois qui n'a pas commencé ni un mois exonéré", () => {
    expect(computeUnpaid(schedules, "2026-11-30").total).toBe(45000 + 20000 + 45000);
    expect(computeUnpaid(schedules, "2027-01-31").items.map((i) => i.code)).not.toContain("2027-01");
    expect(computeUnpaid(schedules, "2026-12-20").items.map((i) => i.code)).not.toContain("2026-07");
  });

  it("liste par classe les seuls élèves qui doivent à la date", async () => {
    const debtor = await createTestEnrollment({ transportMonthlyFee: 0 });
    const upToDate = await createTestEnrollment({ transportMonthlyFee: 0 });
    const payment = await prisma.payment.create({
      data: {
        schoolYearId: debtor.schoolYear.id,
        totalAmount: 60000 + 45000 + 45000,
        paymentMethod: "ESPECES",
        paymentDate: new Date("2026-09-01T12:00:00Z"),
        allocations: {
          create: [
            { feeScheduleId: upToDate.find("FRAIS_GENERAUX", "FRAIS_GEN").id, amount: 60000, effectiveDate: new Date("2026-09-01T12:00:00Z") },
            { feeScheduleId: upToDate.find("SCOLARITE", "2026-07").id, amount: 45000, effectiveDate: new Date("2026-09-01T12:00:00Z") },
            { feeScheduleId: upToDate.find("SCOLARITE", "2026-10").id, amount: 45000, effectiveDate: new Date("2026-09-01T12:00:00Z") },
          ],
        },
      },
    });
    expect(payment.id).toBeTruthy();

    const report = await getUnpaidReport({ day: "2026-10-15", classRoomId: debtor.enrollment.classRoomId });
    expect(report.classes).toHaveLength(1);
    const rows = report.classes[0].students;
    const mine = rows.find((r) => r.enrollmentId === debtor.enrollment.id)!;
    // Frais généraux 60 000 + juillet 45 000 + octobre 45 000
    expect(mine.total).toBe(150000);
    expect(mine.items.map((i) => i.code)).toEqual(["FRAIS_GEN", "2026-07", "2026-10"]);
    expect(rows.find((r) => r.enrollmentId === upToDate.enrollment.id)).toBeUndefined();
    expect(report.classes[0].total).toBe(rows.reduce((t, r) => t + r.total, 0));
    expect(report.total).toBe(report.classes[0].total);
    expect(report.count).toBe(rows.length);
  });
});
