import React from "react";
import type { DailyBilan } from "@/lib/domain/bilan";
import { formatAmountPlain } from "@/lib/domain/formatters";

function Row({
    label,
    value,
    small,
    strong,
    plain,
  }: {
    label: React.ReactNode;
    value?: number;
    small?: boolean;
    strong?: boolean;
    plain?: boolean;
  }) {
  return (
    <tr>
      <td className={small ? "bl-small" : strong ? "bl-strong" : "bl-label"}>{label}</td>
      <td className={plain ? "bl-val-plain" : strong ? "bl-val-big" : "bl-val"}>{value !== undefined && value > 0 ? formatAmountPlain(value) : ""}</td>
      <td />
    </tr>
  )
}

/**
 * Bilan du jour sur deux pages A4, reproduit d'après le modèle Word de l'école (BILAN.docx).
 * Page 1 : entrées, sorties, recettes en espèces. Page 2 : dépenses diverses, chèques, signatures.
 */
export function BilanSheet({
  bilan,
  schoolYearLabel,
  responsable,
  caissiere,
}: {
  bilan: DailyBilan;
  schoolYearLabel: string; // « 2026/2027 »
  responsable: string;
  caissiere: string;
}) {
  const v = (n: number) => (n > 0 ? formatAmountPlain(n) : "");
  const [y, m, d] = bilan.day.split("-").map(Number);
  const startYear = Number(schoolYearLabel.slice(0, 4));
  const expenseRows = Math.max(16, bilan.expenses.length);
  const chequeRows = Math.max(15, bilan.chequeRows.length);
  const g = bilan.nonEspeces;
  // Les jours sans recette hors élèves, le bilan reste identique au modèle Word.
  const hasOther = bilan.autresRecettes > 0;

  return (
    <>
      <div className="a4-sheet bl-page">
        <img className="bl-logo" src="/logo-dakaredu.jpg" alt="" />
        <div className="bl-year">Année scolaire {schoolYearLabel}</div>
        <div className="bl-title">
          <span>BILAN DU :</span>
          <span>
            {d}/{m}/ {y}
          </span>
        </div>

        <div className="bl-body">
          <table className="bl-table">
            <colgroup><col style={{ width: "78.5mm" }} /><col style={{ width: "47.5mm" }} /><col /></colgroup>
            <tbody>
              <tr>
                <td colSpan={3} className="bl-head">
                  ENTREES
                </td>
              </tr>
              <Row label={`INSCRIPTIONS (A) ${startYear}-${startYear + 1}`} value={bilan.inscriptions} strong />
            </tbody>
          </table>

          <table className="bl-table">
            <colgroup><col style={{ width: "78.5mm" }} /><col style={{ width: "47.5mm" }} /><col /></colgroup>
            <tbody>
              <Row label={`SCOLARITES ${startYear} / ${startYear + 1}`} value={bilan.scolariteCourante} small />
              <Row label={`SCOLARITE  ${startYear - 1}/ ${startYear}`} value={bilan.scolariteAnterieure} small />
              <Row label="TOTAL MENSUALITES (B)" value={bilan.totalMensualites} strong />
            </tbody>
          </table>

          <table className="bl-table">
            <colgroup><col style={{ width: "78.5mm" }} /><col style={{ width: "47.5mm" }} /><col /></colgroup>
            <tbody>
              <tr>
                <td colSpan={3} className="bl-head bl-head-small">
                  PRESTATIONS ANNEXES
                </td>
              </tr>
              <Row label="CANTINE" value={bilan.cantine} small />
              <Row label={<b>COURS DE VACANCE</b>} value={bilan.coursVacances} small />
              <Row label="TRANSPORT" value={bilan.transport} small />
              <Row label="CAMP" value={bilan.camp} small />
              <Row label="UNIFORME" value={bilan.uniforme} small />
              {bilan.autresPrestations > 0 && <Row label="AUTRES PRESTATIONS" value={bilan.autresPrestations} small />}
              <Row label="TOTAL PRESTATIONS ANNEXES (C)" value={bilan.totalAnnexes} strong />
              <tr>
                <td colSpan={3} className="bl-head bl-head-small">
                  ARRIERES PRESTATIONS ANNEXES
                </td>
              </tr>
              <Row label="ARRIERESFASCICULES" value={bilan.fasciculesArrieres} small />
              <Row label="ARRIERES UNIFORMES" value={bilan.uniformesArrieres} small />
              <Row label="INSCRIPTION BEFEM ARRIERES 2023-2024" value={bilan.befemArrieres} small />
              <Row
                label={
                  <>
                    TOTAL ARRIERES PRESTATIONS ANNEXES <span className="bl-d">(D)</span>
                  </>
                }
                value={bilan.totalArrieres}
                small
              />
              {hasOther && (
                <>
                  <tr>
                    <td colSpan={3} className="bl-head bl-head-small">
                      AUTRES RECETTES (HORS ELEVES)
                    </td>
                  </tr>
                  {bilan.autresRecettesParRubrique.map((r) => (
                    <Row key={r.rubrique} label={r.rubrique.toUpperCase()} value={r.montant} small />
                  ))}
                  <Row label="TOTAL AUTRES RECETTES (H)" value={bilan.autresRecettes} small />
                </>
              )}
              <tr>
                <td className="bl-strong bl-e">TOTAL RECETTES ({hasOther ? "A+B+C+D+H" : "A+B+C+D"}) = (E)</td>
                <td className="bl-val-big bl-e">{v(bilan.totalRecettes)}</td>
                <td />
              </tr>
            </tbody>
          </table>

          <table className="bl-table">
            <colgroup><col style={{ width: "78.5mm" }} /><col style={{ width: "47.5mm" }} /><col /></colgroup>
            <tbody>
              <tr>
                <td colSpan={3} className="bl-head">
                  SORTIES
                </td>
              </tr>
              <Row label="BONS" value={bilan.bons} />
              <Row label="ORANGE" value={bilan.orange} plain />
              <Row label="WAVE" value={bilan.wave} plain />
              {bilan.virement > 0 && <Row label="VIREMENT" value={bilan.virement} plain />}
              <Row label="TOTAL DEPENSES DIVERSES : (F)" value={bilan.totalDepenses} strong />
            </tbody>
          </table>

          <table className="bl-table">
            <colgroup><col style={{ width: "78.5mm" }} /><col style={{ width: "47.5mm" }} /><col /></colgroup>
            <tbody>
              <Row label="CHEQUES (G)" value={bilan.cheques} strong />
            </tbody>
          </table>

          <div className="bl-especes">
            RECETTES DU JOUR EN ESPECES : E-F-G = {formatAmountPlain(bilan.totalRecettes)}-
            {formatAmountPlain(bilan.totalDepenses)}-{formatAmountPlain(g)}
          </div>

          <div className="bl-resume">
            <div className="bl-resume-label">
              RESUME DES
              <br />
              DEPENSES
            </div>
            <div className="bl-resume-box">TOTAL={formatAmountPlain(bilan.especes)} FCFA</div>
          </div>
        </div>
      </div>

      <div className="a4-sheet bl-page bl-page2">
        <p className="bl-p2-title">DIVERSES</p>
        <table className="bl-grid">
          <thead>
            <tr>
              <td style={{ width: "6mm" }}>N°</td>
              <td>DEPENSES</td>
              <td style={{ width: "15mm" }}>MONTANT</td>
              <td style={{ width: "21mm" }}>OBSERVATIONS</td>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: expenseRows }, (_, i) => {
              const e = bilan.expenses[i];
              return (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{e ? e.designation : i === 0 ? "DEPENSES" : ""}</td>
                  <td className="bl-num">{e ? formatAmountPlain(e.montant) : ""}</td>
                  <td>{e?.observations ?? ""}</td>
                </tr>
              );
            })}
            <tr>
              <td>{expenseRows + 1}</td>
              <td className="bl-total">TOTAL</td>
              <td className="bl-num bl-total-num">{v(bilan.totalDepenses)}</td>
              <td />
            </tr>
          </tbody>
        </table>

        <p className="bl-p2-title">RESUME CHEQUES</p>
        <table className="bl-grid bl-grid-cheques">
          <thead>
            <tr>
              <td style={{ width: "6mm" }}>N°</td>
              <td>NUMERO ET BANQUES</td>
              <td style={{ width: "18mm" }}>MONTANT</td>
              <td style={{ width: "30mm" }}>EMMETEUR</td>
              <td style={{ width: "19mm" }}>PROFIT</td>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: chequeRows }, (_, i) => {
              const c = bilan.chequeRows[i];
              return (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{c?.numeroEtBanque ?? ""}</td>
                  <td className="bl-num">{c ? formatAmountPlain(c.montant) : ""}</td>
                  <td>{c?.emetteur ?? ""}</td>
                  <td>{c?.profit ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="bl-sign">
          <div>
            <p>LE RESPONSABLE</p>
            <p>{responsable}</p>
          </div>
          <div>
            <p>LA CAISSIERE</p>
            <p>{caissiere}</p>
          </div>
        </div>
      </div>
    </>
  );
}
