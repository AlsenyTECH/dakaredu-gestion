"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "E-mail ou mot de passe incorrect.");
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Le serveur ne répond pas. Vérifiez la connexion internet puis réessayez.");
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-brand focus:ring-2 focus:ring-brand/15";

  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-[1fr_minmax(420px,520px)]">
      <div className="hidden flex-col justify-between border-r border-slate-200 bg-white px-14 py-12 lg:flex">
        <img
          src="/logo-dakaredu.jpg"
          alt="Complexe académique DakarEDU"
          className="h-28 w-auto self-start object-contain"
        />
        <div className="max-w-md">
          <p className="text-[28px] font-semibold leading-tight text-slate-900">
            Économat du Complexe académique DakarEDU
          </p>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-600">
            Encaissements de scolarité et de transport, reçus officiels et
            fiche Excel de suivi pour l&apos;année en cours.
          </p>
        </div>
        <p className="text-[13px] leading-relaxed text-slate-500">
          Point E, rue de Ziguinchor, Dakar
          <br />
          Autorisation 016953/MEN/DEP/MS/ndsd
        </p>
      </div>

      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <img
            src="/logo-dakaredu.jpg"
            alt="Complexe académique DakarEDU"
            className="mb-8 h-16 w-auto object-contain lg:hidden"
          />
          <h1 className="text-[22px] font-semibold text-slate-900">Connexion</h1>
          <p className="mt-1 text-[14px] text-slate-500">
            Réservé au personnel de l&apos;économat et de la direction.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[14px] text-slate-700">
                Adresse e-mail
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-[14px] text-slate-700">
                Mot de passe
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            {error && (
              <p role="alert" className="border-l-2 border-rose-600 pl-3 text-[14px] text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-brand px-4 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-brand-dark disabled:opacity-60"
            >
              {loading ? "Connexion en cours…" : "Se connecter"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
