import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../prisma";
import { DEFAULT_UNIFORM_PRICES, UNIFORM_CODES, UNIFORM_ITEMS, UniformError, type UniformPrices } from "./uniform-catalog";

export * from "./uniform-catalog";

const SETTING_KEY = "uniformPrices";
const LABEL_BY_CODE = new Map<string, string>(UNIFORM_ITEMS.map((i) => [i.code, i.label]));

function isValidPrice(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 10_000_000;
}

type Db = PrismaClient | Prisma.TransactionClient;

/** Tarif en vigueur : celui enregistré dans les paramètres, sinon le tarif de l'école. */
export async function getUniformPrices(db: Db = prisma): Promise<UniformPrices> {
  const row = await db.appSetting.findUnique({ where: { key: SETTING_KEY } });
  const prices = { ...DEFAULT_UNIFORM_PRICES };
  if (!row) return prices;
  try {
    const stored = JSON.parse(row.value) as Record<string, unknown>;
    for (const code of UNIFORM_CODES) {
      if (isValidPrice(stored[code])) prices[code] = stored[code];
    }
  } catch {
    // valeur illisible : on garde le tarif par défaut
  }
  return prices;
}

export async function updateUniformPrices(prices: UniformPrices) {
  for (const code of UNIFORM_CODES) {
    if (!isValidPrice(prices[code])) {
      throw new UniformError(`Le prix « ${LABEL_BY_CODE.get(code)} » doit être un montant supérieur à 0.`);
    }
  }
  const value = JSON.stringify(Object.fromEntries(UNIFORM_CODES.map((c) => [c, prices[c]])));
  await prisma.appSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value },
    create: { key: SETTING_KEY, value },
  });
}
