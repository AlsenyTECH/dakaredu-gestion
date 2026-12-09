import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { requireSessionUser } from "@/lib/auth/session";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-policy";
import { AccountsClient } from "@/components/accounts/accounts-client";

export const metadata: Metadata = { title: "Comptes" };
export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const me = await requireSessionUser();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, username: true, name: true, isActive: true, mustChangePassword: true, lastLoginAt: true },
  });
  return (
    <AccountsClient
      meId={me.id}
      minLength={PASSWORD_MIN_LENGTH}
      users={users.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null }))}
    />
  );
}
