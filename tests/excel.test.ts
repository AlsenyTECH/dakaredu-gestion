import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { commitDakarEduImport, parseDakarEduSpreadsheet } from "@/lib/excel/import-dakaredu";
import { generateDakarEduExcelWorkbook } from "@/lib/excel/export-dakaredu";
import { getTestUser } from "./helpers/fixtures";

// La fiche réelle de l'école contient des données personnelles d'élèves : elle n'est pas dans le dépôt.
// Pour lancer ces tests, placer la fiche dans tests/fixtures/private/fiche.xlsx et les totaux attendus
// (élèves, homonymes, montant par colonne) dans tests/fixtures/private/fiche.expected.json.
const FICHE = "tests/fixtures/private/fiche.xlsx";
const EXPECTED_FILE = "tests/fixtures/private/fiche.expected.json";
const hasFiche = fs.existsSync(FICHE) && fs.existsSync(EXPECTED_FILE);
const expected: { students: number; maxHomonyms: number; columns: Record<string, number> } = hasFiche
  ? JSON.parse(fs.readFileSync(EXPECTED_FILE, "utf8"))
  : { students: 0, maxHomonyms: 0, columns: {} };
const EXPECTED = expected.columns;

let schoolYearId = "";
let importedCount = 0;

async function paidByColumn(syId: string) {
  const rows = await prisma.feeSchedule.groupBy({
    by: ["category", "periodCode"],
    where: { enrollment: { schoolYearId: syId }, paidAmount: { gt: 0 } },
    _sum: { paidAmount: true },
  });
  return Object.fromEntries(rows.map((r) => [`${r.category}:${r.periodCode}`, r._sum.paidAmount ?? 0]));
}

beforeAll(async () => {
  if (!hasFiche) return;
  const sy = await prisma.schoolYear.create({
    data: { label: `TEST-${Date.now()}`, startYear: 2026, endYear: 2027, julyColumnLabel: "Juillet 2027" },
  });
  schoolYearId = sy.id;
  const user = await getTestUser();
  const preview = await parseDakarEduSpreadsheet(
    fs.readFileSync(FICHE),
    "fiche.xlsx",
    2026
  );
  const result = await commitDakarEduImport(preview, { schoolYearId, importedByUserId: user.id });
  importedCount = result.importedCount;
}, 120000);

describe.skipIf(!hasFiche)("Import de la fiche réelle de l'école", () => {
  it("importe tous les élèves, homonymes compris", async () => {
    expect(importedCount).toBe(expected.students);
    const groups = await prisma.student.groupBy({
      by: ["firstName", "lastName"],
      where: { enrollments: { some: { schoolYearId } } },
      _count: true,
    });
    expect(Math.max(...groups.map((g) => g._count))).toBe(expected.maxHomonyms);
  });

  it("retrouve chaque montant de la fiche, colonne par colonne", async () => {
    expect(await paidByColumn(schoolYearId)).toEqual(EXPECTED);
  });
});

describe.skipIf(!hasFiche)("Fiche Excel exportée", () => {
  it("contient seulement Feuille1, aux 37 colonnes du modèle, avec la ligne FIN", async () => {
    const buf = await generateDakarEduExcelWorkbook(schoolYearId, new Date("2026-12-09T14:00:00Z"));
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(buf as any);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Feuille1"]);
    const sheet = wb.worksheets[0];
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toHaveLength(37);
    expect(String(sheet.getRow(sheet.rowCount).getCell(5).value)).toBe("FIN 09 DEC 14H");
  });

  it("se réimporte avec exactement les mêmes montants", async () => {
    const buf = await generateDakarEduExcelWorkbook(schoolYearId);
    const preview = await parseDakarEduSpreadsheet(buf, "export.xlsx", 2026);
    expect(preview.validStudents).toHaveLength(expected.students);
    const byCol: Record<string, number> = {};
    for (const s of preview.validStudents)
      for (const p of s.payments) {
        const k = `${p.category}:${p.periodCode}`;
        byCol[k] = (byCol[k] ?? 0) + p.amount;
      }
    expect(byCol).toEqual(EXPECTED);
  });
});

describe("Homonymes sans date de naissance", () => {
  it("ne fusionne pas deux élèves de même nom dans des classes différentes", async () => {
    const header =
      "Ordre,MOIS,CAS SOCIAUX,N Reçu,Dates,Prénoms,NOMS,DN,LN,Classes,Section,Cours de vacances,Date,Frais Généraux,Date.1, Juillet 2027,Date.2,Octobre 2026,Date.3,Novembre 2026,Date.4,Décembre 2026,Date.5,Janvier 2027,Date.6,Février 2027,Date.7,Mars 2027,Date.8,Avril 2027,Date.9,Mai 2027,Date.10,Juin 2027,Date.11,TOTAL,Observations";
    const csv = [
      header,
      "1,A-juillet,,X1,20-07-2026,Moussa,FALL,,,CP,Élémentaire,,,60000,20-07-2026,,,,,,,,,,,,,,,,,,,,,60000,",
      "2,A-juillet,,X2,21-07-2026,Moussa,FALL,,,4eme,Collège,,,60000,21-07-2026,,,,,,,,,,,,,,,,,,,,,60000,",
    ].join("\n");
    const sy = await prisma.schoolYear.create({
      data: { label: `TEST-H-${Date.now()}`, startYear: 2026, endYear: 2027 },
    });
    const user = await getTestUser();
    const preview = await parseDakarEduSpreadsheet(Buffer.from(csv), "h.csv", 2026);
    await commitDakarEduImport(preview, { schoolYearId: sy.id, importedByUserId: user.id });
    expect(await prisma.enrollment.count({ where: { schoolYearId: sy.id } })).toBe(2);
  });
});
