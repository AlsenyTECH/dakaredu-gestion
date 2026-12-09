import { beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { cancelPaymentAndReceipts, recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { cancelExpense, createExpense } from "@/lib/domain/expenses";
import { computeDailyBilan, type DailyBilan } from "@/lib/domain/bilan";
import { buildBilanWorkbook, generateBilanWorkbook } from "@/lib/excel/export-bilan";
import { workbookToPreview } from "@/lib/excel/sheet-preview";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

// Un jour neuf à chaque passage : la base de test est réutilisée, on choisit une année
// dont le 4 décembre et le 1er janvier n'ont encore aucune opération.
let year = 0;
let dayISO = "";
let day = new Date();
let bilan: DailyBilan;
let studentLabel = "";

async function isUnusedYear(y: number) {
  const range = (d: string) => ({ gte: new Date(`${d}T00:00:00Z`), lt: new Date(`${d}T23:59:59Z`) });
  const days = [`${y}-12-04`, `${y}-01-01`];
  const counts = await Promise.all(
    days.flatMap((d) => [
      prisma.payment.count({ where: { paymentDate: range(d) } }),
      prisma.expense.count({ where: { expenseDate: range(d) } }),
    ])
  );
  return counts.every((n) => n === 0);
}

beforeAll(async () => {
  do {
    year = 2100 + Math.floor(Math.random() * 7000);
  } while (!(await isUnusedYear(year)));
  dayISO = `${year}-12-04`;
  day = new Date(`${dayISO}T12:00:00Z`);
  const user = await getTestUser();
  const { schoolYear, enrollment, student, find } = await createTestEnrollment();
  studentLabel = `${student.firstName} ${student.lastName}`.toUpperCase();
  const base = { schoolYearId: schoolYear.id, cashierId: user.id, cashierName: user.name, paymentDate: day };
  await prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      ...base,
      paymentMethod: "ESPECES",
      allocations: [
        { feeScheduleId: find("SCOLARITE", "2026-10").id, amount: 45000 },
        { feeScheduleId: find("SCOLARITE", "2026-11").id, amount: 45000 },
      ],
      annexLines: [{ enrollmentId: enrollment.id, rubric: "UNIFORME", amount: 5000 }],
    })
  );
  await prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      ...base,
      paymentMethod: "ORANGE_MONEY",
      allocations: [{ feeScheduleId: find("TRANSPORT", "2026-10").id, amount: 30000 }],
    })
  );
  await prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      ...base,
      paymentMethod: "CHEQUE",
      externalRef: "0012345",
      chequeBank: "CBAO",
      chequeIssuer: "M. EMETTEUR",
      allocations: [{ feeScheduleId: find("FRAIS_GENERAUX", "FRAIS_GEN").id, amount: 60000 }],
    })
  );
  const cancelled = await prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      ...base,
      paymentMethod: "ESPECES",
      allocations: [{ feeScheduleId: find("SCOLARITE", "2026-12").id, amount: 45000 }],
    })
  );
  await prisma.$transaction((tx) => cancelPaymentAndReceipts(tx, cancelled.id, user.id, "Erreur de saisie"));

  await prisma.$transaction((tx) =>
    createExpense(tx, { expenseDate: day, designation: "ACHAT GASOIL", amount: 32500, userId: user.id })
  );
  const bad = await prisma.$transaction((tx) =>
    createExpense(tx, { expenseDate: day, designation: "DOUBLON", amount: 1000, userId: user.id })
  );
  await prisma.$transaction((tx) => cancelExpense(tx, bad.id, user.id, "Doublon"));

  bilan = await computeDailyBilan(dayISO);
});

describe("Bilan du jour", () => {
  it("répartit les entrées dans les rubriques du bilan Word", () => {
    expect(bilan.inscriptions).toBe(60000); // A
    expect(bilan.scolariteCourante).toBe(90000);
    expect(bilan.totalMensualites).toBe(90000); // B
    expect(bilan.transport).toBe(30000);
    expect(bilan.uniforme).toBe(5000);
    expect(bilan.totalAnnexes).toBe(35000); // C
    expect(bilan.totalArrieres).toBe(0); // D
    expect(bilan.totalRecettes).toBe(185000); // E
  });

  it("déduit dépenses, Orange et chèques pour obtenir les espèces (paiement annulé exclu)", () => {
    expect(bilan.bons).toBe(32500);
    expect(bilan.totalDepenses).toBe(32500); // F
    expect(bilan.orange).toBe(30000);
    expect(bilan.cheques).toBe(60000); // G
    expect(bilan.especes).toBe(185000 - 32500 - 30000 - 60000);
  });

  it("liste chaque mois payé comme le bilan Excel, et le chèque avec son élève", () => {
    expect(bilan.lines).toHaveLength(5);
    expect(bilan.lines[0]).toMatchObject({ nom: studentLabel, classe: "5EME", designation: "SCOLARITE", mois: "OCTOBRE", montant: 45000 });
    expect(bilan.lines.map((l) => l.designation)).toEqual(["SCOLARITE", "SCOLARITE", "UNIFORME", "TRANSPORT", "FRAIS GENERAUX"]);
    expect(bilan.chequeRows).toEqual([
      { numeroEtBanque: "0012345 CBAO", montant: 60000, emetteur: "M. EMETTEUR", profit: studentLabel },
    ]);
    expect(bilan.expenses).toHaveLength(1);
  });

  it("exporte le bilan Excel au format de l'école (Feuil1 paiements, Feuil2 dépenses)", async () => {
    const buf = await generateBilanWorkbook(bilan, { responsable: "MR. DIAKHATE", caissier: "Mr.LOM" });
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(buf as any);
    const [f1, f2] = wb.worksheets;
    const result = (cell: ExcelJS.Cell) => (cell.value as { result?: number }).result;
    expect(f1.name).toBe("Feuil1");
    expect(f1.getCell("C2").value).toBe(`DATE : 04/12/${year}`);
    expect((f1.getRow(5).values as unknown[]).slice(1, 6)).toEqual(["NOM PRENOMS", "CLASSE", "DESIGNATION", "MOIS", "MONTANT"]);
    expect(f1.getCell("E6").value).toBe(45000);
    expect(f1.getCell("A11").value).toBe("TOTAL");
    expect(result(f1.getCell("E11"))).toBe(185000);
    expect(f1.getCell("A13").value).toBe("RESPONSABLE");
    expect(f1.getCell("E13").value).toBe("CAISSIER");
    expect(f1.getCell("A15").value).toBe("MR. DIAKHATE");
    expect(f1.getCell("E15").value).toBe("Mr.LOM");
    expect(f2.name).toBe("Feuil2");
    expect(f2.getCell("B5").value).toBe(`DEPENSES DU 4/12/${year}`);
    expect((f2.getRow(9).values as unknown[]).slice(1, 4)).toEqual(["DATES", "DESIGNATION", "MONTANT"]);
    expect(f2.getCell("B10").value).toBe("ACHAT GASOIL");
    expect(f2.getCell("C10").value).toBe(32500);
    expect(f2.getCell("B20").value).toBe("TOTAL");
    expect(result(f2.getCell("C20"))).toBe(32500);
  });
});

describe("Aperçu du bilan Excel", () => {
  it("montre exactement le contenu du fichier téléchargé", async () => {
    const names = { responsable: "MR. DIAKHATE", caissier: "Mr.LOM" };
    const preview = workbookToPreview(await buildBilanWorkbook(bilan, names));
    const reloaded = new ExcelJS.Workbook();
    const buf = await generateBilanWorkbook(bilan, names);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- types Buffer d'ExcelJS plus anciens que ceux de Node
    await reloaded.xlsx.load(buf as any);
    expect(preview).toEqual(workbookToPreview(reloaded));
    expect(preview[0].rows.flat().some((c) => c?.text === studentLabel)).toBe(true);
  });
});

describe("Bilan d'un jour sans opération", () => {
  it("donne des totaux à zéro", async () => {
    const empty = await computeDailyBilan(`${year}-01-01`);
    expect(empty.totalRecettes).toBe(0);
    expect(empty.especes).toBe(0);
    expect(empty.lines).toHaveLength(0);
  });
});
