import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { workbookToPreview } from "@/lib/excel/sheet-preview";

function sampleWorkbook() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Feuil1");
  ws.columns = [{ width: 30 }, { width: 12 }, { width: 12 }];
  ws.mergeCells("A1:C1");
  ws.getCell("A1").value = "DATE : 09/12/2026";
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A1").alignment = { horizontal: "center" };
  ws.getCell("A2").value = "Montant";
  ws.getCell("B2").value = 195000;
  ws.getCell("B2").numFmt = "#,##0";
  ws.getCell("B2").border = { top: { style: "thin" } };
  ws.getCell("C2").value = 7;
  ws.getCell("A3").value = new Date("2026-12-09T00:00:00Z");
  ws.getCell("A3").numFmt = "dd/mm/yyyy";
  ws.getCell("B3").value = { formula: "SUM(B2:B2)", result: 195000 };
  ws.getCell("B3").numFmt = "#,##0";
  wb.addWorksheet("Feuil2").getCell("B2").value = "Dépenses";
  return wb;
}

describe("aperçu d'un classeur Excel", () => {
  const [f1, f2] = workbookToPreview(sampleWorkbook());

  it("garde une feuille par onglet, avec son nom", () => {
    expect(f1.name).toBe("Feuil1");
    expect(f2.name).toBe("Feuil2");
  });

  it("rend les cellules fusionnées sur plusieurs colonnes", () => {
    expect(f1.rows[0][0]).toMatchObject({ text: "DATE : 09/12/2026", colSpan: 3, bold: true, size: 14, align: "center" });
    expect(f1.rows[0][1]).toBeNull();
    expect(f1.rows[0][2]).toBeNull();
  });

  it("formate les montants comme Excel (#,##0 → 195 000)", () => {
    expect(f1.rows[1][1]?.text).toBe("195 000");
    expect(f1.rows[1][1]?.border).toBe(true);
    expect(f1.rows[1][2]?.text).toBe("7");
  });

  it("affiche les dates au format de la cellule et le résultat des formules", () => {
    expect(f1.rows[2][0]?.text).toBe("09/12/2026");
    expect(f1.rows[2][1]?.text).toBe("195 000");
  });

  it("aligne les nombres à droite par défaut", () => {
    expect(f1.rows[1][1]?.align).toBe("right");
    expect(f1.rows[1][0]?.align).toBe("left");
  });

  it("donne la largeur des colonnes et commence la feuille 2 à sa première cellule utile", () => {
    expect(f1.widths).toEqual([30, 12, 12]);
    expect(f2.rows[1][1]?.text).toBe("Dépenses");
  });
});
