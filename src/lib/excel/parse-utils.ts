/**
 * Utilitaires de nettoyage et d'analyse pour l'importation de la fiche Excel DakarEDU.
 * Gère toutes les anomalies observées dans les données réelles :
 * - Dates multi-formats (DD-MM-YYYY, YYYY-MM-DD, DD/MM/YYYY)
 * - Fautes de frappe d'année (26-10-2016 -> 26-10-2026)
 * - Paiements fractionnés dans une cellule ("07-09-2026 : 40000; 06-10-2026 : 22500")
 * - Valeurs "EXONERE", "GRATUIT", "///", "???"
 */

export interface ParsedAmountResult {
  amount: number;
  isExempt: boolean;
  isSymbolicFree: boolean;
  warning?: string;
}

export interface ParsedDateResult {
  date: Date | null;
  note?: string;
  warning?: string;
}

export function parseFlexibleDate(
  rawValue: unknown,
  options?: { expectedSchoolYearStart?: number; isBirthDate?: boolean }
): ParsedDateResult {
  if (rawValue === null || rawValue === undefined) {
    return { date: null };
  }

  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) {
    const year = rawValue.getUTCFullYear();
    if (!options?.isBirthDate && year > 2100) {
      return {
        date: null,
        warning: `Date Excel corrompue ignorée (${rawValue.toISOString().slice(0, 10)})`,
      };
    }
    return {
      date: new Date(Date.UTC(year, rawValue.getUTCMonth(), rawValue.getUTCDate())),
    };
  }

  const raw = String(rawValue).trim();
  if (!raw || raw === "///" || raw === "???") {
    return { date: null };
  }

  // Cas de paiements fractionnés dans la cellule date (ex: "07-09-2026 : 40000; 06-10-2026 : 22500")
  if (raw.includes(";") || (raw.includes(":") && /\d{2}[-/]\d{2}[-/]\d{4}/.test(raw))) {
    const matches = Array.from(raw.matchAll(/(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}-\d{2}-\d{2})/g));
    const lastMatch = matches[matches.length - 1]?.[1];
    const parsedLast = lastMatch ? parseFlexibleDate(lastMatch, options) : { date: null };
    return {
      date: parsedLast.date,
      note: raw.replace(/\u00a0/g, " "),
      warning: `Paiement fractionné conservé en note (${raw})`,
    };
  }

  // Prendre la dernière date si plusieurs séparées par virgule ("28-08-2026, 17-08-2026")
  if (raw.includes(",")) {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      const first = parseFlexibleDate(parts[0], options);
      return {
        date: first.date,
        note: raw,
      };
    }
  }

  // YYYY-MM-DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  if (m) {
    let year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    let warning: string | undefined;

    if (!options?.isBirthDate && options?.expectedSchoolYearStart) {
      if (year === 2016) {
        year = options.expectedSchoolYearStart;
        warning = `Année corrigée de 2016 vers ${year} (${raw})`;
      } else if (year < 2024 || year > 2030) {
        return {
          date: null,
          warning: `Date incohérente ignorée (${raw})`,
        };
      }
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { date: new Date(Date.UTC(year, month - 1, day)), warning };
    }
  }

  // DD-MM-YYYY ou DD/MM/YYYY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(raw);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    let warning: string | undefined;

    if (!options?.isBirthDate && options?.expectedSchoolYearStart) {
      if (year === 2016) {
        year = options.expectedSchoolYearStart;
        warning = `Année corrigée de 2016 vers ${year} (${raw})`;
      } else if (year < 2024 || year > 2030) {
        return {
          date: null,
          warning: `Date de paiement suspecte ignorée (${raw})`,
        };
      }
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { date: new Date(Date.UTC(year, month - 1, day)), warning };
    }
  }

  return { date: null, warning: `Format de date non reconnu (${raw})` };
}

export function parseCellAmount(rawValue: unknown): ParsedAmountResult {
  if (rawValue === null || rawValue === undefined) {
    return { amount: 0, isExempt: false, isSymbolicFree: false };
  }

  if (typeof rawValue === "number") {
    if (!Number.isFinite(rawValue) || rawValue <= 0) {
      return { amount: 0, isExempt: false, isSymbolicFree: false };
    }
    const rounded = Math.round(rawValue);
    if (rounded === 1) {
      return {
        amount: 0,
        isExempt: true,
        isSymbolicFree: true,
        warning: "Montant symbolique 1 F CFA converti en exonération (0 F)",
      };
    }
    return { amount: rounded, isExempt: false, isSymbolicFree: false };
  }

  const raw = String(rawValue).trim();
  if (!raw || raw === "///" || raw === "???" || raw.toUpperCase() === "NAN") {
    return { amount: 0, isExempt: false, isSymbolicFree: false };
  }

  const upper = raw
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (upper.includes("EXONER") || upper.includes("GRATUIT")) {
    return { amount: 0, isExempt: true, isSymbolicFree: false };
  }

  const digits = raw.replace(/[\s\u00a0.,FCFAfcfa]/g, "");
  const num = Number(digits);
  if (Number.isFinite(num) && num > 0) {
    if (num === 1) {
      return {
        amount: 0,
        isExempt: true,
        isSymbolicFree: true,
        warning: "Montant symbolique 1 F CFA converti en exonération (0 F)",
      };
    }
    return { amount: Math.round(num), isExempt: false, isSymbolicFree: false };
  }

  return {
    amount: 0,
    isExempt: false,
    isSymbolicFree: false,
    warning: `Valeur numérique non reconnue (${raw})`,
  };
}

export function parseSocialCaseCell(rawValue: unknown): {
  isSocialCase: boolean;
  label: string | null;
  customMonthlyTuition: number | null;
  customRegistrationFee: number | null;
  isFreeTuition: boolean;
} {
  if (rawValue === null || rawValue === undefined) {
    return {
      isSocialCase: false,
      label: null,
      customMonthlyTuition: null,
      customRegistrationFee: null,
      isFreeTuition: false,
    };
  }

  const raw = String(rawValue).trim();
  if (!raw) {
    return {
      isSocialCase: false,
      label: null,
      customMonthlyTuition: null,
      customRegistrationFee: null,
      isFreeTuition: false,
    };
  }

  const upper = raw.toUpperCase();
  if (upper.includes("GRATUIT")) {
    return {
      isSocialCase: true,
      label: "GRATUIT",
      customMonthlyTuition: 0,
      customRegistrationFee: 0,
      isFreeTuition: true,
    };
  }

  if (raw === "///" || raw === "???") {
    return {
      isSocialCase: true,
      label: raw,
      customMonthlyTuition: null,
      customRegistrationFee: null,
      isFreeTuition: false,
    };
  }

  // Ex: "INSCRIPTION 45000"
  const insMatch = /INS(?:CRIPTION)?\s*[:=]?\s*(\d+)/i.exec(raw);
  const mensMatch = /MENS(?:UALITE)?\s*[:=]?\s*(\d+)/i.exec(raw);
  if (insMatch || mensMatch) {
    return {
      isSocialCase: true,
      label: raw,
      customRegistrationFee: insMatch ? Number(insMatch[1]) : null,
      customMonthlyTuition: mensMatch ? Number(mensMatch[1]) : null,
      isFreeTuition: false,
    };
  }

  // Ex: "57500/50000" -> inscription / mensualite
  const slashMatch = /^(\d+)\s*\/\s*(\d+)$/.exec(raw);
  if (slashMatch) {
    return {
      isSocialCase: true,
      label: raw,
      customRegistrationFee: Number(slashMatch[1]),
      customMonthlyTuition: Number(slashMatch[2]),
      isFreeTuition: false,
    };
  }

  const numeric = Number(raw.replace(/\s+/g, ""));
  if (Number.isFinite(numeric) && numeric > 0) {
    return {
      isSocialCase: true,
      label: raw,
      customMonthlyTuition: numeric,
      customRegistrationFee: null,
      isFreeTuition: false,
    };
  }

  return {
    isSocialCase: true,
    label: raw,
    customMonthlyTuition: null,
    customRegistrationFee: null,
    isFreeTuition: false,
  };
}
