"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { formatAmountPlain } from "@/lib/domain/formatters";
import { matchStudents, type SearchableStudent } from "../student-search";

export interface TransportStudent extends SearchableStudent {
  subscribed: boolean;
  monthlyFee: number;
  activeMonths: string[];
  paidMonths: string[];
}

const DEFAULT_MONTHS_EXCLUDED = new Set(["2026-07"]);

export function TransportClient({
  students,
  months,
}: {
  students: TransportStudent[];
  months: { code: string; label: string }[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [fee, setFee] = useState("30000");
  const [selectedMonths, setSelectedMonths] = useState<string[]>(
    months.filter((m) => !DEFAULT_MONTHS_EXCLUDED.has(m.code)).map((m) => m.code)
  );
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const results = useMemo(() => matchStudents(students, query, 15), [students, query]);
  const allSubscribers = useMemo(() => students.filter((s) => s.subscribed), [students]);
  const subscribers = useMemo(
    () => (filter.trim() ? matchStudents(allSubscribers, filter, 1000) : allSubscribers),
    [allSubscribers, filter]
  );
  const monthLabel = (code: string) => months.find((m) => m.code === code)?.label ?? code;

  async function subscribe(s: TransportStudent) {
    const n = Number(fee.replace(/\s/g, ""));
    if (!Number.isInteger(n) || n <= 0) {
      setError("Indiquez un tarif mensuel valide.");
      return;
    }
    if (selectedMonths.length === 0) {
      setError("Cochez au moins un mois de transport.");
      return;
    }
    await run(s.id, {
      transportZone: "PERSONNALISE",
      transportMonthlyFee: n,
      activeTransportPeriodCodes: selectedMonths,
    });
  }

  async function unsubscribe(s: TransportStudent) {
    await run(s.id, { transportZone: "AUCUN" });
  }

  async function run(id: string, body: unknown) {
    setError(null);
    setPending(id);
    try {
      await api(`/api/students/${id}`, { method: "PATCH", body });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Transport</h1>
          <p className="lead">
            {allSubscribers.length} élève{allSubscribers.length > 1 ? "s" : ""} abonné{allSubscribers.length > 1 ? "s" : ""}.
            Cherchez un élève et cochez-le pour l&apos;inscrire.
          </p>
        </div>
        <div className="actions">
          <a className="btn" href="/api/excel/export?kind=transport">
            Télécharger la fiche transport
          </a>
        </div>
      </header>

      <div className="cols-side">
        <section>
          <label className="field">
            <span>Inscrire un élève</span>
            <input
              className="input input-lg"
              type="search"
              placeholder="Nom, prénom ou classe"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </label>
          {query.trim() !== "" && (
            <div className="results">
              {results.length === 0 ? (
                <p className="empty" style={{ padding: "1rem" }}>
                  Aucun élève ne correspond.{" "}
                  <Link className="link" href="/eleves/nouveau">
                    Ajouter un élève
                  </Link>
                </p>
              ) : (
                results.map((s) => (
                  <label key={s.id} className="result" style={{ cursor: pending ? "wait" : "pointer" }}>
                    <span className="check">
                      <input
                        type="checkbox"
                        checked={s.subscribed}
                        disabled={pending !== null}
                        onChange={() => (s.subscribed ? unsubscribe(s) : subscribe(s))}
                      />
                      <span>
                        <span className="strong">
                          {s.firstName} {s.lastName}
                        </span>{" "}
                        <span className="muted">{s.className}</span>
                      </span>
                    </span>
                    <span className="small muted">
                      {pending === s.id ? "Enregistrement…" : s.subscribed ? "Abonné" : "Non abonné"}
                    </span>
                  </label>
                ))
              )}
            </div>
          )}
          {error && (
            <p className="error-text" role="alert" style={{ marginTop: "0.75rem" }}>
              {error}
            </p>
          )}

          <div className="section-head" style={{ marginTop: "2rem" }}>
            <h2 className="h2">Abonnés</h2>
            {allSubscribers.length > 8 && (
              <input
                className="input"
                style={{ maxWidth: "16rem", minHeight: "2.3rem" }}
                type="search"
                placeholder="Filtrer"
                aria-label="Filtrer les abonnés"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
          </div>
          {allSubscribers.length === 0 ? (
            <div className="panel empty">Aucun élève abonné pour l&apos;instant.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Élève</th>
                    <th>Classe</th>
                    <th className="r">Tarif</th>
                    <th>Mois</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {subscribers.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link className="row-link" href={`/eleves/${s.id}`}>
                          {s.firstName} {s.lastName}
                        </Link>
                      </td>
                      <td>{s.className}</td>
                      <td className="r num">{formatAmountPlain(s.monthlyFee)}</td>
                      <td className="small muted">
                        {s.activeMonths.length === months.length - 1 && !s.activeMonths.includes("2026-07")
                          ? "Octobre à juin"
                          : s.activeMonths.map(monthLabel).join(", ")}
                        {s.paidMonths.length > 0 && ` · ${s.paidMonths.length} payé${s.paidMonths.length > 1 ? "s" : ""}`}
                      </td>
                      <td className="r">
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          disabled={pending !== null}
                          onClick={() => unsubscribe(s)}
                        >
                          Retirer
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="panel panel-pad">
          <h2 className="h2">Pour les nouvelles inscriptions</h2>
          <div className="stack" style={{ marginTop: "1rem" }}>
            <label className="field">
              <span>Tarif mensuel (F CFA)</span>
              <input className="input num" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} />
            </label>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ marginBottom: "0.4rem" }}>
                Mois de transport
              </legend>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.35rem 1rem" }}>
                {months.map((m) => (
                  <label key={m.code} className="check">
                    <input
                      type="checkbox"
                      checked={selectedMonths.includes(m.code)}
                      onChange={(e) =>
                        setSelectedMonths((all) =>
                          e.target.checked ? [...all, m.code] : all.filter((x) => x !== m.code)
                        )
                      }
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="small faint" style={{ margin: 0 }}>
              Retirer un élève garde les mois déjà payés ; seuls les mois non payés sont supprimés.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
