import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { ImportExportClient } from "@/components/import-export-client";

export const dynamic = "force-dynamic";

export default async function ImportExportPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const schoolYear = await getActiveSchoolYear();

  return (
    <ImportExportClient
      schoolYearLabel={schoolYear.label}
      isAdmin={user.role === "ADMIN"}
      canImport={user.role === "ADMIN" || user.role === "COMPTABLE"}
    />
  );
}
