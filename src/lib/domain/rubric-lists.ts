/** Listes de rubriques modifiables dans Paramètres (fonctions pures, utilisables côté client). */

export const DEFAULT_OTHER_INCOME_RUBRICS = [
  "Location des locaux",
  "Dons et subventions",
  "Ventes diverses",
  "Autres recettes",
];

export const RUBRIC_MAX_LENGTH = 60;
export const RUBRIC_MAX_COUNT = 30;

export class RubricListError extends Error {
  status = 400;
}

/** Retire les espaces en trop, les vides et les doublons (sans tenir compte de la casse). */
export function normalizeRubricList(list: unknown): string[] {
  if (!Array.isArray(list) || list.some((x) => typeof x !== "string")) {
    throw new RubricListError("La liste des rubriques doit être une liste de textes.");
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of list as string[]) {
    const name = raw.replace(/\s+/g, " ").trim();
    if (!name) continue;
    if (name.length > RUBRIC_MAX_LENGTH) {
      throw new RubricListError(`Rubrique trop longue (${RUBRIC_MAX_LENGTH} caractères au plus) : « ${name.slice(0, 30)}… ».`);
    }
    const key = name.toLocaleLowerCase("fr");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  if (out.length > RUBRIC_MAX_COUNT) {
    throw new RubricListError(`${RUBRIC_MAX_COUNT} rubriques au plus.`);
  }
  return out;
}

/** Lit une liste enregistrée en JSON ; en cas de valeur absente ou illisible, renvoie `fallback`. */
export function parseRubricList(raw: string | null | undefined, fallback: string[]): string[] {
  if (!raw) return [...fallback];
  try {
    return normalizeRubricList(JSON.parse(raw));
  } catch {
    return [...fallback];
  }
}

/** Retrouve une rubrique de la liste, sans tenir compte de la casse ni des espaces. */
export function findRubric(list: string[], name: string): string | undefined {
  const key = name.replace(/\s+/g, " ").trim().toLocaleLowerCase("fr");
  return list.find((r) => r.toLocaleLowerCase("fr") === key);
}
