"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatAmountPlain } from "@/lib/domain/formatters";

interface Preview {
  totalRowsRead: number;
  validStudents: { rowIndex: number; firstName: string; lastName: string; className: string; computedTotal: number }[];
  skippedRows: { rowIndex: number; reason: string }[];
  totalAmountDetected: number;
  warningsCount: number;
}

async function send(url: string, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", body: fd });
  } catch {
    throw new Error("Le serveur ne répond pas. Vérifiez la connexion internet puis réessayez.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}.`);
  return data;
}

export function FicheImport() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<{ importedCount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function analyse(f: File) {
    setFile(f);
    setPreview(null);
    setResult(null);
    setError(null);
    setBusy(true);
    try {
      const data = await send("/api/excel/preview", f);
      setPreview((data.preview ?? data) as Preview);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const data = await send("/api/excel/import", file);
      setResult({ importedCount: data.importedCount ?? 0 });
      setPreview(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel panel-pad stack">
      <label className="field">
        <span>Fichier Excel (.xlsx)</span>
        <input
          className="input"
          type="file"
          accept=".xlsx,.csv"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) analyse(f);
          }}
        />
      </label>
      {busy && !preview && <p className="muted">Lecture du fichier…</p>}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {result && (
        <p className="notice notice-ok" role="status">
          {result.importedCount} élève{result.importedCount > 1 ? "s" : ""} ajouté{result.importedCount > 1 ? "s" : ""}.
        </p>
      )}
      {preview && (
        <div className="stack">
          <p style={{ margin: 0 }}>
            <span className="strong">{preview.validStudents.length} élèves</span> lus, pour{" "}
            <span className="strong num">{formatAmountPlain(preview.totalAmountDetected)} F</span> déjà encaissés.
            {preview.skippedRows.length > 0 && ` ${preview.skippedRows.length} lignes ignorées (vides ou totaux).`}
          </p>
          <div className="table-wrap" style={{ maxHeight: "20rem", overflowY: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th className="r">Ligne</th>
                  <th>Élève</th>
                  <th>Classe</th>
                  <th className="r">Déjà payé</th>
                </tr>
              </thead>
              <tbody>
                {preview.validStudents.map((s) => (
                  <tr key={s.rowIndex}>
                    <td className="r num muted">{s.rowIndex}</td>
                    <td>
                      {s.firstName} {s.lastName}
                    </td>
                    <td>{s.className}</td>
                    <td className="r num">{formatAmountPlain(s.computedTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <button type="button" className="btn btn-primary" onClick={commit} disabled={busy}>
              {busy ? "Import en cours…" : "Importer ces élèves"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
