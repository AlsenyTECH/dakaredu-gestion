"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";

interface Values {
  firstName: string;
  lastName: string;
  birthDate: string;
  birthPlace: string;
  classRoomId: string;
}

export function StudentEditForm({
  id,
  classes,
  initial,
}: {
  id: string;
  classes: { id: string; name: string }[];
  initial: Values;
}) {
  const router = useRouter();
  const [v, setV] = useState<Values>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const body: Record<string, unknown> = {
        firstName: v.firstName,
        lastName: v.lastName,
        birthDate: v.birthDate || null,
        birthPlace: v.birthPlace || null,
      };
      if (v.classRoomId !== initial.classRoomId) body.classRoomId = v.classRoomId;
      await api(`/api/students/${id}`, { method: "PATCH", body });
      setMsg({ ok: true, text: "Modifications enregistrées." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="stack" style={{ marginTop: "1rem" }}>
      <label className="field">
        <span>Prénom</span>
        <input className="input" value={v.firstName} onChange={set("firstName")} required />
      </label>
      <label className="field">
        <span>Nom</span>
        <input className="input" value={v.lastName} onChange={set("lastName")} required />
      </label>
      <label className="field">
        <span>Date de naissance</span>
        <input className="input" type="date" value={v.birthDate} onChange={set("birthDate")} />
      </label>
      <label className="field">
        <span>Lieu de naissance</span>
        <input className="input" value={v.birthPlace} onChange={set("birthPlace")} />
      </label>
      <label className="field">
        <span>Classe</span>
        <select className="select" value={v.classRoomId} onChange={set("classRoomId")}>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {v.classRoomId !== initial.classRoomId && (
          <span className="hint">Changer de classe applique le tarif de la nouvelle classe aux mois non payés.</span>
        )}
      </label>
      {msg && (
        <p className={msg.ok ? "notice notice-ok" : "error-text"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </p>
      )}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Enregistrement…" : "Enregistrer"}
      </button>
    </form>
  );
}
