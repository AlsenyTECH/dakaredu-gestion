import type { Metadata } from "next";
import { computeDailyBilan } from "@/lib/domain/bilan";
import { parseDayParam, todayISO } from "@/lib/domain/dates";
import { getSettings } from "@/lib/domain/settings";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { formatAmountPlain } from "@/lib/domain/formatters";
import { BilanSheet } from "@/components/print/bilan-sheet";
import { PrintButton } from "@/components/ui/print-button";
import { DayPicker } from "@/components/ui/day-picker";

export const metadata: Metadata = { title: "Bilan du jour" };
export const dynamic = "force-dynamic";

export default async function BilanPage({ searchParams }: { searchParams: Promise<{ jour?: string }> }) {
  const { jour } = await searchParams;
  const day = parseDayParam(jour);
  const [bilan, settings, schoolYear] = await Promise.all([
    computeDailyBilan(day),
    getSettings(),
    getActiveSchoolYear(),
  ]);
  const label = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" })
    .format(new Date(`${day}T12:00:00Z`))
    .replace(/^./, (c) => c.toUpperCase());

  return (
    <div className="page" style={{ maxWidth: "none" }}>
      <header className="page-head no-print">
        <div>
          <h1 className="h1">Bilan du jour</h1>
          <p className="lead">
            {label} · {bilan.paymentCount} encaissement{bilan.paymentCount > 1 ? "s" : ""} · espèces :{" "}
            <span className="strong num">{formatAmountPlain(bilan.especes)} F</span>
          </p>
        </div>
        <div className="actions" style={{ alignItems: "flex-end" }}>
          <DayPicker day={day} max={todayISO()} />
          <PrintButton label="Imprimer le bilan" />
          <a className="btn btn-lg" href={`/api/bilan/excel?date=${day}`}>
            Télécharger le bilan Excel
          </a>
        </div>
      </header>
      <div className="a4-stage print-root">
        <BilanSheet
          bilan={bilan}
          schoolYearLabel={schoolYear.label.replace("-", "/")}
          responsable={settings.bilanResponsableWord}
          caissiere={settings.bilanCaissiereWord}
        />
      </div>
    </div>
  );
}
