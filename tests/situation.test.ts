import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import {
  getClassSituation,
  getSchoolSituation,
  getStudentSituation,
  type StudentSituation,
} from "@/lib/domain/situation";
import { generateSituationWorkbook, situationFileName } from "@/lib/excel/export-situation";
import { workbookToPreview } from "@/lib/excel/sheet-preview";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

// Situation arrêtée au 9 décembre 2026 : sont échus les frais généraux, juillet, octobre, novembre, décembre.
const TODAY = "2026-12-09";
let enrollmentId = "";
let exemptEnrollmentId = "";
let classRoomId = "";
let student: StudentSituation;

beforeAll(async () => {
  const user = await getTestUser();
  const a = await createTestEnrollment({ transportMonthlyFee: 30000 });
  enrollmentId = a.enrollment.id;
  classRoomId = a.enrollment.classRoomId;
  const base = {
    schoolYearId: a.schoolYear.id,
    cashierId: user.id,
    cashierName: user.name,
    paymentDate: new Date("2026-11-03T10:00:00Z"),
    paymentMethod: "ESPECES" as const,
  };
  await prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      ...base,
      allocations: [
        { feeScheduleId: a.find("FRAIS_GENERAUX", "FRAIS_GEN").id, amount: 60000 },
        { feeScheduleId: a.find("SCOLARITE", "2026-10").id, amount: 45000 },
        { feeScheduleId: a.find("SCOLARITE", "2026-11").id, amount: 20000 },
        // Le transport ne fait pas partie de la situation de scolarité.
        { feeScheduleId: a.find("TRANSPORT", "2026-10").id, amount: 30000 },
      ],
    })
  );

  const b = await createTestEnrollment({ transportMonthlyFee: 0 });
  exemptEnrollmentId = b.enrollment.id;
  await prisma.feeSchedule.update({
    where: { id: b.find("SCOLARITE", "2026-12").id },
    data: { status: "EXONERE" },
  });

  student = (await getStudentSituation(enrollmentId, TODAY))!;
});

describe("situation de scolarité d'un élève", () => {
  it("liste les frais généraux puis les 10 mensualités, sans transport ni cours de vacances", () => {
    expect(student.lines.map((l) => l.code)).toEqual([
      "FRAIS_GEN",
      "2026-07",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
    ]);
  });

  it("indique pour chaque ligne le dû, le versé, le reste et si elle est échue", () => {
    const nov = student.lines.find((l) => l.code === "2026-11")!;
    expect(nov).toMatchObject({ expected: 45000, paid: 20000, remaining: 25000, status: "PARTIEL", due: true });
    const jan = student.lines.find((l) => l.code === "2027-01")!;
    expect(jan).toMatchObject({ remaining: 45000, due: false });
  });

  it("calcule les totaux de l'année et les arriérés à la date de la situation", () => {
    expect(student.totals).toEqual({
      expected: 510000,
      paid: 125000,
      remaining: 385000,
      dueExpected: 240000,
      arrears: 115000,
    });
  });

  it("donne la classe, le nom et les versements de scolarité avec leur reçu", () => {
    expect(student.className).toBe("5eme");
    expect(student.lastName).toMatch(/^TESTE/);
    expect(student.payments).toHaveLength(1);
    expect(student.payments[0]).toMatchObject({ amount: 125000 });
    expect(student.payments[0].receiptNumber).toBeTruthy();
  });

  it("ne compte pas un mois exonéré dans le dû ni dans les arriérés", async () => {
    const s = (await getStudentSituation(exemptEnrollmentId, TODAY))!;
    expect(s.lines.find((l) => l.code === "2026-12")).toMatchObject({ status: "EXONERE", expected: 0, remaining: 0 });
    expect(s.totals.expected).toBe(510000 - 45000);
    expect(s.totals.arrears).toBe(240000 - 45000);
  });

  it("renvoie null pour un élève inconnu", async () => {
    expect(await getStudentSituation("inconnu", TODAY)).toBeNull();
  });
});

describe("situation d'une classe et de l'école", () => {
  it("donne une ligne par élève de la classe et des totaux égaux à la somme des élèves", async () => {
    const c = (await getClassSituation(classRoomId, TODAY))!;
    expect(c.className).toBe("5eme");
    const row = c.students.find((s) => s.enrollmentId === enrollmentId)!;
    expect(row.totals).toEqual(student.totals);
    const sum = c.students.reduce((n, s) => n + s.totals.arrears, 0);
    expect(c.totals.arrears).toBe(sum);
    expect(c.lateCount).toBe(c.students.filter((s) => s.totals.arrears > 0).length);
  });

  it("donne une ligne par classe et des totaux d'école égaux à la somme des classes", async () => {
    const s = await getSchoolSituation(TODAY);
    const c = (await getClassSituation(classRoomId, TODAY))!;
    const row = s.classes.find((x) => x.classRoomId === classRoomId)!;
    expect(row).toMatchObject({ className: "5eme", effectif: c.students.length, lateCount: c.lateCount });
    expect(row.totals).toEqual(c.totals);
    expect(s.totals.paid).toBe(s.classes.reduce((n, x) => n + x.totals.paid, 0));
    expect(s.effectif).toBe(s.classes.reduce((n, x) => n + x.effectif, 0));
  });
});

describe("fichier Excel de la situation", () => {
  it("reprend pour un élève les lignes et les totaux affichés", async () => {
    const wb = await generateSituationWorkbook({ kind: "eleve", situation: student, today: TODAY });
    const [sheet] = workbookToPreview(wb);
    const texts = sheet.rows.flat().map((c) => c?.text ?? "");
    expect(texts).toContain("SITUATION DE SCOLARITÉ AU 09/12/2026");
    expect(texts).toContain("Novembre 2026");
    expect(texts).toContain("115 000");
    expect(texts).toContain("385 000");
  });

  it("nomme le fichier comme la fiche de l'école", () => {
    expect(situationFileName("Classe 5eme", TODAY)).toBe("SITUATION SCOLARITE Classe 5eme AU 09 DEC 2026.xlsx");
  });
});
