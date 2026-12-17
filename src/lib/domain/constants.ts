import type { SchoolSection, TransportZone } from "@prisma/client";

export const SCHOOL_IDENTITY = {
  name: "Complexe académique DakarEDU",
  shortName: "DakarEDU",
  slogan: "L'éducation au service de la communauté",
  motto: "La Discipline d'Abord",
  authorization: "016953/MEN/DEP/MS/ndsd",
  address: "Point E, Rue de Ziguinchor (Immeuble Yaye Fatou DIENG), Dakar",
  phone: "+221 33 825 30 30",
  mobile: "+221 77 310 07 07",
  whatsapp: "78 171 66 66",
  email: "dakaredu@yahoo.fr",
} as const;

export const SCHOOL_BANK_INFO = {
  codeBanque: "SN100",
  codeAgence: "03349040009",
  numeroCompte: "01007",
  cleRib: "81",
  domiciliation: "BANK OF AFRICA - SENEGAL",
} as const;

export interface MonthPeriodDefinition {
  periodCode: string;
  excelHeader: string;
  monthLabel: string;
  receiptTuitionLabel: string;
  receiptTransportLabel: string;
  shortLabel: string;
  sortOrder: number;
}

/**
 * Calendrier officiel de 10 mois (mois d'avance Juillet + Octobre à Juin).
 */
export const TEN_MONTH_PERIODS: readonly MonthPeriodDefinition[] = [
  {
    periodCode: "2026-07",
    excelHeader: "Juillet 2027",
    monthLabel: "Juillet 2027",
    receiptTuitionLabel: "Scolarité Juillet 2026",
    receiptTransportLabel: "TRANSPORT JUILLET 2026",
    shortLabel: "Juil.",
    sortOrder: 1,
  },
  {
    periodCode: "2026-10",
    excelHeader: "Octobre 2026",
    monthLabel: "Octobre 2026",
    receiptTuitionLabel: "Scolarité Octobre 2026",
    receiptTransportLabel: "TRANSPORT OCTOBRE 2026",
    shortLabel: "Oct.",
    sortOrder: 2,
  },
  {
    periodCode: "2026-11",
    excelHeader: "Novembre 2026",
    monthLabel: "Novembre 2026",
    receiptTuitionLabel: "Scolarité Novembre 2026",
    receiptTransportLabel: "TRANSPORT NOVEMBRE 2026",
    shortLabel: "Nov.",
    sortOrder: 3,
  },
  {
    periodCode: "2026-12",
    excelHeader: "Décembre 2026",
    monthLabel: "Décembre 2026",
    receiptTuitionLabel: "Scolarité Décembre 2026",
    receiptTransportLabel: "TRANSPORT DECEMBRE 2026",
    shortLabel: "Déc.",
    sortOrder: 4,
  },
  {
    periodCode: "2027-01",
    excelHeader: "Janvier 2027",
    monthLabel: "Janvier 2027",
    receiptTuitionLabel: "Scolarité Janvier 2027",
    receiptTransportLabel: "TRANSPORT JANVIER 2027",
    shortLabel: "Janv.",
    sortOrder: 5,
  },
  {
    periodCode: "2027-02",
    excelHeader: "Février 2027",
    monthLabel: "Février 2027",
    receiptTuitionLabel: "Scolarité Février 2027",
    receiptTransportLabel: "TRANSPORT FEVRIER 2027",
    shortLabel: "Fév.",
    sortOrder: 6,
  },
  {
    periodCode: "2027-03",
    excelHeader: "Mars 2027",
    monthLabel: "Mars 2027",
    receiptTuitionLabel: "Scolarité Mars 2027",
    receiptTransportLabel: "TRANSPORT MARS 2027",
    shortLabel: "Mars",
    sortOrder: 7,
  },
  {
    periodCode: "2027-04",
    excelHeader: "Avril 2027",
    monthLabel: "Avril 2027",
    receiptTuitionLabel: "Scolarité Avril 2027",
    receiptTransportLabel: "TRANSPORT AVRIL 2027",
    shortLabel: "Avr.",
    sortOrder: 8,
  },
  {
    periodCode: "2027-05",
    excelHeader: "Mai 2027",
    monthLabel: "Mai 2027",
    receiptTuitionLabel: "Scolarité Mai 2027",
    receiptTransportLabel: "TRANSPORT MAI 2027",
    shortLabel: "Mai",
    sortOrder: 9,
  },
  {
    periodCode: "2027-06",
    excelHeader: "Juin 2027",
    monthLabel: "Juin 2027",
    receiptTuitionLabel: "Scolarité Juin 2027",
    receiptTransportLabel: "TRANSPORT JUIN 2027",
    shortLabel: "Juin",
    sortOrder: 10,
  },
] as const;

export const FRAIS_GENERAUX_PERIOD = {
  periodCode: "FRAIS_GEN",
  label: "Frais Généraux",
  sortOrder: 0,
} as const;

export const COURS_VACANCES_PERIOD = {
  periodCode: "VACANCES",
  label: "Cours de vacances",
  sortOrder: -1,
} as const;

export interface FeeTierSeed {
  code: string;
  label: string;
  section: SchoolSection;
  registrationFee: number;
  monthlyTuition: number;
  vacationCourseFee: number;
  uniformFee: number;
}

export const DEFAULT_FEE_TIERS: readonly FeeTierSeed[] = [
  {
    code: "MATERNELLE",
    label: "Maternelle (PS, MS, GS)",
    section: "PRESCOLAIRE",
    registrationFee: 60000,
    monthlyTuition: 40000,
    vacationCourseFee: 15000,
    uniformFee: 40000,
  },
  {
    code: "ELEMENTAIRE",
    label: "Élémentaire (CI au CM2)",
    section: "ELEMENTAIRE",
    registrationFee: 60000,
    monthlyTuition: 40000,
    vacationCourseFee: 15000,
    uniformFee: 40000,
  },
  {
    code: "COLLEGE_6_5",
    label: "Collège (6ème & 5ème)",
    section: "COLLEGE",
    registrationFee: 60000,
    monthlyTuition: 45000,
    vacationCourseFee: 25000,
    uniformFee: 70000,
  },
  {
    code: "COLLEGE_4",
    label: "Collège (4ème)",
    section: "COLLEGE",
    registrationFee: 60000,
    monthlyTuition: 50000,
    vacationCourseFee: 25000,
    uniformFee: 70000,
  },
  {
    code: "COLLEGE_3",
    label: "Collège (3ème - BFEM)",
    section: "COLLEGE",
    registrationFee: 62500,
    monthlyTuition: 50000,
    vacationCourseFee: 25000,
    uniformFee: 70000,
  },
  {
    code: "LYCEE_2NDE",
    label: "Lycée (Seconde S, L, STEG)",
    section: "LYCEE",
    registrationFee: 60000,
    monthlyTuition: 55000,
    vacationCourseFee: 25000,
    uniformFee: 70000,
  },
  {
    code: "LYCEE_1ERE",
    label: "Lycée (Première - Toutes Séries)",
    section: "LYCEE",
    registrationFee: 60000,
    monthlyTuition: 60000,
    vacationCourseFee: 25000,
    uniformFee: 70000,
  },
  {
    code: "LYCEE_TLE",
    label: "Lycée (Terminale - BAC)",
    section: "LYCEE",
    registrationFee: 67500,
    monthlyTuition: 65000,
    vacationCourseFee: 25000,
    uniformFee: 70000,
  },
] as const;

export interface ClassRoomSeed {
  name: string;
  section: SchoolSection;
  tierCode: string;
  sortOrder: number;
}

export const DEFAULT_CLASSROOMS: readonly ClassRoomSeed[] = [
  { name: "Petite Section", section: "PRESCOLAIRE", tierCode: "MATERNELLE", sortOrder: 1 },
  { name: "Moyenne Section", section: "PRESCOLAIRE", tierCode: "MATERNELLE", sortOrder: 2 },
  { name: "Grande Section", section: "PRESCOLAIRE", tierCode: "MATERNELLE", sortOrder: 3 },
  { name: "CI", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE", sortOrder: 4 },
  { name: "CP", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE", sortOrder: 5 },
  { name: "CE1", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE", sortOrder: 6 },
  { name: "CE2", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE", sortOrder: 7 },
  { name: "CM1", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE", sortOrder: 8 },
  { name: "CM2", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE", sortOrder: 9 },
  { name: "6eme", section: "COLLEGE", tierCode: "COLLEGE_6_5", sortOrder: 10 },
  { name: "5eme", section: "COLLEGE", tierCode: "COLLEGE_6_5", sortOrder: 11 },
  { name: "4eme", section: "COLLEGE", tierCode: "COLLEGE_4", sortOrder: 12 },
  { name: "3eme", section: "COLLEGE", tierCode: "COLLEGE_3", sortOrder: 13 },
  { name: "Seconde L", section: "LYCEE", tierCode: "LYCEE_2NDE", sortOrder: 14 },
  { name: "Seconde S", section: "LYCEE", tierCode: "LYCEE_2NDE", sortOrder: 15 },
  { name: "Seconde STEG", section: "LYCEE", tierCode: "LYCEE_2NDE", sortOrder: 16 },
  { name: "Première L2", section: "LYCEE", tierCode: "LYCEE_1ERE", sortOrder: 17 },
  { name: "Première S2", section: "LYCEE", tierCode: "LYCEE_1ERE", sortOrder: 18 },
  { name: "Première STEG", section: "LYCEE", tierCode: "LYCEE_1ERE", sortOrder: 19 },
  { name: "Terminale L2", section: "LYCEE", tierCode: "LYCEE_TLE", sortOrder: 20 },
  { name: "Terminale S2", section: "LYCEE", tierCode: "LYCEE_TLE", sortOrder: 21 },
  { name: "Terminale STEG", section: "LYCEE", tierCode: "LYCEE_TLE", sortOrder: 22 },
] as const;

export const TRANSPORT_ZONE_INFO: Record<
  TransportZone,
  { label: string; shortLabel: string; defaultFee: number }
> = {
  AUCUN: { label: "Aucun transport", shortLabel: "Aucun", defaultFee: 0 },
  ZONE_1: {
    label: "Zone 1 — Point E, Fann, Mermoz",
    shortLabel: "Zone 1",
    defaultFee: 25000,
  },
  ZONE_2: {
    label: "Zone 2 — Ouakam, Sacré-Cœur, Liberté 6",
    shortLabel: "Zone 2",
    defaultFee: 35000,
  },
  ZONE_3: {
    label: "Zone 3 — Almadies, Ngor, Yoff, Grand Dakar",
    shortLabel: "Zone 3",
    defaultFee: 45000,
  },
  PERSONNALISE: {
    label: "Tarif transport personnalisé",
    shortLabel: "Personnalisé",
    defaultFee: 25000,
  },
};

export const SECTION_LABELS: Record<SchoolSection, string> = {
  PRESCOLAIRE: "Préscolaire",
  ELEMENTAIRE: "Élémentaire",
  COLLEGE: "Collège",
  LYCEE: "Lycée",
};

export const PAYMENT_METHOD_LABELS = {
  ESPECES: "Espèces",
  WAVE: "Wave",
  ORANGE_MONEY: "Orange Money",
  VIREMENT_BOA: "Virement BOA",
  CHEQUE: "Chèque",
  REPRISE_EXCEL: "Reprise Excel",
} as const;

export const ROLE_LABELS = {
  ADMIN: "Direction / Admin",
  COMPTABLE: "Comptabilité",
  SECRETARIAT: "Secrétariat",
} as const;

/**
 * Normalise un nom de classe brut provenant d'Excel vers le libellé canonique.
 */
export function normalizeClassName(raw: string): {
  name: string;
  section: SchoolSection;
  tierCode: string;
} {
  const clean = raw.trim().replace(/\s+/g, " ");
  const lower = clean
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (lower.includes("petite")) {
    return { name: "Petite Section", section: "PRESCOLAIRE", tierCode: "MATERNELLE" };
  }
  if (lower.includes("moyenne")) {
    return { name: "Moyenne Section", section: "PRESCOLAIRE", tierCode: "MATERNELLE" };
  }
  if (lower.includes("grande")) {
    return { name: "Grande Section", section: "PRESCOLAIRE", tierCode: "MATERNELLE" };
  }
  if (lower === "ci") return { name: "CI", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE" };
  if (lower === "cp") return { name: "CP", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE" };
  if (lower === "ce1") return { name: "CE1", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE" };
  if (lower === "ce2") return { name: "CE2", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE" };
  if (lower === "cm1") return { name: "CM1", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE" };
  if (lower === "cm2") return { name: "CM2", section: "ELEMENTAIRE", tierCode: "ELEMENTAIRE" };
  if (lower.startsWith("6")) return { name: "6eme", section: "COLLEGE", tierCode: "COLLEGE_6_5" };
  if (lower.startsWith("5")) return { name: "5eme", section: "COLLEGE", tierCode: "COLLEGE_6_5" };
  if (lower.startsWith("4")) return { name: "4eme", section: "COLLEGE", tierCode: "COLLEGE_4" };
  if (lower.startsWith("3")) return { name: "3eme", section: "COLLEGE", tierCode: "COLLEGE_3" };

  if (lower.includes("seconde")) {
    if (lower.includes("steg")) return { name: "Seconde STEG", section: "LYCEE", tierCode: "LYCEE_2NDE" };
    if (lower.includes(" s")) return { name: "Seconde S", section: "LYCEE", tierCode: "LYCEE_2NDE" };
    return { name: "Seconde L", section: "LYCEE", tierCode: "LYCEE_2NDE" };
  }
  if (lower.includes("premiere") || lower.includes("1ere")) {
    if (lower.includes("steg")) return { name: "Première STEG", section: "LYCEE", tierCode: "LYCEE_1ERE" };
    if (lower.includes("s1")) return { name: "Première S1", section: "LYCEE", tierCode: "LYCEE_1ERE" };
    if (lower.includes("s2") || lower.endsWith(" s")) return { name: "Première S2", section: "LYCEE", tierCode: "LYCEE_1ERE" };
    if (lower.includes("l1")) return { name: "Première L1", section: "LYCEE", tierCode: "LYCEE_1ERE" };
    return { name: "Première L2", section: "LYCEE", tierCode: "LYCEE_1ERE" };
  }
  if (lower.includes("terminale") || lower.includes("tle")) {
    if (lower.includes("steg")) return { name: "Terminale STEG", section: "LYCEE", tierCode: "LYCEE_TLE" };
    if (lower.includes("s1")) return { name: "Terminale S1", section: "LYCEE", tierCode: "LYCEE_TLE" };
    if (lower.includes("s2") || lower.endsWith(" s")) return { name: "Terminale S2", section: "LYCEE", tierCode: "LYCEE_TLE" };
    if (lower.includes("l1")) return { name: "Terminale L1", section: "LYCEE", tierCode: "LYCEE_TLE" };
    return { name: "Terminale L2", section: "LYCEE", tierCode: "LYCEE_TLE" };
  }

  return { name: clean || "Classe non définie", section: "LYCEE", tierCode: "LYCEE_2NDE" };
}

/** Libellés imprimés (reçu « Autre » et bilan) des rubriques hors fiche Excel. */
export const ANNEX_RUBRIC_LABELS = {
  CANTINE: "CANTINE",
  CAMP: "CAMP",
  UNIFORME: "UNIFORME",
  SCOLARITE_ANTERIEURE: "SCOLARITE 2025/2026",
  FASCICULES_ARRIERES: "ARRIERES FASCICULES",
  UNIFORMES_ARRIERES: "ARRIERES UNIFORMES",
  BEFEM_ARRIERES: "INSCRIPTION BEFEM ARRIERES 2023-2024",
  AUTRE: "AUTRES PRESTATIONS",
} as const;

export type AnnexRubricKey = keyof typeof ANNEX_RUBRIC_LABELS;
