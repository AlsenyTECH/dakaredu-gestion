import ExcelJS from "exceljs";
import { prisma } from "../prisma";
import {
  PAYMENT_METHOD_LABELS,
  SECTION_LABELS,
  TEN_MONTH_PERIODS,
  TRANSPORT_ZONE_INFO,
} from "../domain/constants";
import { formatDateFR, getMonthGroupLabelForDate } from "../domain/formatters";

export function colIndexToLetter(index: number): string {
  let temp = index;
  let letter = "";
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

/** En-têtes exacts de la fiche « Tableau Frais d'écolage » (37 colonnes). */
export function buildOfficialHeaders(julyHeader: string): string[] {
  const headers = [
    "Ordre",
    "MOIS",
    "CAS SOCIAUX",
    "N Reçu",
    "Dates",
    "Prénoms",
    "NOMS",
    "DN",
    "LN",
    "Classes",
    "Section",
    "Cours de vacances",
    "Date",
    "Frais Généraux",
    "Date.1",
  ];
  TEN_MONTH_PERIODS.forEach((period, i) => {
    headers.push(period.periodCode === "2026-07" ? ` ${julyHeader.trim()}` : period.excelHeader);
    headers.push(`Date.${i + 2}`);
  });
  headers.push("TOTAL", "Observations");
  return headers;
}

/** Largeurs de colonnes relevées dans le fichier d'origine. */
const OFFICIAL_COL_WIDTHS = [
  7.09, 10.18, 8.91, 11.63, 11.63, 23.36, 11.63, 13.45, 10.18, 14.18, 10.27, 12,
  11.09, 12.73, 10.63, 12.45, 11.18, 11.82, 11.18, 11.63, 11.63, 11.63, 11.63,
  11.63, 11.63, 11.63, 11.63, 11.63, 11.63, 11.63, 11.63, 11.63, 11.63, 11.63,
  11.63, 12.45, 11.63,
];

const THIN_BLACK = { style: "thin" as const, color: { argb: "FF000000" } };
const ALL_BORDERS = {
  top: THIN_BLACK,
  left: THIN_BLACK,
  bottom: THIN_BLACK,
  right: THIN_BLACK,
};
const BASE_FONT = { name: "Calibri", family: 2, size: 11, color: { argb: "FF000000" } };

// Colonnes (1-based) du format officiel
const COL_VACANCES = 12; // L
const COL_FRAIS_GEN = 14; // N
const FIRST_MONTH_COL = 16; // P (Juillet), puis R, T, ... AH (Juin)
const COL_TOTAL = 36; // AJ
const MONTH_AMOUNT_COLS = TEN_MONTH_PERIODS.map((_, i) => FIRST_MONTH_COL + i * 2);
const TOTAL_ROW_COLS = [COL_FRAIS_GEN, ...MONTH_AMOUNT_COLS];

const FIN_MONTHS = [
  "JAN", "FEV", "MARS", "AVR", "MAI", "JUIN",
  "JUIL", "AOUT", "SEPT", "OCT", "NOV", "DEC",
];

/** Libellé de la ligne de clôture, ex : « FIN 09 DEC 14H » (heure de Dakar = UTC). */
export function buildFinLabel(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `FIN ${day} ${FIN_MONTHS[date.getUTCMonth()]} ${String(date.getUTCHours()).padStart(2, "0")}H`;
}

function styleOfficialCell(cell: ExcelJS.Cell, opts: { bold?: boolean; header?: boolean } = {}) {
  cell.font = { ...BASE_FONT, bold: opts.bold || undefined };
  cell.border = ALL_BORDERS;
  cell.alignment = opts.header
    ? { horizontal: "center", vertical: "top" }
    : { horizontal: "center" };
}

function numericOrText(raw: string | null | undefined): string | number {
  const v = (raw ?? "").trim();
  if (!v) return "";
  return /^\d+$/.test(v) ? Number(v) : v;
}

type CellValue = string | number | { formula: string; result?: number | string };

/**
 * Classeur .xlsx à jour :
 *  1) « Feuille1 » : la fiche scolarité au format exact du fichier de l'école
 *  2) « Transport » : suivi des 10 mois de transport (absent de la fiche d'origine)
 *  3) « Journal des reçus » : tous les reçus émis par l'application
 */
export async function generateDakarEduExcelWorkbook(
  schoolYearId: string,
  now: Date = new Date()
): Promise<Buffer> {
  const schoolYear = await prisma.schoolYear.findUniqueOrThrow({
    where: { id: schoolYearId },
  });

  const enrollments = await prisma.enrollment.findMany({
    where: { schoolYearId },
    include: {
      student: true,
      classRoom: true,
      feeSchedules: true,
      receipts: {
        where: { status: "ACTIF" },
        orderBy: { issuedAt: "asc" },
      },
    },
    orderBy: [
      { orderNumber: "asc" },
      { registrationDate: "asc" },
      { createdAt: "asc" },
    ],
  });

  const receipts = await prisma.receipt.findMany({
    where: { enrollment: { schoolYearId } },
    include: {
      enrollment: { include: { student: true, classRoom: true } },
      payment: { include: { cashier: true } },
    },
    orderBy: { issuedAt: "asc" },
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Complexe académique DakarEDU";
  workbook.created = now;

  // =========================================================================
  // FEUILLE 1 : fiche au format exact de l'école
  // =========================================================================
  const sheet = workbook.addWorksheet("Feuille1");
  const julyHeader = schoolYear.julyColumnLabel || "Juillet 2027";
  const headers = buildOfficialHeaders(julyHeader);

  const headerRow = sheet.addRow(headers);
  headerRow.eachCell((cell) => styleOfficialCell(cell, { bold: true, header: true }));

  enrollments.forEach((enr, idx) => {
    const rowNum = idx + 2;
    const findSched = (category: string, periodCode: string) =>
      enr.feeSchedules.find((s) => s.category === category && s.periodCode === periodCode);

    // N° de reçus : numéros historiques du fichier + reçus Scolarité émis par l'application
    const appReceipts = enr.receipts
      .filter((r) => r.receiptType === "SCOLARITE")
      .map((r) => r.receiptNumber);
    const legacyReceipts = (enr.legacyReceiptRaw ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const receiptNumbers = [...legacyReceipts, ...appReceipts.filter((n) => !legacyReceipts.includes(n))];

    const registrationLabel =
      enr.legacyDatesRaw ||
      (enr.registrationDate ? formatDateFR(enr.registrationDate) : "") ||
      (enr.receipts[0] ? formatDateFR(enr.receipts[0].issuedAt) : "");

    const monthGroup =
      enr.entryMonthLabel ||
      (enr.registrationDate ? getMonthGroupLabelForDate(enr.registrationDate) : "") ||
      (enr.receipts[0] ? getMonthGroupLabelForDate(enr.receipts[0].issuedAt) : "");

    const amountOf = (sched: ReturnType<typeof findSched>): string | number => {
      if (!sched) return "";
      if (sched.status === "EXONERE" && sched.paidAmount === 0) return "EXONERE";
      return sched.paidAmount > 0 ? sched.paidAmount : "";
    };
    const dateOf = (sched: ReturnType<typeof findSched>): string => {
      if (!sched) return "";
      if (sched.displayDateNote) return sched.displayDateNote;
      if ((sched.paidAmount > 0 || sched.status === "EXONERE") && sched.lastPaymentDate) {
        return formatDateFR(sched.lastPaymentDate);
      }
      return "";
    };

    const vac = findSched("COURS_VACANCES", "VACANCES");
    const fg = findSched("FRAIS_GENERAUX", "FRAIS_GEN");

    const values: CellValue[] = [
      idx === 0 ? 1 : { formula: `+A${rowNum - 1}+1`, result: idx + 1 },
      monthGroup,
      numericOrText(enr.socialCaseLabel),
      receiptNumbers.join(", "),
      registrationLabel,
      enr.student.firstName,
      enr.student.lastName,
      enr.student.birthDate ? formatDateFR(enr.student.birthDate) : "",
      enr.student.birthPlace || "",
      enr.classRoom.name,
      SECTION_LABELS[enr.classRoom.section],
      vac && vac.paidAmount > 0 ? vac.paidAmount : "",
      vac && vac.paidAmount > 0 ? dateOf(vac) : "",
      amountOf(fg),
      dateOf(fg),
    ];

    let rowTotal = fg?.paidAmount ?? 0;
    for (const period of TEN_MONTH_PERIODS) {
      const m = findSched("SCOLARITE", period.periodCode);
      values.push(amountOf(m), dateOf(m));
      rowTotal += m?.paidAmount ?? 0;
    }

    // SUM ignore le texte « EXONERE » (l'addition N2+P2+... du fichier d'origine donnait #VALEUR!)
    const sumRefs = TOTAL_ROW_COLS.map((c) => `${colIndexToLetter(c)}${rowNum}`).join(",");
    values.push({ formula: `SUM(${sumRefs})`, result: rowTotal });
    values.push(enr.observations || "");

    const row = sheet.addRow(values);
    for (let c = 1; c <= headers.length; c++) {
      styleOfficialCell(row.getCell(c));
    }
  });

  // Ligne de clôture « FIN 09 DEC 14H » avec les totaux par colonne
  const lastDataRow = enrollments.length + 1;
  const finRowNum = lastDataRow + 1;
  const finValues: CellValue[] = new Array(headers.length).fill("");
  finValues[4] = buildFinLabel(now);
  if (enrollments.length > 0) {
    for (const c of [COL_VACANCES, ...TOTAL_ROW_COLS]) {
      const letter = colIndexToLetter(c);
      let sum = 0;
      for (let r = 2; r <= lastDataRow; r++) {
        const v = sheet.getRow(r).getCell(c).value;
        if (typeof v === "number") sum += v;
      }
      finValues[c - 1] = { formula: `+SUM(${letter}2:${letter}${lastDataRow})`, result: sum };
    }
    let grand = 0;
    for (const c of [COL_VACANCES, ...TOTAL_ROW_COLS]) {
      const v = finValues[c - 1];
      if (typeof v === "object" && typeof v.result === "number") grand += v.result;
    }
    finValues[COL_TOTAL - 1] = {
      formula: `+SUM(L${finRowNum}:AI${finRowNum})`,
      result: grand,
    };
  }
  const finRow = sheet.addRow(finValues);
  for (let c = 1; c <= headers.length; c++) {
    styleOfficialCell(finRow.getCell(c), { bold: c === 5 || c === COL_TOTAL });
  }

  OFFICIAL_COL_WIDTHS.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  // =========================================================================
  // FEUILLE 2 : Transport (même présentation sobre)
  // =========================================================================
  const transportSheet = workbook.addWorksheet("Transport");
  const tHeaders = [
    "Ordre",
    "Prénoms",
    "NOMS",
    "Classes",
    "Zone",
    "Tarif mensuel",
    "N Reçu",
    ...TEN_MONTH_PERIODS.flatMap((p) => [
      p.periodCode === "2026-07" ? julyHeader : p.excelHeader,
      "Date",
    ]),
    "TOTAL",
    "Reste sur l'année",
  ];
  transportSheet
    .addRow(tHeaders)
    .eachCell((cell) => styleOfficialCell(cell, { bold: true, header: true }));

  const transportEnrollments = enrollments.filter(
    (e) =>
      e.transportZone !== "AUCUN" ||
      e.feeSchedules.some((s) => s.category === "TRANSPORT" && s.paidAmount > 0)
  );

  transportEnrollments.forEach((enr, idx) => {
    let totalPaid = 0;
    let totalExpected = 0;
    const rowData: (string | number)[] = [
      idx + 1,
      enr.student.firstName,
      enr.student.lastName,
      enr.classRoom.name,
      TRANSPORT_ZONE_INFO[enr.transportZone].shortLabel,
      enr.transportMonthlyFee || "",
      enr.receipts
        .filter((r) => r.receiptType === "TRANSPORT")
        .map((r) => r.receiptNumber)
        .join(", "),
    ];
    for (const period of TEN_MONTH_PERIODS) {
      const s = enr.feeSchedules.find(
        (x) => x.category === "TRANSPORT" && x.periodCode === period.periodCode
      );
      if (!s || s.status === "NON_APPLICABLE") {
        rowData.push("", "");
        continue;
      }
      totalExpected += s.expectedAmount;
      totalPaid += s.paidAmount;
      rowData.push(
        s.status === "EXONERE" && s.paidAmount === 0 ? "EXONERE" : s.paidAmount > 0 ? s.paidAmount : "",
        s.paidAmount > 0 && s.lastPaymentDate ? formatDateFR(s.lastPaymentDate) : ""
      );
    }
    rowData.push(totalPaid, Math.max(0, totalExpected - totalPaid));
    const row = transportSheet.addRow(rowData);
    for (let c = 1; c <= tHeaders.length; c++) styleOfficialCell(row.getCell(c));
  });

  transportSheet.columns.forEach((col, i) => {
    col.width = i === 1 ? 23 : i < 7 ? 12.5 : 11.6;
  });

  // =========================================================================
  // FEUILLE 3 : Journal des reçus
  // =========================================================================
  const receiptSheet = workbook.addWorksheet("Journal des reçus");
  const rHeaders = [
    "N Reçu",
    "Date",
    "Reçu",
    "Matricule",
    "Prénoms",
    "NOMS",
    "Classes",
    "Mode de paiement",
    "Référence",
    "Montant",
    "Statut",
    "Caissier",
  ];
  receiptSheet
    .addRow(rHeaders)
    .eachCell((cell) => styleOfficialCell(cell, { bold: true, header: true }));

  for (const r of receipts) {
    const row = receiptSheet.addRow([
      r.receiptNumber,
      formatDateFR(r.issuedAt),
      r.receiptType === "TRANSPORT" ? "Transport" : "Scolarité",
      r.enrollment.student.matricule,
      r.enrollment.student.firstName,
      r.enrollment.student.lastName,
      r.enrollment.classRoom.name,
      PAYMENT_METHOD_LABELS[r.payment.paymentMethod],
      r.payment.externalRef || "",
      r.amount,
      r.status === "ANNULE" ? "Annulé" : "Valide",
      r.payment.cashier?.name || "",
    ]);
    for (let c = 1; c <= rHeaders.length; c++) styleOfficialCell(row.getCell(c));
  }
  receiptSheet.columns.forEach((col, i) => {
    col.width = i === 4 ? 23 : 14;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
