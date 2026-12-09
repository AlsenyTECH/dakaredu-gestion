import { prisma } from "../prisma";
import { AccountingError } from "./accounting";

export async function getActiveSchoolYear() {
  const active = await prisma.schoolYear.findFirst({
    where: { isActive: true },
    orderBy: { startYear: "desc" },
  });
  if (active) return active;

  const fallback = await prisma.schoolYear.findFirst({
    orderBy: { startYear: "desc" },
  });
  if (!fallback) {
    throw new AccountingError(
      "Aucune année scolaire configurée. Exécutez l'initialisation de la base.",
      500
    );
  }
  return fallback;
}

export function handleApiError(err: unknown) {
  if (err && typeof err === "object" && "status" in err && "message" in err) {
    const e = err as { status: number; message: string };
    return Response.json({ error: e.message }, { status: e.status });
  }
  console.error("[DakarEDU API Error]", err);
  return Response.json(
    { error: "Une erreur interne est survenue. Veuillez réessayer." },
    { status: 500 }
  );
}
