import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { recordPaymentWithSeparatedReceipts } from "@/lib/domain/accounting";
import { cancelOtherIncome, createOtherIncome } from "@/lib/domain/other-income";
import { computeDailyBilan, type DailyBilan } from "@/lib/domain/bilan";
import { updateRubricLists } from "@/lib/domain/settings";
import { generateBilanWorkbook } from "@/lib/excel/export-bilan";
import { createTestEnrollment, getTestUser } from "./helpers/fixtures";

let bilan: DailyBilan;

beforeAll(async () => {
  let year = 0;
  let dayISO = "";
  const range = (d: string) => ({ gte: new Date(`${d}T00:00:00Z`), lt: new Date(`${d}T23:59:59Z`) });
  do {
    year = 2100 + Math.floor(Math.random() * 7000);
    dayISO = `${year}-06-17`;
  } while (
    (await prisma.payment.count({ where: { paymentDate: range(dayISO) } })) +
      (await prisma.otherIncome.count({ where: { incomeDate: range(dayISO) } })) +
      (await prisma.expense.count({ where: { expenseDate: range(dayISO) } })) >
    0
  );
  const day = new Date(`${dayISO}T12:00:00Z`);
  const user = await getTestUser();
  await updateRubricLists({ customAnnexRubrics: ["Fournitures"] });
  const { schoolYear, enrollment } = await createTestEnrollment();
  await prisma.$transaction((tx) =>
    recordPaymentWithSeparatedReceipts(tx, {
      schoolYearId: schoolYear.id,
      cashierId: user.id,
      cashierName: user.name,
      paymentDate: day,
      paymentMethod: "ESPECES",
      allocations: [],
      annexLines: [{ enrollmentId: enrollment.id, rubric: "AUTRE", label: "Fournitures", amount: 3000 }],
    })
  );
  const base = {
    incomeDate: day,
    userId: user.id,
    userName: user.name,
    schoolYearLabel: "2026/2027",
  };
  await prisma.$transaction((tx) =>
    createOtherIncome(tx, {
      ...base,
      rubric: "Location des locaux",
      payerName: "Société Kër Gi",
      designation: "Loyer de mars",
      amount: 150000,
      paymentMethod: "ESPECES",
    })
  );
  await prisma.$transaction((tx) =>
    createOtherIncome(tx, {
      ...base,
      rubric: "Dons et subventions",
      payerName: "Association des parents",
      designation: "Don pour la bibliothèque",
      amount: 20000,
      paymentMethod: "CHEQUE",
      externalRef: "778899",
      chequeBank: "CBAO",
      chequeIssuer: "APE DakarEDU",
    })
  );
  const wrong = await prisma.$transaction((tx) =>
    createOtherIncome(tx, {
      ...base,
      rubric: "Ventes diverses",
      payerName: "Client",
      designation: "Doublon",
      amount: 5000,
      paymentMethod: "ESPECES",
    })
  );
  await prisma.$transaction((tx) => cancelOtherIncome(tx, wrong.id, user.id, "Doublon"));
  bilan = await computeDailyBilan(dayISO);
});

afterAll(async () => {
  await updateRubricLists({ customAnnexRubrics: [] });
});

describe("Bilan du jour : recettes hors élèves et autres prestations", () => {
  it("compte les autres recettes valides, par rubrique, dans le total E", () => {
    expect(bilan.autresRecettes).toBe(170000);
    expect(bilan.autresRecettesParRubrique).toEqual([
      { rubrique: "Location des locaux", montant: 150000 },
      { rubrique: "Dons et subventions", montant: 20000 },
    ]);
    expect(bilan.autresPrestations).toBe(3000);
    expect(bilan.totalAnnexes).toBe(3000);
    expect(bilan.totalRecettes).toBe(173000);
    // 1 paiement d'élève + 2 recettes valides
    expect(bilan.paymentCount).toBe(3);
  });

  it("range le chèque en G avec son payeur et déduit ce qui n'est pas en espèces", () => {
    expect(bilan.cheques).toBe(20000);
    expect(bilan.chequeRows).toEqual([
      { numeroEtBanque: "778899 CBAO", montant: 20000, emetteur: "APE DakarEDU", profit: "ASSOCIATION DES PARENTS" },
    ]);
    expect(bilan.especes).toBe(173000 - 20000);
  });

  it("liste chaque recette dans les lignes du bilan Excel", async () => {
    expect(bilan.lines.map((l) => l.designation)).toEqual([
      "FOURNITURES",
      "LOCATION DES LOCAUX – LOYER DE MARS",
      "DONS ET SUBVENTIONS – DON POUR LA BIBLIOTHÈQUE",
    ]);
    expect(bilan.lines[1]).toMatchObject({ nom: "SOCIÉTÉ KËR GI", classe: "", mois: "", montant: 150000 });
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load((await generateBilanWorkbook(bilan, { responsable: "R", caissier: "C" })) as any);
    const total = wb.worksheets[0].getCell("E9").value as { result?: number };
    expect(total.result).toBe(173000);
  });
});
