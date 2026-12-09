import ExcelJS from "exceljs";
import type { DailyBilan } from "../domain/bilan";

const THIN = { style: "thin" as const, color: { argb: "FF000000" } };
const BORDERS = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const FONT = { name: "Calibri", family: 2, size: 11 };
const AMOUNT_FORMAT = "#,##0";

function dmy(day: string, pad: boolean) {
  const [y, m, d] = day.split("-");
  return pad ? `${d}/${m}/${y}` : `${Number(d)}/${m}/${y}`;
}

/** Nom du fichier, comme celui de l'école : « BILAN DU 4 DECEMBRE 2026.xlsx ». */
export function bilanFileName(day: string, ext = "xlsx") {
  const months = ["JANVIER", "FEVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOUT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DECEMBRE"];
  const [y, m, d] = day.split("-").map(Number);
  return `BILAN DU ${d} ${months[m - 1]} ${y}.${ext}`;
}

/**
 * Classeur « BILAN DU jj » au format de l'école :
 * Feuil1 = paiements du jour (NOM PRENOMS, CLASSE, DESIGNATION, MOIS, MONTANT), total, signatures ;
 * Feuil2 = dépenses du jour.
 */
export async function buildBilanWorkbook(
  bilan: DailyBilan,
  names: { responsable: string; caissier: string }
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "DakarEDU";

  // ---------- Feuil1 : paiements ----------
  const f1 = wb.addWorksheet("Feuil1");
  f1.columns = [{ width: 31.14 }, { width: 14.57 }, { width: 13.14 }, { width: 13 }, { width: 15.14 }, { width: 18 }];
  f1.mergeCells("C2:E2");
  const date = f1.getCell("C2");
  date.value = `DATE : ${dmy(bilan.day, true)}`;
  date.font = { ...FONT, bold: true };
  date.alignment = { horizontal: "center" };

  const header = ["NOM PRENOMS", "CLASSE", "DESIGNATION", "MOIS", "MONTANT"];
  header.forEach((h, i) => {
    const c = f1.getRow(5).getCell(i + 1);
    c.value = h;
    c.font = { ...FONT, bold: true };
    c.border = BORDERS;
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00B050" } };
  });

  let r = 6;
  for (const l of bilan.lines) {
    const row = f1.getRow(r);
    [l.nom, l.classe, l.designation, l.mois, l.montant].forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v;
      c.font = FONT;
      c.border = BORDERS;
      if (i === 4) c.numFmt = AMOUNT_FORMAT;
    });
    r++;
  }
  const lastData = r - 1;
  const totalRow = f1.getRow(r);
  totalRow.height = 23.25;
  for (let i = 1; i <= 5; i++) {
    const c = totalRow.getCell(i);
    c.font = { ...FONT, size: 18, bold: true };
    c.border = BORDERS;
  }
  totalRow.getCell(1).value = "TOTAL";
  totalRow.getCell(5).value =
    bilan.lines.length > 0
      ? { formula: `SUM(E6:E${lastData})`, result: bilan.totalRecettes }
      : { formula: "0", result: 0 };
  totalRow.getCell(5).numFmt = AMOUNT_FORMAT;

  f1.getCell(`A${r + 2}`).value = "RESPONSABLE";
  f1.getCell(`E${r + 2}`).value = "CAISSIER";
  f1.getCell(`A${r + 2}`).font = { ...FONT, bold: true };
  f1.getCell(`E${r + 2}`).font = { ...FONT, bold: true };
  f1.getCell(`A${r + 4}`).value = names.responsable;
  f1.getCell(`E${r + 4}`).value = names.caissier;
  f1.getCell(`A${r + 4}`).font = FONT;
  f1.getCell(`E${r + 4}`).font = FONT;
  f1.pageSetup = { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // ---------- Feuil2 : dépenses ----------
  const f2 = wb.addWorksheet("Feuil2");
  f2.columns = [{ width: 12 }, { width: 62.29 }, { width: 13.29 }];
  const title = f2.getCell("B5");
  title.value = `DEPENSES DU ${dmy(bilan.day, false)}`;
  title.font = { ...FONT, size: 14, bold: true };
  title.border = BORDERS;
  f2.getRow(5).height = 18.75;

  ["DATES", "DESIGNATION", "MONTANT"].forEach((h, i) => {
    const c = f2.getRow(9).getCell(i + 1);
    c.value = h;
    c.font = { ...FONT, bold: true };
    c.border = BORDERS;
  });
  const slots = Math.max(10, bilan.expenses.length);
  for (let i = 0; i < slots; i++) {
    const row = f2.getRow(10 + i);
    const e = bilan.expenses[i];
    const cells = [row.getCell(1), row.getCell(2), row.getCell(3)];
    cells.forEach((c) => {
      c.font = FONT;
      c.border = BORDERS;
    });
    if (e) {
      cells[0].value = new Date(`${bilan.day}T00:00:00Z`);
      cells[0].numFmt = "dd/mm/yyyy";
      cells[1].value = e.observations ? `${e.designation} (${e.observations})` : e.designation;
      cells[2].value = e.montant;
    }
    cells[2].numFmt = AMOUNT_FORMAT;
  }
  const t = f2.getRow(10 + slots);
  t.height = 18.75;
  t.getCell(2).value = "TOTAL";
  t.getCell(3).value = { formula: `SUM(C10:C${9 + slots})`, result: bilan.bons };
  t.getCell(3).numFmt = AMOUNT_FORMAT;
  [t.getCell(2), t.getCell(3)].forEach((c) => {
    c.font = { ...FONT, size: 14, bold: true };
    c.border = BORDERS;
  });

  return wb;
}

export async function generateBilanWorkbook(
  bilan: DailyBilan,
  names: { responsable: string; caissier: string }
): Promise<Buffer> {
  const wb = await buildBilanWorkbook(bilan, names);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
