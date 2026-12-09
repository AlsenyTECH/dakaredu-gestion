"use client";

import { useRouter } from "next/navigation";
import { StudentSearch, type SearchableStudent } from "@/components/student-search";

/** Choix de la classe ou de l'élève dont on veut la situation. */
export function SituationScope({
  scope,
  classes,
  classId,
  students,
  studentId,
}: {
  scope: "ecole" | "classe" | "eleve";
  classes: { id: string; name: string }[];
  classId: string | null;
  students: SearchableStudent[];
  studentId: string | null;
}) {
  const router = useRouter();

  if (scope === "classe") {
    return (
      <label className="field">
        <span>Classe</span>
        <select
          className="select"
          value={classId ?? ""}
          onChange={(e) => router.push(e.target.value ? `/situation?portee=classe&classe=${e.target.value}` : "/situation?portee=classe")}
        >
          <option value="">Choisir une classe…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (scope === "eleve") {
    return (
      <div style={{ width: "min(30rem, 100%)" }}>
        <StudentSearch
          students={students}
          selectedId={studentId}
          label="Élève"
          onSelect={(id) => router.push(id ? `/situation?portee=eleve&eleve=${id}` : "/situation?portee=eleve")}
        />
      </div>
    );
  }

  return null;
}
