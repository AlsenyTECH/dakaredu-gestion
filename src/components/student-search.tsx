"use client";

import { useId, useMemo, useState } from "react";

export interface SearchableStudent {
  id: string;
  firstName: string;
  lastName: string;
  className: string;
  orderNumber: number | null;
}

export function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchStudents<T extends SearchableStudent>(students: T[], query: string, limit = 12): T[] {
  const tokens = normalize(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return [];
  const out: T[] = [];
  for (const s of students) {
    const hay = normalize(`${s.firstName} ${s.lastName} ${s.className} ${s.orderNumber ?? ""}`);
    if (tokens.every((t) => hay.includes(t))) {
      out.push(s);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function StudentSearch<T extends SearchableStudent>({
  students,
  selectedId,
  onSelect,
  autoFocus,
  label = "Élève",
  renderExtra,
}: {
  students: T[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  autoFocus?: boolean;
  label?: string;
  renderExtra?: (s: T) => React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => matchStudents(students, query), [students, query]);
  const selected = students.find((s) => s.id === selectedId) ?? null;

  function choose(s: T) {
    onSelect(s.id);
    setQuery("");
    setActive(0);
  }

  return (
    <div>
      <label className="field">
        <span>{label}</span>
        <input
          className="input input-lg"
          type="search"
          placeholder={selected ? "Chercher un autre élève" : "Nom, prénom ou classe"}
          autoFocus={autoFocus}
          autoComplete="off"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) {
              e.preventDefault();
              choose(results[active]);
            } else if (e.key === "Escape") {
              setQuery("");
            }
          }}
        />
      </label>
      {query.trim() !== "" && (
        <div className="results" id={listId} role="listbox">
          {results.length === 0 ? (
            <p className="empty" style={{ padding: "1rem" }}>
              Aucun élève ne correspond à « {query} ».
            </p>
          ) : (
            results.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="option"
                aria-selected={i === active}
                className="result"
                style={i === active ? { background: "var(--accent-soft)" } : undefined}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(s)}
              >
                <span>
                  <span className="strong">
                    {s.firstName} {s.lastName}
                  </span>
                  {renderExtra && <span className="small muted"> {renderExtra(s)}</span>}
                </span>
                <span className="muted">{s.className}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
