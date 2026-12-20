import { formatAmountPlain, formatDateFR } from "@/lib/domain/formatters";
import {
  SITUATION_COLUMNS,
  type ClassSituation,
  type SchoolSituation,
  type SituationLine,
  type SituationTotals,
  type StudentSituation,
} from "@/lib/domain/situation";
import { STATUS_TEXT, recoveryRate } from "@/lib/excel/export-situation";
import { unpaidMonthsText, type UnpaidReport } from "@/lib/domain/unpaid";

const amount = (n: number) => formatAmountPlain(n);
const blank = (n: number) => (n ? formatAmountPlain(n) : "");
const fdate = (d: Date) => formatDateFR(d).replace(/-/g, "/");

function dmy(day: string) {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

function Header({
  schoolYearLabel,
  today,
  landscape,
  title = "SITUATION DE SCOLARITÉ",
}: {
  schoolYearLabel: string;
  today: string;
  landscape?: boolean;
  title?: string;
}) {
  return (
    <>
      <header className="sit-head">
        <img className="sit-logo" src="/logo-dakaredu.jpg" alt="Complexe académique DakarEDU" />
        <div className="sit-year">Année scolaire {schoolYearLabel.replace("-", "/")}</div>
      </header>
      <h1 className="sit-title" style={landscape ? { marginTop: "4mm" } : undefined}>
        <span>{title}</span>
        <span>au {dmy(today)}</span>
      </h1>
    </>
  );
}

function Summary({ totals, today }: { totals: SituationTotals; today: string }) {
  return (
    <dl className="sit-summary">
      <div>
        <dt>Attendu pour l&apos;année</dt>
        <dd>{amount(totals.expected)} F</dd>
      </div>
      <div>
        <dt>Déjà versé</dt>
        <dd>{amount(totals.paid)} F</dd>
      </div>
      <div className="sit-key">
        <dt>Arriérés au {dmy(today)}</dt>
        <dd>{amount(totals.arrears)} F</dd>
      </div>
      <div>
        <dt>Reste à payer sur l&apos;année</dt>
        <dd>{amount(totals.remaining)} F</dd>
      </div>
    </dl>
  );
}

function lineState(l: SituationLine) {
  if (!l.due && l.paid === 0 && l.status !== "EXONERE" && l.status !== "NON_APPLICABLE") return "À venir";
  return STATUS_TEXT[l.status] ?? l.status;
}

export function StudentSituationSheet({ situation: s, today }: { situation: StudentSituation; today: string }) {
  return (
    <article className="sit-sheet">
      <Header schoolYearLabel={s.schoolYearLabel} today={today} />
      <dl className="sit-subject">
        <dt>Élève</dt>
        <dd>
          {s.firstName} {s.lastName}
        </dd>
        <dt>Classe</dt>
        <dd>{s.className}</dd>
      </dl>
      <table className="sit-table">
        <thead>
          <tr>
            <th>Prestation</th>
            <th>Montant dû</th>
            <th>Versé</th>
            <th>Reste</th>
            <th>État</th>
            <th>Dernier paiement</th>
          </tr>
        </thead>
        <tbody>
          {s.lines.map((l) => (
            <tr key={l.code}>
              <td>{l.label}</td>
              <td className="r">{blank(l.expected)}</td>
              <td className="r">{blank(l.paid)}</td>
              <td className={`r${l.due && l.remaining > 0 ? " sit-late" : ""}`}>{blank(l.remaining)}</td>
              <td className="c">{lineState(l)}</td>
              <td className="c">{l.lastPaymentDate ? fdate(l.lastPaymentDate) : ""}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>TOTAL</td>
            <td className="r">{amount(s.totals.expected)}</td>
            <td className="r">{amount(s.totals.paid)}</td>
            <td className="r">{amount(s.totals.remaining)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
      <p className="sit-legend">
        <i />
        Montant grisé : échu et non réglé à la date de la situation.
      </p>
      <Summary totals={s.totals} today={today} />

      {s.payments.length > 0 && (
        <>
          <h2 className="sit-h2">Versements de scolarité</h2>
          <table className="sit-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Reçu n°</th>
                <th>Montant</th>
              </tr>
            </thead>
            <tbody>
              {s.payments.map((p) => (
                <tr key={p.receiptNumber}>
                  <td className="c">{fdate(p.date)}</td>
                  <td className="c">{p.receiptNumber}</td>
                  <td className="r">{amount(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <footer className="sit-foot">
        <p>Fait à Dakar, le {dmy(today)}</p>
        <p className="sit-sign">LE COMPTABLE</p>
      </footer>
    </article>
  );
}

function monthCell(l: SituationLine) {
  if (l.status === "EXONERE") return "Exo.";
  if (l.status === "NON_APPLICABLE") return "–";
  return blank(l.paid);
}

export function ClassSituationSheet({ situation: c, today }: { situation: ClassSituation; today: string }) {
  return (
    <article className="sit-sheet sit-landscape">
      <Header schoolYearLabel={c.schoolYearLabel} today={today} landscape />
      <dl className="sit-subject">
        <dt>Classe</dt>
        <dd>
          {c.className} · {c.students.length} élève{c.students.length > 1 ? "s" : ""} · {c.lateCount} en retard de
          paiement
        </dd>
      </dl>
      <table className="sit-table sit-compact">
        <thead>
          <tr>
            <th>N°</th>
            <th>Prénom et nom</th>
            {SITUATION_COLUMNS.map((m) => (
              <th key={m.code}>{m.shortLabel}</th>
            ))}
            <th>Versé</th>
            <th>Arriérés</th>
            <th>Reste année</th>
          </tr>
        </thead>
        <tbody>
          {c.students.map((s, i) => (
            <tr key={s.enrollmentId}>
              <td className="c">{i + 1}</td>
              <td className="sit-name">
                {s.firstName} {s.lastName}
              </td>
              {s.lines.map((l) => (
                <td key={l.code} className={`r${l.due && l.remaining > 0 ? " sit-late" : ""}`}>
                  {monthCell(l)}
                </td>
              ))}
              <td className="r">{blank(s.totals.paid)}</td>
              <td className="r">{blank(s.totals.arrears)}</td>
              <td className="r">{blank(s.totals.remaining)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>TOTAL</td>
            {SITUATION_COLUMNS.map((m, i) => (
              <td key={m.code} className="r">
                {blank(c.students.reduce((n, s) => n + s.lines[i].paid, 0))}
              </td>
            ))}
            <td className="r">{amount(c.totals.paid)}</td>
            <td className="r">{amount(c.totals.arrears)}</td>
            <td className="r">{amount(c.totals.remaining)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="sit-legend">
        <i />
        Case grisée : mensualité échue non soldée (le montant affiché est ce qui a été versé). Exo. : exonéré.
      </p>
      <Summary totals={c.totals} today={today} />
      <footer className="sit-foot">
        <p>Fait à Dakar, le {dmy(today)}</p>
        <p className="sit-sign">LE COMPTABLE</p>
      </footer>
    </article>
  );
}

export function SchoolSituationSheet({ situation: s, today }: { situation: SchoolSituation; today: string }) {
  const pct = (t: SituationTotals) => `${Math.round(recoveryRate(t) * 100)} %`;
  return (
    <article className="sit-sheet sit-landscape">
      <Header schoolYearLabel={s.schoolYearLabel} today={today} landscape />
      <dl className="sit-subject">
        <dt>Portée</dt>
        <dd>
          Toute l&apos;école · {s.classes.length} classes · {s.effectif} élèves · {s.lateCount} en retard de paiement
        </dd>
      </dl>
      <table className="sit-table">
        <thead>
          <tr>
            <th>Classe</th>
            <th>Effectif</th>
            <th>Attendu année</th>
            <th>Versé</th>
            <th>Reste année</th>
            <th>Dû à ce jour</th>
            <th>Arriérés</th>
            <th>Élèves en retard</th>
            <th>Recouvrement</th>
          </tr>
        </thead>
        <tbody>
          {s.classes.map((c) => (
            <tr key={c.classRoomId}>
              <td>{c.className}</td>
              <td className="c">{c.effectif}</td>
              <td className="r">{amount(c.totals.expected)}</td>
              <td className="r">{amount(c.totals.paid)}</td>
              <td className="r">{amount(c.totals.remaining)}</td>
              <td className="r">{amount(c.totals.dueExpected)}</td>
              <td className={`r${c.totals.arrears > 0 ? " sit-late" : ""}`}>{amount(c.totals.arrears)}</td>
              <td className="c">{c.lateCount}</td>
              <td className="c">{pct(c.totals)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>TOTAL</td>
            <td className="c">{s.effectif}</td>
            <td className="r">{amount(s.totals.expected)}</td>
            <td className="r">{amount(s.totals.paid)}</td>
            <td className="r">{amount(s.totals.remaining)}</td>
            <td className="r">{amount(s.totals.dueExpected)}</td>
            <td className="r">{amount(s.totals.arrears)}</td>
            <td className="c">{s.lateCount}</td>
            <td className="c">{pct(s.totals)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="sit-legend">
        Recouvrement : part de ce qui était dû à ce jour (frais généraux et mensualités échues) déjà versée.
      </p>
      <Summary totals={s.totals} today={today} />
      <footer className="sit-foot">
        <p>Fait à Dakar, le {dmy(today)}</p>
        <p className="sit-sign">LE COMPTABLE</p>
      </footer>
    </article>
  );
}

/** Impayés à date (frais généraux et mensualités), classe par classe : seuls les élèves qui doivent. */
export function UnpaidSheet({ report: r, oneClass }: { report: UnpaidReport; oneClass: boolean }) {
  const day = r.day;
  return (
    <article className="sit-sheet">
      <Header schoolYearLabel={r.schoolYearLabel} today={day} title="IMPAYÉS DE SCOLARITÉ" />
      <dl className="sit-subject">
        <dt>Portée</dt>
        <dd>
          {oneClass && r.classes[0] ? `Classe ${r.classes[0].className}` : "Toute l'école"} · {r.count} élève
          {r.count > 1 ? "s" : ""} en retard sur {r.effectif}
        </dd>
      </dl>
      {r.count === 0 ? (
        <p>Aucun impayé de scolarité au {dmy(day)}.</p>
      ) : (
        <table className="sit-table">
          <thead>
            <tr>
              <th>N°</th>
              <th>Prénom et nom</th>
              <th>Mois impayés</th>
              <th>Montant dû</th>
            </tr>
          </thead>
          {r.classes
            .filter((c) => c.students.length > 0)
            .map((c) => (
              <tbody key={c.classRoomId}>
                {!oneClass && (
                  <tr className="sit-group">
                    <td colSpan={4}>
                      {c.className} · {c.students.length} élève{c.students.length > 1 ? "s" : ""} sur {c.effectif}
                    </td>
                  </tr>
                )}
                {c.students.map((s) => (
                  <tr key={s.enrollmentId}>
                    <td className="c">{s.orderNumber ?? ""}</td>
                    <td className="sit-name">
                      {s.firstName} {s.lastName}
                    </td>
                    <td>{unpaidMonthsText(s.items)}</td>
                    <td className="r">{amount(s.total)}</td>
                  </tr>
                ))}
                {!oneClass && (
                  <tr className="sit-subtotal">
                    <td colSpan={3}>Total {c.className}</td>
                    <td className="r">{amount(c.total)}</td>
                  </tr>
                )}
              </tbody>
            ))}
          <tfoot>
            <tr>
              <td colSpan={3}>TOTAL DES IMPAYÉS</td>
              <td className="r">{amount(r.total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
      <p className="sit-legend">
        Frais généraux et mensualités arrivés au {dmy(day)} (un mois est dû dès le 1er), transport non compris. Entre
        parenthèses : ce qui reste sur un mois en partie réglé.
      </p>
      <footer className="sit-foot">
        <p>Fait à Dakar, le {dmy(day)}</p>
        <p className="sit-sign">LE COMPTABLE</p>
      </footer>
    </article>
  );
}
