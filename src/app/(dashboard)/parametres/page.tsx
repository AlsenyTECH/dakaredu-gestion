import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { getActiveSchoolYear } from "@/lib/domain/queries";
import { ParametresClient } from "@/components/parametres-client";

export const dynamic = "force-dynamic";

export default async function ParametresPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/");

  const schoolYear = await getActiveSchoolYear();

  const [feeTiers, users] = await Promise.all([
    prisma.feeTier.findMany({
      where: { schoolYearId: schoolYear.id },
      orderBy: { registrationFee: "asc" },
    }),
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return (
    <ParametresClient
      schoolYear={{
        id: schoolYear.id,
        label: schoolYear.label,
        julyColumnLabel: schoolYear.julyColumnLabel,
      }}
      feeTiers={feeTiers}
      users={users}
      currentUserId={user.id}
    />
  );
}
