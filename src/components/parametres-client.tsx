"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, UserPlus, CheckCircle2 } from "lucide-react";
import { ROLE_LABELS } from "@/lib/domain/constants";

interface TierRow {
  id: string;
  code: string;
  label: string;
  registrationFee: number;
  monthlyTuition: number;
  vacationCourseFee: number;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: keyof typeof ROLE_LABELS;
  isActive: boolean;
}

export function ParametresClient({
  schoolYear,
  feeTiers,
  users,
  currentUserId,
}: {
  schoolYear: { id: string; label: string; julyColumnLabel: string };
  feeTiers: TierRow[];
  users: UserRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [julyLabel, setJulyLabel] = useState(schoolYear.julyColumnLabel);
  const [tiers, setTiers] = useState(feeTiers);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<keyof typeof ROLE_LABELS>("COMPTABLE");
  const [newPassword, setNewPassword] = useState("");

  async function saveSchoolYear() {
    setStatusMsg(null);
    setErrorMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_SCHOOL_YEAR",
        julyColumnLabel: julyLabel,
      }),
    });
    if (res.ok) {
      setStatusMsg("Libellé du 10e mois mis à jour.");
      router.refresh();
    } else {
      const d = await res.json();
      setErrorMsg(d.error || "Erreur.");
    }
  }

  async function saveTier(tier: TierRow) {
    setStatusMsg(null);
    setErrorMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_TIER",
        tierId: tier.id,
        registrationFee: Number(tier.registrationFee),
        monthlyTuition: Number(tier.monthlyTuition),
        vacationCourseFee: Number(tier.vacationCourseFee),
      }),
    });
    if (res.ok) {
      setStatusMsg(`Grille "${tier.label}" enregistrée.`);
      router.refresh();
    } else {
      const d = await res.json();
      setErrorMsg(d.error || "Erreur.");
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_USER",
        name: newName,
        email: newEmail,
        role: newRole,
        password: newPassword,
      }),
    });
    if (res.ok) {
      setStatusMsg(`Compte créé pour ${newEmail}.`);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      router.refresh();
    } else {
      const d = await res.json();
      setErrorMsg(d.error || "Erreur.");
    }
  }

  async function toggleUser(u: UserRow) {
    setStatusMsg(null);
    setErrorMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TOGGLE_USER",
        userId: u.id,
        isActive: !u.isActive,
      }),
    });
    if (res.ok) {
      router.refresh();
    } else {
      const d = await res.json();
      setErrorMsg(d.error || "Erreur.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-[24px] font-semibold text-slate-900">
          Paramètres et tarifs
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Configuration réservée à la Direction.
        </p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Paramètre libellé du 1er mois */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          Calendrier de 10 mois — Libellé du mois d&apos;avance
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Affiché dans les reçus Scolarité et en colonne Excel (ex : « Juillet 2027 » ou « Juillet 2026 »).
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            value={julyLabel}
            onChange={(e) => setJulyLabel(e.target.value)}
            className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
          />
          <button
            type="button"
            onClick={saveSchoolYear}
            className="inline-flex items-center gap-2 rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678]"
          >
            <Save className="h-4 w-4" />
            <span>Enregistrer</span>
          </button>
        </div>
      </div>

      {/* Grille tarifaire */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Tarifs officiels par niveau (F CFA)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-3">Niveau</th>
                <th className="px-4 py-3 text-right">Frais généraux</th>
                <th className="px-4 py-3 text-right">Mensualité</th>
                <th className="px-4 py-3 text-right">Cours vacances</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tiers.map((t, idx) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {t.label}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      value={t.registrationFee}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, registrationFee: val } : row
                          )
                        );
                      }}
                      className="tabular-nums w-28 rounded border border-slate-300 px-2.5 py-1 text-right text-sm"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      value={t.monthlyTuition}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, monthlyTuition: val } : row
                          )
                        );
                      }}
                      className="tabular-nums w-28 rounded border border-slate-300 px-2.5 py-1 text-right text-sm"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      value={t.vacationCourseFee}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setTiers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, vacationCourseFee: val } : row
                          )
                        );
                      }}
                      className="tabular-nums w-28 rounded border border-slate-300 px-2.5 py-1 text-right text-sm"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => saveTier(t)}
                      className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Enregistrer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Comptes utilisateurs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">
            Utilisateurs autorisés
          </h2>
          <div className="divide-y divide-slate-100 text-sm">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-slate-900">{u.name}</p>
                  <p className="text-xs text-slate-500">
                    {u.email} · {ROLE_LABELS[u.role]}
                  </p>
                </div>
                {u.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => toggleUser(u)}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      u.isActive
                        ? "border border-slate-200 text-slate-700 hover:bg-slate-50"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {u.isActive ? "Désactiver" : "Réactiver"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={createUser}
          className="space-y-3 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <UserPlus className="h-4 w-4 text-[#134596]" />
            <span>Ajouter un membre</span>
          </h2>
          <input
            required
            placeholder="Nom complet"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
          />
          <input
            required
            type="email"
            placeholder="Email professionnel"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
          />
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as keyof typeof ROLE_LABELS)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#134596]"
          >
            <option value="COMPTABLE">Comptabilité</option>
            <option value="SECRETARIAT">Secrétariat</option>
            <option value="ADMIN">Direction / Admin</option>
          </select>
          <input
            required
            type="password"
            minLength={8}
            placeholder="Mot de passe (min. 8 car.)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#134596]"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#134596] px-4 py-2 text-sm font-medium text-white hover:bg-[#0f3678]"
          >
            Créer le compte
          </button>
        </form>
      </div>
    </div>
  );
}
