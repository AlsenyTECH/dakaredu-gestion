"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Printer, FileDown } from "lucide-react";
import { PAYMENT_METHOD_LABELS } from "@/lib/domain/constants";
import { formatCFA, formatDateFR } from "@/lib/domain/formatters";

interface ReceiptItem {
  id: string;
  receiptNumber: string;
  receiptType: "SCOLARITE" | "TRANSPORT";
  amount: number;
  issuedAt: string;
  status: "ACTIF" | "ANNULE";
  studentName: string;
  matricule: string;
  className: string;
  paymentMethod: keyof typeof PAYMENT_METHOD_LABELS;
  cashierName: string;
}

export function RecusClient({
  initialReceipts,
}: {
  initialReceipts: ReceiptItem[];
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIF");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialReceipts.filter((r) => {
      if (typeFilter && r.receiptType !== typeFilter) return false;
      if (methodFilter && r.paymentMethod !== methodFilter) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.receiptNumber} ${r.studentName} ${r.matricule} ${r.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialReceipts, search, typeFilter, methodFilter, statusFilter]);

  const totalDisplayed = useMemo(
    () =>
      filtered
        .filter((r) => r.status === "ACTIF")
        .reduce((acc, r) => acc + r.amount, 0),
    [filtered]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-[24px] font-semibold text-slate-900">
            Reçus
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {filtered.length} reçu(s) · Total actif affiché :{" "}
            <strong className="tabular-nums text-slate-900">
              {formatCFA(totalDisplayed)}
            </strong>
          </p>
        </div>

        <Link
          href="/caisse"
          className="rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678]"
        >
          Nouvel encaissement
        </Link>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="N° reçu, élève, matricule..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#134596]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">Tous services</option>
          <option value="SCOLARITE">Scolarité & Frais</option>
          <option value="TRANSPORT">Transport</option>
        </select>

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">Tous modes</option>
          {(
            Object.keys(PAYMENT_METHOD_LABELS) as Array<
              keyof typeof PAYMENT_METHOD_LABELS
            >
          ).map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHOD_LABELS[m]}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">Actifs et annulés</option>
          <option value="ACTIF">Reçus valides</option>
          <option value="ANNULE">Reçus annulés</option>
        </select>
      </div>

      {/* Tableau */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">N° Reçu</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Élève</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Caissier</th>
                <th className="px-4 py-3 text-right">Montant</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Aucun reçu trouvé.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    className={
                      r.status === "ANNULE" ? "bg-rose-50/40 text-slate-400" : "hover:bg-slate-50/60"
                    }
                  >
                    <td className="tabular-nums px-4 py-3 font-semibold text-slate-900">
                      {r.receiptNumber}
                      {r.status === "ANNULE" && (
                        <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                          Annulé
                        </span>
                      )}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-slate-600">
                      {formatDateFR(r.issuedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900">
                        {r.studentName}
                      </span>
                      <span className="block text-xs text-slate-400">
                        {r.className} · {r.matricule}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {r.receiptType === "TRANSPORT" ? "Transport" : "Scolarité"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {PAYMENT_METHOD_LABELS[r.paymentMethod]}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {r.cashierName}
                    </td>
                    <td className="tabular-nums px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCFA(r.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-3 text-xs font-medium">
                        <Link
                          href={`/recus/${r.id}`}
                          className="inline-flex items-center gap-1 text-[#134596] hover:underline"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Voir</span>
                        </Link>
                        <a
                          href={`/api/receipts/${r.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-slate-600 hover:underline"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
