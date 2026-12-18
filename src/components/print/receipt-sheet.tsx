import React from "react";
import { SCHOOL_BANK_INFO } from "@/lib/domain/constants";
import { formatAmountPlain } from "@/lib/domain/formatters";
import type { ReceiptSnapshotData } from "@/lib/receipts/types";

/**
 * Reçu officiel au format A4, reproduit d'après le modèle Word de l'école (RECU.docx).
 * Les positions sont en millimètres, relevées sur le modèle.
 * - Scolarité : tableau des prestations (Frais Généraux + 10 mois), avec « Déjà payé » et « Payé ce jour ».
 * - Transport et autres prestations : tableau Désignation / Montant.
 */
export function ReceiptSheet({
  snapshot,
  qrDataUrl,
  isCancelled = false,
}: {
  snapshot: ReceiptSnapshotData;
  qrDataUrl?: string;
  isCancelled?: boolean;
}) {
  const isScolarite = snapshot.receiptType === "SCOLARITE";
  const title =
    snapshot.receiptType === "TRANSPORT" ? "Reçu de paiement TRANSPORT" : "Reçu de paiement";
  const s = snapshot.student;
  const amount = (n: number) => (n > 0 ? formatAmountPlain(n) : "");

  return (
    <div className="a4-sheet">
      {isCancelled && <div className="a4-cancelled">ANNULÉ</div>}

      {/* En-tête */}
      <img src="/logo-dakaredu.jpg" alt="Complexe académique DakarEDU" className="a4-logo" />
      <div className={isScolarite ? "a4-year a4-year--scol" : "a4-year a4-year--other"}>
        Année scolaire {snapshot.schoolYearLabel}
      </div>
      {isScolarite && <div className="a4-date a4-date--scol">{snapshot.dateHeaderText}</div>}

      <div className="a4-bar">
        <div className="a4-bar-black">
          <span className="a4-objet">Objet</span>
          <span className="a4-objet-colon">:</span>
          <span className="a4-title">{title}</span>
        </div>
      </div>

      {/* Identité de l'élève */}
      <div className={isScolarite ? "a4-identity a4-identity--scol" : "a4-identity a4-identity--other"}>
        {snapshot.payer ? (
          <>
            <p>
              <b><i>Reçu de :</i></b> {snapshot.payer.name}
            </p>
            <p>
              <b><i>Rubrique :</i></b> {snapshot.payer.rubric}
            </p>
          </>
        ) : (
          <>
            <p>
              <b><i>Prénom(s) :</i></b> {s.firstName}
            </p>
            <p>
              <b><i>Nom : {s.lastName}</i></b>
            </p>
            <p>
              <b><i>Classe :</i></b> {s.className}
            </p>
            <p>
              <i>Date de Naissance</i> <b><i>: {s.birthDateText}</i></b>
            </p>
          </>
        )}
      </div>
      <div className={isScolarite ? "a4-number a4-number--scol" : "a4-number a4-number--other"}>
        <i>Reçu numéro&nbsp; : {snapshot.receiptNumber}</i>
      </div>
      {!isScolarite && <div className="a4-date a4-date--other">{snapshot.dateHeaderText}</div>}
      {snapshot.retro && (
        <div className={isScolarite ? "a4-retro a4-retro--scol" : "a4-retro a4-retro--other"}>
          <b>DUPLICATA</b>
          <br />
          Paiement du {snapshot.retro.paymentDateText}
          <br />
          Établi le {snapshot.retro.establishedOnText}
          {snapshot.retro.paperReceiptRef && (
            <>
              <br />
              Reçu original n° {snapshot.retro.paperReceiptRef}
            </>
          )}
        </div>
      )}

      {/* Tableau */}
      {isScolarite ? <ScolariteTable snapshot={snapshot} amount={amount} /> : <SimpleTable snapshot={snapshot} />}

      {/* Un duplicata ne mentionne pas d'où vient le paiement : pas de ligne « Mode de paiement ». */}
      {!snapshot.retro && (
        <p className={isScolarite ? "a4-paid-by a4-paid-by--scol" : "a4-paid-by a4-paid-by--other"}>
          <i>
            Mode de paiement : {snapshot.paymentMethodLabel}
            {snapshot.externalRef ? ` — réf. ${snapshot.externalRef}` : ""}
            {snapshot.chequeBank ? ` — ${snapshot.chequeBank}` : ""}
          </i>
        </p>
      )}

      {/* Références bancaires */}
      <div className={isScolarite ? "a4-bank a4-bank--scol" : "a4-bank a4-bank--other"}>
        <p className="a4-bank-label">
          <span className="a4-underline">Références bancaires</span> :
        </p>
        <table className="a4-table a4-table--bank">
          <colgroup>
            <col style={{ width: "19.4%" }} />
            <col style={{ width: "15.5%" }} />
            <col style={{ width: "18.5%" }} />
            <col style={{ width: "11.2%" }} />
            <col style={{ width: "35.4%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td>Code banque</td>
              <td>Code agence</td>
              <td>Numéro compte</td>
              <td>Clé RIB</td>
              <td>Domiciliation</td>
            </tr>
            <tr>
              <td>{SCHOOL_BANK_INFO.codeBanque}</td>
              <td>{SCHOOL_BANK_INFO.codeAgence}</td>
              <td>{SCHOOL_BANK_INFO.numeroCompte}</td>
              <td>{SCHOOL_BANK_INFO.cleRib}</td>
              <td>{SCHOOL_BANK_INFO.domiciliation}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className={isScolarite ? "a4-compta a4-compta--scol" : "a4-compta a4-compta--other"}>La comptabilité</div>

      {qrDataUrl && (
        <div className="a4-qr">
          <img src={qrDataUrl} alt="" />
          <span>Vérifier ce reçu</span>
        </div>
      )}
    </div>
  );
}

function ScolariteTable({
  snapshot,
  amount,
}: {
  snapshot: ReceiptSnapshotData;
  amount: (n: number) => string;
}) {
  const rows = snapshot.scolariteRows ?? [];
  const vac = snapshot.vacationCourseRow;
  const previous = (r: { previouslyPaidAmount?: number; cumulativePaidAmount: number; paidTodayAmount: number }) =>
    r.previouslyPaidAmount ?? r.cumulativePaidAmount - r.paidTodayAmount;
  const totalPrevious =
    rows.reduce((t, r) => t + previous(r), 0) + (vac ? (vac.previouslyPaidAmount ?? vac.amount - vac.paidTodayAmount) : 0);

  return (
    <table className="a4-table a4-table--scol">
      <colgroup>
        <col style={{ width: "41.5%" }} />
        <col style={{ width: "19%" }} />
        <col style={{ width: "20.5%" }} />
        <col style={{ width: "19%" }} />
      </colgroup>
      <thead>
        <tr className="a4-head">
          <th>Prestations</th>
          <th>Déjà payé (FCFA)</th>
          <th>Payé ce jour (FCFA)</th>
          <th>Dates</th>
        </tr>
      </thead>
      <tbody>
        {vac && (
          <tr className={vac.paidTodayAmount > 0 ? "a4-today" : undefined}>
            <td>Cours de vacances</td>
            <td>{amount(vac.previouslyPaidAmount ?? vac.amount - vac.paidTodayAmount)}</td>
            <td className="a4-today-cell">{amount(vac.paidTodayAmount)}</td>
            <td>{vac.dateLabel}</td>
          </tr>
        )}
        {rows.map((r) => {
          const prev = previous(r);
          return (
            <tr key={r.periodCode} className={r.paidTodayAmount > 0 ? "a4-today" : undefined}>
              <td>{r.label}</td>
              <td>{r.isExempt && r.cumulativePaidAmount === 0 ? "EXONERE" : amount(prev)}</td>
              <td className="a4-today-cell">{amount(r.paidTodayAmount)}</td>
              <td>{r.cumulativePaidAmount > 0 || r.isExempt ? r.dateLabel : ""}</td>
            </tr>
          );
        })}
        <tr>
          <td>&nbsp;</td>
          <td />
          <td />
          <td />
        </tr>
        <tr className="a4-total">
          <td className="a4-center">TOTAL</td>
          <td>{formatAmountPlain(totalPrevious)}</td>
          <td className="a4-today-cell">{formatAmountPlain(snapshot.paidTodayAmount)}</td>
          <td />
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4} className="a4-cumul">
            Total versé à ce jour : <b>{formatAmountPlain(snapshot.cumulativeTotalAmount)} FCFA</b>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

function SimpleTable({ snapshot }: { snapshot: ReceiptSnapshotData }) {
  const lines =
    snapshot.receiptType === "TRANSPORT"
      ? (snapshot.transportLines ?? []).map((l) => ({ designation: l.designation, amount: l.amount }))
      : (snapshot.otherLines ?? []);
  const blanks = Math.max(0, 3 - lines.length);
  return (
    <table className="a4-table a4-table--simple">
      <colgroup>
        <col style={{ width: "43.5%" }} />
        <col style={{ width: "56.5%" }} />
      </colgroup>
      <thead>
        <tr className="a4-head">
          <th>Désignation</th>
          <th>Montant (FCFA)</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={i}>
            <td>{l.designation}</td>
            <td>{formatAmountPlain(l.amount)}</td>
          </tr>
        ))}
        {Array.from({ length: blanks }).map((_, i) => (
          <tr key={`b${i}`}>
            <td>&nbsp;</td>
            <td />
          </tr>
        ))}
        <tr className="a4-total">
          <td className="a4-center">TOTAL</td>
          <td>{formatAmountPlain(snapshot.paidTodayAmount)}</td>
        </tr>
      </tbody>
    </table>
  );
}
