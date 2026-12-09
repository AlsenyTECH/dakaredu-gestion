import type { Metadata } from "next";
import { requireSessionUser } from "@/lib/auth/session";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import { PasswordForm } from "@/components/password-form";

export const metadata: Metadata = { title: "Mon profil" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireSessionUser();
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="h1">Mon profil</h1>
          <p className="lead">
            {user.name} · identifiant <span className="strong">{user.username}</span>
          </p>
        </div>
      </header>
      <h2 className="h2" style={{ marginBottom: "1rem" }}>
        Changer mon mot de passe
      </h2>
      <PasswordForm minLength={PASSWORD_MIN_LENGTH} />
    </div>
  );
}
