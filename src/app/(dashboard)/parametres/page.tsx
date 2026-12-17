import type { Metadata } from "next";
import { getNextReceiptSequence, getRubricLists, getSettings } from "@/lib/domain/settings";
import { SettingsForm } from "@/components/accounts/settings-form";
import { getUniformPrices } from "@/lib/domain/uniform";

export const metadata: Metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const now = new Date();
  const [settings, next, uniformPrices, rubricLists] = await Promise.all([
    getSettings(),
    getNextReceiptSequence(now),
    getUniformPrices(),
    getRubricLists(),
  ]);
  const prefix = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Paramètres</h1>
          <p className="lead">Noms imprimés sur les bilans, numérotation des reçus, rubriques et tarif de l&apos;uniforme.</p>
        </div>
      </header>
      <SettingsForm
        settings={settings}
        nextSequence={next}
        prefix={prefix}
        uniformPrices={uniformPrices}
        rubricLists={rubricLists}
      />
    </div>
  );
}
