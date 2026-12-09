import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const schoolYear = await getActiveSchoolYear();

  return (
    <AppShell user={user} schoolYearLabel={schoolYear.label}>
      {children}
    </AppShell>
  );
}
