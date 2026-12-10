import React from "react";
import { SCHOOL_BANK_INFO } from "@/lib/domain/constants";
import { formatAmountPlain } from "@/lib/domain/formatters";
import type { StudentInvoice } from "@/lib/domain/invoice-data";

/**
 * Facture à date, reproduite d'après le modèle Word de l'école (facture.docx) :
 * même en-tête que le reçu de scolarité, tableau Prestations / Montant réglé / Date de règlement /
 * Total dû à date / Solde annuel.
 */
export function InvoiceSheet({
  data,
  schoolYearLabel,
  dateHeaderText,
}: {
  data: StudentInvoice;
  schoolYearLabel: string;
  dateHeaderText: string;
}) {
  const { invoice } = data;
  const amount = (n: number) => (n > 0 ? formatAmountPlain(n) : "");
  return (
    <div className="a4-sheet">
      <img src="/logo-dakaredu.jpg" alt="Complexe académique DakarEDU" className="a4-logo" />
      <div className="a4-year a4-year--scol">Année scolaire {schoolYearLabel}</div>
      <div className="a4-date a4-date--scol">{dateHeaderText}</div>

      <div className="a4-bar">
        <div className="a4-bar-black">
          <span className="a4-objet">Objet</span>
          <span className="a4-objet-colon">:</span>
          <span className="a4-title">Facture de Paiement</span>
        </div>
      </div>

      <div className="a4-identity a4-identity--scol">
        <p>
          <b><i>Prénom(s) :</i></b> {data.firstName}
        </p>
        <p>
          <b><i>Nom : {data.lastName}</i></b>
        </p>
        <p>
          <b><i>Classe :</i></b> {data.className}
        </p>
        <p>
          <i>Date de Naissance</i> <b><i>: {data.birthDateText}</i></b>
        </p>
      </div>

      <table className="a4-table a4-table--scol a4-table--invoice">
        <colgroup>
          <col style={{ width: "32.2%" }} />
          <col style={{ width: "19.9%" }} />
          <col style={{ width: "17.1%" }} />
          <col style={{ width: "15.3%" }} />
          <col style={{ width: "15.5%" }} />
        </colgroup>
        <thead>
          <tr className="a4-head">
            <th>Prestations</th>
            <th>Montant réglé</th>
            <th>Date de Règlement</th>
            <th>Total DU A date</th>
            <th>Solde Annuel</th>
          </tr>
        </thead>
        <tbody>
          {invoice.rows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              <td>{r.exempt ? "EXONERE" : amount(r.paid)}</td>
              <td>{r.paidDateLabel}</td>
              <td>{amount(r.dueToDate)}</td>
              <td>{amount(r.annualBalance)}</td>
            </tr>
          ))}
          <tr>
            <td>&nbsp;</td>
            <td />
            <td />
            <td />
            <td />
          </tr>
          <tr className="a4-total">
            <td className="a4-center">TOTAL</td>
            <td>{formatAmountPlain(invoice.totals.paid)}</td>
            <td />
            <td>{formatAmountPlain(invoice.totals.dueToDate)}</td>
            <td>{formatAmountPlain(invoice.totals.annualBalance)}</td>
          </tr>
        </tbody>
      </table>

      <div className="a4-bank a4-bank--scol">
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

      <div className="a4-compta a4-compta--scol">La comptabilité</div>
    </div>
  );
}
