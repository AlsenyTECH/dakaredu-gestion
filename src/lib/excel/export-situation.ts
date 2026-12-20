import ExcelJS from "exceljs";
import {
  SITUATION_COLUMNS,
  type ClassSituation,
  type SchoolSituation,
  type SituationLine,
  type SituationTotals,
  type StudentSituation,
} from "../domain/situation";
import { unpaidMonthsText, type UnpaidReport } from "../domain/unpaid";

const THIN = { style: "thin" as const, color: { argb: "FF000000" } };
const BORDERS = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const FONT = { name: "Calibri", family: 2, size: 11 };
const AMOUNT = "#,##0";
const MONTHS = ["JAN", "FEV", "MARS", "AVR", "MAI", "JUIN", "JUIL", "AOUT", "SEPT", "OCT", "NOV", "DEC"];

export type SituationExport =
  | { kind: "eleve"; situation: StudentSituation; today: string }
  | { kind: "classe"; situation: ClassSituation; today: string }
  | { kind: "ecole"; situation: SchoolSituation; today: string };

function dmy(today: string) {
  const [y, m, d] = today.split("-");
  return `${d}/${m}/${y}`;
}

/** « SITUATION SCOLARITE Classe 5eme AU 09 DEC 2026.xlsx », comme la fiche de l'école. */
export function situationFileName(subject: string, today: string) {
  const [y, m, d] = today.split("-");
  const clean = subject.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
  return `SITUATION SCOLARITE ${clean} AU ${d} ${MONTHS[Number(m) - 1]} ${y}.xlsx`;
}

export const STATUS_TEXT: Record<string, string> = {
  SOLDE: "Payé",
  PARTIEL: "Partiel",
  NON_PAYE: "À payer",
  EXONERE: "Exonéré",
  NON_APPLICABLE: "Non concerné",
};

function put(ws: ExcelJS.Worksheet, row: number, col: number, value: ExcelJS.CellValue, opts: { bold?: boolean; amount?: boolean; center?: boolean; border?: boolean } = {}) {
  const c = ws.getRow(row).getCell(col);
  c.value = value;
  c.font = { ...FONT, bold: opts.bold || undefined };
  if (opts.border !== false) c.border = BORDERS;
  if (opts.amount) c.numFmt = AMOUNT;
  if (opts.center) c.alignment = { horizontal: "center" };
  return c;
}

function title(ws: ExcelJS.Worksheet, lastCol: number, lines: string[]) {
  lines.forEach((text, i) => {
    ws.mergeCells(i + 1, 1, i + 1, lastCol);
    const c = ws.getCell(i + 1, 1);
    c.value = text;
    c.font = { ...FONT, bold: true, size: i === 0 ? 14 : 11 };
    c.alignment = { horizontal: "center" };
  });
}

function monthCell(l: SituationLine) {
  if (l.status === "EXONERE") return "Exonéré";
  if (l.status === "NON_APPLICABLE") return "";
  return l.paid;
}

function studentSheet(wb: ExcelJS.Workbook, s: StudentSituation, today: string) {
  const ws = wb.addWorksheet("Situation");
  ws.columns = [{ width: 22 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 16 }];
  title(ws, 6, [
    `SITUATION DE SCOLARITÉ AU ${dmy(today)}`,
    `${s.firstName} ${s.lastName}`,
    `Classe : ${s.className} · Année ${s.schoolYearLabel}`,
  ]);
  let r = 5;
  ["Prestation", "Montant dû", "Versé", "Reste", "État", "Dernier paiement"].forEach((h, i) => put(ws, r, i + 1, h, { bold: true, center: true }));
  for (const l of s.lines) {
    r++;
    put(ws, r, 1, l.label);
    put(ws, r, 2, l.expected || null, { amount: true });
    put(ws, r, 3, l.paid || null, { amount: true });
    put(ws, r, 4, l.remaining || null, { amount: true });
    put(ws, r, 5, l.due || l.paid > 0 || l.status === "EXONERE" ? STATUS_TEXT[l.status] : "À venir", { center: true });
    const d = put(ws, r, 6, l.lastPaymentDate, { center: true });
    d.numFmt = "dd/mm/yyyy";
  }
  r++;
  put(ws, r, 1, "TOTAL", { bold: true });
  put(ws, r, 2, s.totals.expected, { amount: true, bold: true });
  put(ws, r, 3, s.totals.paid, { amount: true, bold: true });
  put(ws, r, 4, s.totals.remaining, { amount: true, bold: true });
  r += 2;
  put(ws, r, 1, `Arriérés au ${dmy(today)}`, { bold: true });
  put(ws, r, 2, s.totals.arrears, { amount: true, bold: true });
  if (s.payments.length > 0) {
    r += 2;
    ["Date", "Reçu n°", "Montant"].forEach((h, i) => put(ws, r, i + 1, h, { bold: true, center: true }));
    for (const p of s.payments) {
      r++;
      const d = put(ws, r, 1, p.date, { center: true });
      d.numFmt = "dd/mm/yyyy";
      put(ws, r, 2, p.receiptNumber, { center: true });
      put(ws, r, 3, p.amount, { amount: true });
    }
  }
}

function classSheet(wb: ExcelJS.Workbook, c: ClassSituation, today: string) {
  const ws = wb.addWorksheet("Situation");
  const months = SITUATION_COLUMNS;
  const lastCol = 2 + months.length + 3;
  ws.columns = [{ width: 5 }, { width: 30 }, ...months.map(() => ({ width: 10.5 })), { width: 12 }, { width: 12 }, { width: 12 }];
  ws.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  title(ws, lastCol, [
    `SITUATION DE SCOLARITÉ AU ${dmy(today)}`,
    `Classe : ${c.className} · ${c.students.length} élèves · Année ${c.schoolYearLabel}`,
  ]);
  let r = 4;
  ["N°", "Prénom et nom", ...months.map((m) => m.label), "Total versé", "Arriérés", "Reste année"].forEach((h, i) =>
    put(ws, r, i + 1, h, { bold: true, center: true })
  );
  c.students.forEach((s, idx) => {
    r++;
    put(ws, r, 1, idx + 1, { center: true });
    put(ws, r, 2, `${s.firstName} ${s.lastName}`);
    s.lines.forEach((l, i) => put(ws, r, 3 + i, monthCell(l), { amount: true }));
    put(ws, r, 3 + months.length, s.totals.paid, { amount: true });
    put(ws, r, 4 + months.length, s.totals.arrears, { amount: true });
    put(ws, r, 5 + months.length, s.totals.remaining, { amount: true });
  });
  r++;
  put(ws, r, 1, null);
  put(ws, r, 2, "TOTAL", { bold: true });
  months.forEach((m, i) => {
    const sum = c.students.reduce((n, s) => n + s.lines[i].paid, 0);
    put(ws, r, 3 + i, sum, { amount: true, bold: true });
  });
  writeTotals(ws, r, 3 + months.length, c.totals);
}

function writeTotals(ws: ExcelJS.Worksheet, r: number, col: number, t: SituationTotals) {
  put(ws, r, col, t.paid, { amount: true, bold: true });
  put(ws, r, col + 1, t.arrears, { amount: true, bold: true });
  put(ws, r, col + 2, t.remaining, { amount: true, bold: true });
}

function rate(t: SituationTotals) {
  return t.dueExpected > 0 ? Math.min(1, (t.dueExpected - t.arrears) / t.dueExpected) : 1;
}

function schoolSheet(wb: ExcelJS.Workbook, s: SchoolSituation, today: string) {
  const ws = wb.addWorksheet("Situation");
  ws.columns = [{ width: 22 }, { width: 10 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 15 }, { width: 13 }, { width: 13 }];
  ws.pageSetup = { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  title(ws, 9, [`SITUATION DE SCOLARITÉ AU ${dmy(today)}`, `Toute l'école · ${s.effectif} élèves · Année ${s.schoolYearLabel}`]);
  let r = 4;
  ["Classe", "Effectif", "Attendu année", "Versé", "Reste année", "Dû à ce jour", "Arriérés", "Élèves en retard", "Recouvrement"].forEach(
    (h, i) => put(ws, r, i + 1, h, { bold: true, center: true })
  );
  const line = (label: string, effectif: number, late: number, t: SituationTotals, bold = false) => {
    r++;
    put(ws, r, 1, label, { bold });
    put(ws, r, 2, effectif, { center: true, bold });
    put(ws, r, 3, t.expected, { amount: true, bold });
    put(ws, r, 4, t.paid, { amount: true, bold });
    put(ws, r, 5, t.remaining, { amount: true, bold });
    put(ws, r, 6, t.dueExpected, { amount: true, bold });
    put(ws, r, 7, t.arrears, { amount: true, bold });
    put(ws, r, 8, late, { center: true, bold });
    const c = put(ws, r, 9, rate(t), { center: true, bold });
    c.numFmt = "0%";
  };
  for (const c of s.classes) line(c.className, c.effectif, c.lateCount, c.totals);
  line("TOTAL", s.effectif, s.lateCount, s.totals, true);
}

export async function generateSituationWorkbook(input: SituationExport): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "DakarEDU";
  if (input.kind === "eleve") studentSheet(wb, input.situation, input.today);
  else if (input.kind === "classe") classSheet(wb, input.situation, input.today);
  else schoolSheet(wb, input.situation, input.today);
  return wb;
}

export async function situationWorkbookBuffer(input: SituationExport): Promise<Buffer> {
  const wb = await generateSituationWorkbook(input);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export { rate as recoveryRate };

/** « IMPAYES SCOLARITE Classe 5eme AU 20 DEC 2026.xlsx » */
export function unpaidFileName(subject: string, day: string) {
  return situationFileName(subject, day).replace(/^SITUATION SCOLARITE /, "IMPAYES SCOLARITE ");
}

/** Impayés à date : une ligne par élève en retard, classe par classe, avec sous-totaux et total. */
export async function generateUnpaidWorkbook(report: UnpaidReport, oneClass: boolean): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "DakarEDU";
  const ws = wb.addWorksheet("Impayés");
  ws.columns = [{ width: 6 }, { width: 32 }, { width: 14 }, { width: 46 }, { width: 14 }];
  ws.pageSetup = { orientation: "portrait", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  const scope = oneClass && report.classes[0] ? `Classe ${report.classes[0].className}` : "Toute l'école";
  title(ws, 5, [
    `IMPAYES DE SCOLARITE AU ${dmy(report.day)}`,
    `Année scolaire ${report.schoolYearLabel.replace("-", "/")} · ${scope} · ${report.count} élève(s) en retard sur ${report.effectif}`,
  ]);
  let r = 4;
  ["N°", "PRENOM ET NOM", "CLASSE", "MOIS IMPAYES", "MONTANT DU"].forEach((h, i) => put(ws, r, i + 1, h, { bold: true, center: true }));
  r++;
  const firstData = r;
  for (const c of report.classes) {
    if (c.students.length === 0) continue;
    for (const s of c.students) {
      put(ws, r, 1, s.orderNumber ?? "", { center: true });
      put(ws, r, 2, `${s.firstName} ${s.lastName}`);
      put(ws, r, 3, c.className);
      put(ws, r, 4, unpaidMonthsText(s.items));
      put(ws, r, 5, s.total, { amount: true });
      r++;
    }
    if (!oneClass) {
      ws.mergeCells(r, 1, r, 4);
      put(ws, r, 1, `Total ${c.className} (${c.students.length} élève${c.students.length > 1 ? "s" : ""})`, { bold: true });
      put(ws, r, 5, c.total, { bold: true, amount: true });
      r++;
    }
  }
  ws.mergeCells(r, 1, r, 4);
  put(ws, r, 1, "TOTAL DES IMPAYES", { bold: true });
  put(ws, r, 5, report.total, { bold: true, amount: true });
  if (r === firstData) ws.getRow(r).getCell(1).value = "TOTAL DES IMPAYES (aucun impayé)";
  r += 2;
  ws.getCell(r, 1).value = "Frais généraux et mensualités arrivés à la date (un mois est dû dès le 1er), transport non compris.";
  ws.getCell(r, 1).font = { ...FONT, italic: true, size: 9 };
  return wb;
}
