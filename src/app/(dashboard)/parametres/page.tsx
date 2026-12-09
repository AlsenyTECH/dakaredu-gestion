import type { Metadata } from "next";
import { getNextReceiptSequence, getSettings } from "@/lib/domain/settings";
import { SettingsForm } from "@/components/accounts/settings-form";

export const metadata: Metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const now = new Date();
  const [settings, next] = await Promise.all([getSettings(), getNextReceiptSequence(now)]);
  const prefix = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Paramètres</h1>
          <p className="lead">Noms imprimés sur les bilans et numérotation des reçus.</p>
        </div>
      </header>
      <SettingsForm settings={settings} nextSequence={next} prefix={prefix} />
    </div>
  );
}
