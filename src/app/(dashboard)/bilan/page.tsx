import type { Metadata } from "next";
import { computeDailyBilan } from "@/lib/domain/bilan";
import { parseDayParam, todayISO } from "@/lib/domain/dates";
import { getSettings } from "@/lib/domain/settings";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { formatAmountPlain } from "@/lib/domain/formatters";
import { bilanFileName, buildBilanWorkbook } from "@/lib/excel/export-bilan";
import { workbookToPreview } from "@/lib/excel/sheet-preview";
import { BilanSheet } from "@/components/print/bilan-sheet";
import { SheetPreview } from "@/components/print/sheet-preview";
import { PrintButton } from "@/components/ui/print-button";
import { DayPicker } from "@/components/ui/day-picker";
import { ViewSwitch } from "@/components/ui/view-switch";

export const metadata: Metadata = { title: "Bilan du jour" };
export const dynamic = "force-dynamic";

export default async function BilanPage({
  searchParams,
}: {
  searchParams: Promise<{ jour?: string; vue?: string }>;
}) {
  const { jour, vue } = await searchParams;
  const day = parseDayParam(jour);
  const view = vue === "excel" ? "excel" : "document";
  const [bilan, settings, schoolYear] = await Promise.all([
    computeDailyBilan(day),
    getSettings(),
    getActiveSchoolYear(),
  ]);
  const label = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" })
    .format(new Date(`${day}T12:00:00Z`))
    .replace(/^./, (c) => c.toUpperCase());

  const dayParam = jour ? `jour=${day}` : "";
  const hrefFor = (v: "document" | "excel") => {
    const q = [dayParam, v === "excel" ? "vue=excel" : ""].filter(Boolean).join("&");
    return q ? `/bilan?${q}` : "/bilan";
  };

  // L'aperçu Excel est construit avec le classeur même qui sera téléchargé.
  const sheets =
    view === "excel"
      ? workbookToPreview(
          await buildBilanWorkbook(bilan, {
            responsable: settings.bilanResponsableExcel,
            caissier: settings.bilanCaissierExcel,
          })
        )
      : null;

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
        </div>
      </header>

      <div className="preview-bar no-print">
        <ViewSwitch
          label="Aperçu du bilan"
          items={[
            { href: hrefFor("document"), label: "Aperçu à imprimer", active: view === "document" },
            { href: hrefFor("excel"), label: "Aperçu du fichier Excel", active: view === "excel" },
          ]}
        />
        <div className="actions">
          {view === "document" ? (
            <PrintButton label="Imprimer le bilan" />
          ) : (
            <a className="btn btn-primary btn-lg" href={`/api/bilan/excel?date=${day}`}>
              Télécharger le bilan Excel
            </a>
          )}
        </div>
      </div>

      {sheets ? (
        <SheetPreview sheets={sheets} fileName={bilanFileName(day)} />
      ) : (
        <div className="a4-stage print-root">
          <BilanSheet
            bilan={bilan}
            schoolYearLabel={schoolYear.label.replace("-", "/")}
            responsable={settings.bilanResponsableWord}
            caissiere={settings.bilanCaissiereWord}
          />
        </div>
      )}
    </div>
  );
}
