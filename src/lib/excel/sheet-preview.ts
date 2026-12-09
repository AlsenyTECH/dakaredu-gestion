import type ExcelJS from "exceljs";

/**
 * Aperçu fidèle d'un classeur Excel, construit à partir du classeur même qui est téléchargé :
 * ce que l'on voit à l'écran est exactement ce que contient le fichier.
 */
export interface PreviewCell {
  text: string;
  colSpan: number;
  rowSpan: number;
  bold: boolean;
  size: number;
  align: "left" | "center" | "right";
  border: boolean;
}

export interface PreviewSheet {
  name: string;
  /** Largeur des colonnes, en caractères comme dans Excel. */
  widths: number[];
  /** Une entrée par cellule ; null pour une cellule couverte par une fusion. */
  rows: (PreviewCell | null)[][];
}

const DEFAULT_WIDTH = 8.43;
const DEFAULT_SIZE = 11;

function groupThousands(n: number, decimals: number) {
  const fixed = Math.abs(n).toFixed(decimals);
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${n < 0 ? "-" : ""}${grouped}${dec ? `,${dec}` : ""}`;
}

function formatNumber(n: number, numFmt: string | undefined) {
  if (numFmt && /#,##0/.test(numFmt)) {
    const decimals = (numFmt.match(/0\.(0+)/)?.[1] ?? "").length;
    return groupThousands(n, decimals);
  }
  if (numFmt && /0%/.test(numFmt)) return `${groupThousands(n * 100, 0)} %`;
  return String(n).replace(".", ",");
}

function formatDate(d: Date, numFmt: string | undefined) {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = String(d.getUTCFullYear());
  if (numFmt && /dd-mm-yyyy/i.test(numFmt)) return `${dd}-${mm}-${yyyy}`;
  return `${dd}/${mm}/${yyyy}`;
}

function valueText(value: ExcelJS.CellValue, numFmt: string | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return formatNumber(value, numFmt);
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "VRAI" : "FAUX";
  if (value instanceof Date) return formatDate(value, numFmt);
  if (typeof value === "object") {
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("formula" in value || "sharedFormula" in value) {
      const result = (value as { result?: ExcelJS.CellValue }).result;
      return valueText(result ?? null, numFmt);
    }
    if ("text" in value) return String((value as { text: unknown }).text);
    if ("error" in value) return String((value as { error: unknown }).error);
  }
  return String(value);
}

function isNumeric(value: ExcelJS.CellValue): boolean {
  if (typeof value === "number") return true;
  if (value && typeof value === "object" && ("formula" in value || "sharedFormula" in value)) {
    return typeof (value as { result?: unknown }).result === "number";
  }
  return false;
}

function hasBorder(cell: ExcelJS.Cell) {
  const b = cell.border;
  return Boolean(b && (b.top?.style || b.bottom?.style || b.left?.style || b.right?.style));
}

/** Plage fusionnée « B2:D4 » → coordonnées (base 1). */
function parseRange(range: string) {
  const m = range.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
  if (!m) return null;
  const col = (s: string) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return { top: Number(m[2]), left: col(m[1]), bottom: Number(m[4]), right: col(m[3]) };
}

function sheetMerges(ws: ExcelJS.Worksheet): string[] {
  // ExcelJS garde les fusions dans `model.merges` (forme « A1:C1 »).
  return ((ws.model as { merges?: string[] }).merges ?? []).slice();
}

export function worksheetToPreview(ws: ExcelJS.Worksheet): PreviewSheet {
  const rowCount = ws.rowCount;
  const colCount = ws.columnCount;

  const spans = new Map<string, { rowSpan: number; colSpan: number }>();
  const covered = new Set<string>();
  for (const range of sheetMerges(ws)) {
    const r = parseRange(range);
    if (!r) continue;
    spans.set(`${r.top}:${r.left}`, { rowSpan: r.bottom - r.top + 1, colSpan: r.right - r.left + 1 });
    for (let y = r.top; y <= r.bottom; y++) {
      for (let x = r.left; x <= r.right; x++) {
        if (y !== r.top || x !== r.left) covered.add(`${y}:${x}`);
      }
    }
  }

  const widths: number[] = [];
  for (let c = 1; c <= colCount; c++) widths.push(ws.getColumn(c).width ?? DEFAULT_WIDTH);

  const rows: (PreviewCell | null)[][] = [];
  for (let r = 1; r <= rowCount; r++) {
    const row = ws.getRow(r);
    const cells: (PreviewCell | null)[] = [];
    for (let c = 1; c <= colCount; c++) {
      if (covered.has(`${r}:${c}`)) {
        cells.push(null);
        continue;
      }
      const cell = row.getCell(c);
      const span = spans.get(`${r}:${c}`) ?? { rowSpan: 1, colSpan: 1 };
      const horizontal = cell.alignment?.horizontal;
      const align: PreviewCell["align"] =
        horizontal === "center" || horizontal === "centerContinuous"
          ? "center"
          : horizontal === "right"
            ? "right"
            : horizontal === "left"
              ? "left"
              : isNumeric(cell.value)
                ? "right"
                : "left";
      cells.push({
        text: valueText(cell.value, cell.numFmt),
        colSpan: span.colSpan,
        rowSpan: span.rowSpan,
        bold: Boolean(cell.font?.bold),
        size: cell.font?.size ?? DEFAULT_SIZE,
        align,
        border: hasBorder(cell),
      });
    }
    rows.push(cells);
  }
  return { name: ws.name, widths, rows };
}

export function workbookToPreview(wb: ExcelJS.Workbook): PreviewSheet[] {
  return wb.worksheets.map(worksheetToPreview);
}
