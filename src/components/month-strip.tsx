import { TEN_MONTH_PERIODS } from "@/lib/domain/constants";
import { isPeriodDue } from "@/lib/domain/periods";

const STATUS_TEXT: Record<string, string> = {
  SOLDE: "payé",
  PARTIEL: "partiel",
  NON_PAYE: "non payé",
  EXONERE: "exonéré",
  NON_APPLICABLE: "non concerné",
};

interface MonthStripProps {
  schedules: { periodCode: string; status: string }[];
  className?: string;
}

/** Bande des 10 mensualités (Juillet puis Octobre à Juin), lisible d'un coup d'œil. */
export function MonthStrip({ schedules, className = "" }: MonthStripProps) {
  const byCode = new Map(schedules.map((s) => [s.periodCode, s.status]));
  const label = TEN_MONTH_PERIODS.map(
    (p) => `${p.shortLabel} ${STATUS_TEXT[byCode.get(p.periodCode) ?? "NON_PAYE"]}`
  ).join(", ");

  return (
    <div className={`month-strip ${className}`} role="img" aria-label={label} title={label}>
      {TEN_MONTH_PERIODS.map((p) => (
        <span
          key={p.periodCode}
          data-s={byCode.get(p.periodCode) ?? "NON_PAYE"}
          data-due={isPeriodDue(p.periodCode) ? "1" : "0"}
        />
      ))}
    </div>
  );
}
