/** Catalogue et calcul des prix de l'uniforme (sans accès base : utilisable côté navigateur). */
/** Articles d'uniforme vendus par l'école, dans l'ordre d'affichage. */
export const UNIFORM_ITEMS = [
  { code: "PACK", label: "Pack complet" },
  { code: "PANTALON", label: "Pantalon" },
  { code: "LACOSTE", label: "Lacoste" },
  { code: "TSHIRT", label: "T-shirt" },
  { code: "SPORT", label: "Tenue de sport" },
  { code: "PULL", label: "Pull" },
] as const;

export type UniformCode = (typeof UNIFORM_ITEMS)[number]["code"];
export type UniformPrices = Record<UniformCode, number>;

export const UNIFORM_CODES = UNIFORM_ITEMS.map((i) => i.code) as [UniformCode, ...UniformCode[]];

export const DEFAULT_UNIFORM_PRICES: UniformPrices = {
  PACK: 70000,
  PANTALON: 6000,
  LACOSTE: 6000,
  TSHIRT: 4000,
  SPORT: 20000,
  PULL: 15000,
};

export const UNIFORM_MAX_QUANTITY = 20;

export class UniformError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "UniformError";
  }
}

export interface UniformSelectionItem {
  code: UniformCode;
  quantity: number;
}

export interface UniformLine {
  label: string;
  amount: number;
}

const LABEL_BY_CODE = new Map<string, string>(UNIFORM_ITEMS.map((i) => [i.code, i.label]));

/**
 * Transforme le choix du caissier en lignes de reçu, aux prix du tarif.
 * Les montants viennent toujours du tarif, jamais de la saisie.
 */
export function buildUniformLines(items: UniformSelectionItem[], prices: UniformPrices): UniformLine[] {
  const quantities = new Map<UniformCode, number>();
  for (const item of items) {
    if (!LABEL_BY_CODE.has(item.code)) {
      throw new UniformError("Article d'uniforme inconnu.");
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > UNIFORM_MAX_QUANTITY) {
      throw new UniformError(`Uniforme : la quantité doit être un nombre entier entre 1 et ${UNIFORM_MAX_QUANTITY}.`);
    }
    quantities.set(item.code, (quantities.get(item.code) ?? 0) + item.quantity);
  }

  const lines: UniformLine[] = [];
  for (const { code, label } of UNIFORM_ITEMS) {
    const qty = quantities.get(code);
    if (!qty) continue;
    if (qty > UNIFORM_MAX_QUANTITY) {
      throw new UniformError(`Uniforme : la quantité doit être un nombre entier entre 1 et ${UNIFORM_MAX_QUANTITY}.`);
    }
    lines.push({
      label: `UNIFORME – ${label}${qty > 1 ? ` × ${qty}` : ""}`,
      amount: prices[code] * qty,
    });
  }
  return lines;
}
