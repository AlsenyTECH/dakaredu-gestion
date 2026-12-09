"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { formatAmountPlain } from "@/lib/domain/formatters";

interface ClassOption {
  id: string;
  name: string;
  registrationFee: number;
  monthlyTuition: number;
}

export function NewStudentForm({ classes }: { classes: ClassOption[] }) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthPlace, setBirthPlace] = useState("");
  const [classRoomId, setClassRoomId] = useState("");
  const [transport, setTransport] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cls = classes.find((c) => c.id === classRoomId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ id: string }>("/api/students", {
        body: {
          firstName,
          lastName,
          birthDate: birthDate || null,
          birthPlace: birthPlace || null,
          classRoomId,
          transportZone: transport ? "PERSONNALISE" : "AUCUN",
          transportMonthlyFee: transport ? 30000 : undefined,
        },
      });
      router.push(`/eleves/${res.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel panel-pad" style={{ maxWidth: "44rem" }}>
      <div className="form-grid">
        <label className="field">
          <span>Prénom</span>
          <input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Nom</span>
          <input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
        </label>
        <label className="field">
          <span>Date de naissance</span>
          <input className="input" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Lieu de naissance</span>
          <input className="input" value={birthPlace} onChange={(e) => setBirthPlace(e.target.value)} />
        </label>
        <label className="field full">
          <span>Classe</span>
          <select className="select" value={classRoomId} onChange={(e) => setClassRoomId(e.target.value)} required>
            <option value="" disabled>
              Choisir la classe
            </option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {cls && (
            <span className="hint">
              Frais généraux {formatAmountPlain(cls.registrationFee)} F · mensualité {formatAmountPlain(cls.monthlyTuition)} F
            </span>
          )}
        </label>
        <label className="check full">
          <input type="checkbox" checked={transport} onChange={(e) => setTransport(e.target.checked)} />
          Abonné au transport (30 000 F par mois, d&apos;octobre à juin)
        </label>
      </div>
      {error && (
        <p className="error-text" role="alert" style={{ marginTop: "1rem" }}>
          {error}
        </p>
      )}
      <div style={{ marginTop: "1.25rem" }}>
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Enregistrement…" : "Ajouter l'élève"}
        </button>
      </div>
    </form>
  );
}
