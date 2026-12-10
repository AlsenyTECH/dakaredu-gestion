"use client";

import { useRouter } from "next/navigation";
import { StudentSearch, type SearchableStudent } from "@/components/student-search";
import { invoiceHref, type InvoiceQuery as Query } from "./invoice-href";

/** Choix de la classe ou de l'élève, de la date de la facture et des élèves à inclure. */
export function InvoiceControls({
  query,
  classes,
  students,
}: {
  query: Query;
  classes: { id: string; name: string }[];
  students: SearchableStudent[];
}) {
  const router = useRouter();
  const go = (patch: Partial<Query>) => router.push(invoiceHref({ ...query, ...patch }));

  return (
    <>
      {query.portee === "classe" ? (
        <label className="field">
          <span>Classe</span>
          <select className="select" value={query.classe ?? ""} onChange={(e) => go({ classe: e.target.value || undefined })}>
            <option value="">Choisir une classe…</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div style={{ width: "min(30rem, 100%)" }}>
          <StudentSearch
            students={students}
            selectedId={query.eleve ?? null}
            label="Élève"
            onSelect={(id) => go({ eleve: id ?? undefined })}
          />
        </div>
      )}
      <label className="field">
        <span>Date de la facture</span>
        <input
          className="input"
          type="date"
          value={query.date}
          onChange={(e) => e.target.value && go({ date: e.target.value })}
        />
      </label>
      {query.portee === "classe" && (
        <label className="check" style={{ alignSelf: "end", paddingBottom: "0.6rem" }}>
          <input
            type="checkbox"
            checked={query.tous !== "1"}
            onChange={(e) => go({ tous: e.target.checked ? undefined : "1" })}
          />
          <span>Seulement les élèves qui doivent à cette date</span>
        </label>
      )}
    </>
  );
}
