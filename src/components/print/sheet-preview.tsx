"use client";

import { useState } from "react";
import type { PreviewSheet } from "@/lib/excel/sheet-preview";

/** Largeur Excel (en caractères) → pixels, comme Excel à 100 %. */
function colPx(width: number) {
  return Math.round(width * 7 + 5);
}

function colLetter(i: number) {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Aperçu d'un classeur : la grille telle qu'Excel l'affichera, onglet par onglet. */
export function SheetPreview({ sheets, fileName }: { sheets: PreviewSheet[]; fileName: string }) {
  const [index, setIndex] = useState(0);
  const sheet = sheets[index] ?? sheets[0];
  if (!sheet) return null;

  return (
    <figure className="xl">
      <figcaption className="xl-file">{fileName}</figcaption>
      <div className="xl-scroll">
        <table className="xl-grid">
          <colgroup>
            <col style={{ width: 40 }} />
            {sheet.widths.map((w, i) => (
              <col key={i} style={{ width: colPx(w) }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="xl-corner" aria-hidden />
              {sheet.widths.map((_, i) => (
                <th key={i} className="xl-col" scope="col">
                  {colLetter(i)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, r) => (
              <tr key={r}>
                <th className="xl-row" scope="row">
                  {r + 1}
                </th>
                {row.map((cell, c) =>
                  cell === null ? null : (
                    <td
                      key={c}
                      colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                      rowSpan={cell.rowSpan > 1 ? cell.rowSpan : undefined}
                      className={cell.border ? "xl-b" : undefined}
                      style={{
                        textAlign: cell.align,
                        fontWeight: cell.bold ? 700 : undefined,
                        fontSize: cell.size !== 11 ? `${(cell.size / 11).toFixed(2)}em` : undefined,
                      }}
                    >
                      {cell.text}
                    </td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sheets.length > 1 && (
        <div className="xl-tabs" role="tablist" aria-label="Feuilles du classeur">
          {sheets.map((s, i) => (
            <button
              key={s.name}
              type="button"
              role="tab"
              aria-selected={i === index}
              className="xl-tab"
              onClick={() => setIndex(i)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}
