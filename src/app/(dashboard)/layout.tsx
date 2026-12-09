import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import { AppShell } from "@/components/app-shell";
import { PasswordForm } from "@/components/password-form";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const schoolYear = await getActiveSchoolYear();

  return (
    <AppShell user={user} schoolYearLabel={schoolYear.label}>
      {user.mustChangePassword ? (
        <div className="page">
          <header className="page-head">
            <div>
              <h1 className="h1">Choisissez votre mot de passe</h1>
              <p className="lead">
                Ce compte utilise encore un mot de passe provisoire. Remplacez-le avant de continuer.
              </p>
            </div>
          </header>
          <PasswordForm minLength={PASSWORD_MIN_LENGTH} forced />
        </div>
      ) : (
        children
      )}
    </AppShell>
  );
}
