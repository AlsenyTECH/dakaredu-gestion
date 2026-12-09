"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Upload,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
} from "lucide-react";
import { formatCFA } from "@/lib/domain/formatters";

interface PreviewSummary {
  totalRowsRead: number;
  validStudents: Array<{
    rowIndex: number;
    orderNumber: number | null;
    firstName: string;
    lastName: string;
    className: string;
    computedTotal: number;
    rowWarnings: string[];
  }>;
  skippedRows: Array<{ rowIndex: number; reason: string }>;
  duplicateReceiptWarnings: Array<{ receiptNumber: string; rows: number[] }>;
  totalAmountDetected: number;
  warningsCount: number;
}

export function ImportExportClient({
  schoolYearLabel,
  isAdmin,
  canImport,
}: {
  schoolYearLabel: string;
  isAdmin: boolean;
  canImport: boolean;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [preview, setPreview] = useState<PreviewSummary | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<{
    importedCount: number;
    totalImportedPayments: number;
  } | null>(null);

  async function handleAnalyze(selectedFile: File) {
    setFile(selectedFile);
    setError(null);
    setImportSuccess(null);
    setPreview(null);
    setLoadingPreview(true);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const res = await fetch("/api/excel/preview", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur d'analyse du fichier.");
      } else {
        setPreview(data.preview);
      }
    } catch {
      setError("Erreur réseau lors de l'analyse.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommitImport() {
    if (!file) return;
    setError(null);
    setImporting(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("replaceExisting", replaceExisting ? "true" : "false");

      const res = await fetch("/api/excel/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erreur lors de l'importation.");
      } else {
        setImportSuccess({
          importedCount: data.importedCount,
          totalImportedPayments: data.totalImportedPayments,
        });
        setPreview(null);
        router.refresh();
      }
    } catch {
      setError("Erreur réseau lors de l'importation.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-[24px] font-semibold text-slate-900">
          Fichier Excel
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Téléchargez la fiche à jour au format de l&apos;école, ou importez une fiche existante.
        </p>
      </div>

      {/* Bloc Export Excel à jour */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <FileSpreadsheet className="h-5 w-5 text-[#134596]" />
              <span>Télécharger la fiche Excel à jour</span>
            </h2>
            <p className="max-w-2xl text-sm text-slate-600">
              Le premier onglet reprend exactement votre fiche « Tableau Frais d&apos;écolage » :
              mêmes 37 colonnes, même présentation, ligne FIN avec les totaux. Deux onglets
              s&apos;ajoutent : le transport et le journal des reçus. Gardez ce fichier comme
              sauvegarde : il peut être réimporté ici.
            </p>
          </div>

          <a
            href="/api/excel/export"
            className="inline-flex items-center gap-2 rounded-lg bg-[#134596] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0f3678]"
          >
            <Download className="h-4 w-4" />
            <span>Télécharger le fichier Excel (.xlsx)</span>
          </a>
        </div>
      </div>

      {/* Bloc Import Excel / CSV */}
      {canImport && (
        <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Upload className="h-5 w-5 text-slate-700" />
              <span>Importer votre fichier Excel ou CSV existant</span>
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              L&apos;assistant analyse d&apos;abord votre fichier sans rien modifier, détecte les doublons
              de numéros de reçu, normalise les dates, isole les <code>EXONERE</code> et corrige les totaux <code>NaN</code>.
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition hover:border-[#134596]">
            <Upload className="mb-2 h-6 w-6 text-slate-400" />
            <span className="text-sm font-medium text-slate-800">
              {file ? file.name : "Choisir un fichier .xlsx ou .csv"}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Format accepté : Excel (.xlsx) ou CSV exporté depuis votre tableau actuel
            </span>
            <input
              type="file"
              accept=".xlsx,.csv,.txt"
              className="hidden"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) handleAnalyze(selected);
              }}
            />
          </label>

          {loadingPreview && (
            <p className="text-sm text-slate-600">Analyse du fichier en cours...</p>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {importSuccess && (
            <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">
                  Importation terminée : {importSuccess.importedCount} élève(s) importé(s)
                </p>
                <p className="mt-0.5 text-xs">
                  Montant total des paiements historiques repris :{" "}
                  <strong className="tabular-nums">
                    {formatCFA(importSuccess.totalImportedPayments)}
                  </strong>
                  .
                </p>
              </div>
            </div>
          )}

          {preview && (
            <div className="space-y-4 border-t border-slate-200 pt-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Élèves détectés</p>
                  <p className="tabular-nums text-lg font-semibold text-slate-900">
                    {preview.validStudents.length}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Montant réel recalculé</p>
                  <p className="tabular-nums text-lg font-semibold text-[#134596]">
                    {formatCFA(preview.totalAmountDetected)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Doublons N° Reçu</p>
                  <p className="tabular-nums text-lg font-semibold text-amber-700">
                    {preview.duplicateReceiptWarnings.length}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Anomalies corrigées</p>
                  <p className="tabular-nums text-lg font-semibold text-slate-900">
                    {preview.warningsCount}
                  </p>
                </div>
              </div>

              {preview.duplicateReceiptWarnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <p className="mb-1 flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span>Numéros de reçus utilisés sur plusieurs lignes Excel :</span>
                  </p>
                  <p className="leading-relaxed">
                    {preview.duplicateReceiptWarnings
                      .slice(0, 12)
                      .map((d) => `${d.receiptNumber} (lignes ${d.rows.join(", ")})`)
                      .join(" · ")}
                    {preview.duplicateReceiptWarnings.length > 12
                      ? ` ... et ${preview.duplicateReceiptWarnings.length - 12} autre(s).`
                      : ""}
                  </p>
                </div>
              )}

              <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                      <th className="px-3 py-2">Ligne</th>
                      <th className="px-3 py-2">Élève</th>
                      <th className="px-3 py-2">Classe</th>
                      <th className="px-3 py-2 text-right">Somme calculée</th>
                      <th className="px-3 py-2">Remarques / Corrections</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.validStudents.slice(0, 50).map((s) => (
                      <tr key={s.rowIndex}>
                        <td className="tabular-nums px-3 py-2 text-slate-400">
                          {s.rowIndex}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {s.firstName} {s.lastName}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{s.className}</td>
                        <td className="tabular-nums px-3 py-2 text-right font-medium text-slate-900">
                          {formatCFA(s.computedTotal)}
                        </td>
                        <td className="px-3 py-2 text-slate-500">
                          {s.rowWarnings.length > 0 ? s.rowWarnings.join(" ; ") : "OK"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isAdmin && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#134596]"
                  />
                  <span>
                    Remplacer les inscriptions actuelles de {schoolYearLabel} (recommandé lors de la reprise initiale pour supprimer les données de démonstration)
                  </span>
                </label>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleCommitImport}
                  className="rounded-lg bg-[#134596] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0f3678] disabled:opacity-60"
                >
                  {importing
                    ? "Importation en base..."
                    : `Confirmer l'importation (${preview.validStudents.length} élèves)`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
