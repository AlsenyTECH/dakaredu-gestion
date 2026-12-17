import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { AccountingError } from "./accounting";
import { DEFAULT_OTHER_INCOME_RUBRICS, normalizeRubricList, parseRubricList } from "./rubric-lists";

/** Noms imprimés sur les bilans, tels qu'ils figurent dans les modèles de l'école. */
export const DEFAULT_SETTINGS = {
  bilanResponsableWord: "M. ABDOU DIAKHATE",
  bilanCaissiereWord: "MME DIALLO",
  bilanResponsableExcel: "MR. DIAKHATE",
  bilanCaissierExcel: "Mr.LOM",
  /** « oui » : la rubrique Situation apparaît dans la barre latérale. Masquée par défaut. */
  sidebarShowSituation: "non",
};

export type AppSettings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof AppSettings;

export async function getSettings(): Promise<AppSettings> {
  const rows = await prisma.appSetting.findMany();
  const settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in settings) settings[r.key as SettingKey] = r.value;
  }
  return settings;
}

export async function updateSettings(patch: Partial<AppSettings>) {
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS) || typeof value !== "string") continue;
    await prisma.appSetting.upsert({
      where: { key },
      update: { value: value.trim() },
      create: { key, value: value.trim() },
    });
  }
}

function periodKeyOf(date: Date) {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Prochain numéro (partie NNNN) qui sera attribué dans le mois de `date`. */
export async function getNextReceiptSequence(date: Date): Promise<number> {
  const row = await prisma.receiptSequence.findUnique({ where: { periodKey: periodKeyOf(date) } });
  return (row?.lastNumber ?? 0) + 1;
}

/**
 * Fixe le prochain numéro de reçu du mois (pour continuer la numérotation des reçus Word).
 * Interdit de revenir en arrière : un numéro déjà attribué ne doit jamais resservir.
 */
export async function setNextReceiptSequence(
  tx: Prisma.TransactionClient,
  date: Date,
  nextSequence: number
) {
  if (!Number.isInteger(nextSequence) || nextSequence < 1 || nextSequence > 9999) {
    throw new AccountingError("Le numéro doit être compris entre 1 et 9999.");
  }
  const periodKey = periodKeyOf(date);
  const row = await tx.receiptSequence.findUnique({ where: { periodKey } });
  if (row && nextSequence <= row.lastNumber) {
    throw new AccountingError(
      `Le numéro ${periodKey}${String(nextSequence).padStart(4, "0")} a déjà été attribué. Choisissez un numéro supérieur à ${row.lastNumber}.`
    );
  }
  await tx.receiptSequence.upsert({
    where: { periodKey },
    update: { lastNumber: nextSequence - 1 },
    create: { periodKey, lastNumber: nextSequence - 1 },
  });
}

export interface RubricLists {
  /** Rubriques des recettes hors élèves (Autres recettes). */
  otherIncomeRubrics: string[];
  /** Rubriques ajoutées aux « autres paiements » des élèves, en plus des rubriques fixes du bilan. */
  customAnnexRubrics: string[];
}

const RUBRIC_LIST_DEFAULTS: RubricLists = {
  otherIncomeRubrics: DEFAULT_OTHER_INCOME_RUBRICS,
  customAnnexRubrics: [],
};

type SettingsReader = Pick<Prisma.TransactionClient, "appSetting">;

export async function getRubricLists(db: SettingsReader = prisma): Promise<RubricLists> {
  const rows = await db.appSetting.findMany({ where: { key: { in: Object.keys(RUBRIC_LIST_DEFAULTS) } } });
  const raw = (key: keyof RubricLists) => rows.find((r) => r.key === key)?.value;
  return {
    otherIncomeRubrics: parseRubricList(raw("otherIncomeRubrics"), RUBRIC_LIST_DEFAULTS.otherIncomeRubrics),
    customAnnexRubrics: parseRubricList(raw("customAnnexRubrics"), RUBRIC_LIST_DEFAULTS.customAnnexRubrics),
  };
}

export async function updateRubricLists(patch: Partial<RubricLists>) {
  // Toutes les listes sont vérifiées avant d'écrire : une liste refusée n'enregistre rien.
  const writes = (Object.keys(RUBRIC_LIST_DEFAULTS) as (keyof RubricLists)[])
    .filter((key) => patch[key] !== undefined)
    .map((key) => ({ key, value: JSON.stringify(normalizeRubricList(patch[key])) }));
  await prisma.$transaction(
    writes.map(({ key, value }) =>
      prisma.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } })
    )
  );
}
