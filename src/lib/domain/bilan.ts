import type { FeeCategory, PaymentMethod } from "@prisma/client";
import { prisma } from "../prisma";
import { TEN_MONTH_PERIODS } from "./constants";
import { dayRangeUTC } from "./dates";

export interface BilanLine {
  nom: string;
  classe: string;
  designation: string;
  mois: string;
  montant: number;
}

export interface BilanExpenseRow {
  date: Date;
  designation: string;
  montant: number;
  observations: string;
}

export interface BilanChequeRow {
  numeroEtBanque: string;
  montant: number;
  emetteur: string;
  profit: string;
}

/** Bilan du jour, avec les rubriques et les lettres du bilan Word de l'école. */
export interface DailyBilan {
  day: string; // AAAA-MM-JJ
  // A
  inscriptions: number;
  // B
  scolariteCourante: number;
  scolariteAnterieure: number;
  totalMensualites: number;
  // C
  cantine: number;
  coursVacances: number;
  transport: number;
  camp: number;
  uniforme: number;
  /** Rubriques ajoutées dans Paramètres (« autres paiements » des élèves). */
  autresPrestations: number;
  totalAnnexes: number;
  // D
  fasciculesArrieres: number;
  uniformesArrieres: number;
  befemArrieres: number;
  totalArrieres: number;
  // H : recettes hors élèves (location des locaux, dons...)
  autresRecettes: number;
  autresRecettesParRubrique: { rubrique: string; montant: number }[];
  // E = A + B + C + D + H
  totalRecettes: number;
  // Sorties
  bons: number;
  orange: number;
  wave: number;
  virement: number;
  totalDepenses: number; // F
  cheques: number; // G
  /** Recettes du jour en espèces : E − F − (chèques + Orange + Wave + virements). */
  especes: number;
  nonEspeces: number;
  lines: BilanLine[];
  expenses: BilanExpenseRow[];
  chequeRows: BilanChequeRow[];
  paymentCount: number;
}

const DESIGNATION_BY_CATEGORY: Record<FeeCategory, string> = {
  FRAIS_GENERAUX: "FRAIS GENERAUX",
  COURS_VACANCES: "COURS DE VACANCES",
  SCOLARITE: "SCOLARITE",
  TRANSPORT: "TRANSPORT",
};

function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** « 2026-12 » → « DECEMBRE », comme dans la colonne MOIS du bilan Excel. */
export function monthNameForPeriod(periodCode: string): string {
  const p = TEN_MONTH_PERIODS.find((x) => x.periodCode === periodCode);
  if (!p) return "";
  return stripAccents(p.monthLabel.split(" ")[0]).toUpperCase();
}

export async function computeDailyBilan(day: string): Promise<DailyBilan> {
  const { start, end } = dayRangeUTC(day);

  const payments = await prisma.payment.findMany({
    where: {
      status: "VALIDE",
      paymentMethod: { not: "REPRISE_EXCEL" },
      paymentDate: { gte: start, lt: end },
    },
    orderBy: { createdAt: "asc" },
    include: {
      allocations: {
        include: {
          feeSchedule: {
            include: { enrollment: { include: { student: true, classRoom: true } } },
          },
        },
      },
      annexLines: {
        include: { enrollment: { include: { student: true, classRoom: true } } },
      },
    },
  });

  const expensesRaw = await prisma.expense.findMany({
    where: { status: "VALIDE", expenseDate: { gte: start, lt: end } },
    orderBy: { createdAt: "asc" },
  });

  const otherIncomes = await prisma.otherIncome.findMany({
    where: { status: "VALIDE", incomeDate: { gte: start, lt: end } },
    orderBy: { createdAt: "asc" },
  });

  const b: DailyBilan = {
    day,
    inscriptions: 0,
    scolariteCourante: 0,
    scolariteAnterieure: 0,
    totalMensualites: 0,
    cantine: 0,
    coursVacances: 0,
    transport: 0,
    camp: 0,
    uniforme: 0,
    autresPrestations: 0,
    totalAnnexes: 0,
    fasciculesArrieres: 0,
    uniformesArrieres: 0,
    befemArrieres: 0,
    totalArrieres: 0,
    autresRecettes: 0,
    autresRecettesParRubrique: [],
    totalRecettes: 0,
    bons: 0,
    orange: 0,
    wave: 0,
    virement: 0,
    totalDepenses: 0,
    cheques: 0,
    especes: 0,
    nonEspeces: 0,
    lines: [],
    expenses: [],
    chequeRows: [],
    paymentCount: payments.length + otherIncomes.length,
  };

  const nonCash: Partial<Record<PaymentMethod, keyof DailyBilan>> = {
    ORANGE_MONEY: "orange",
    WAVE: "wave",
    VIREMENT_BOA: "virement",
    CHEQUE: "cheques",
  };

  for (const p of payments) {
    const target = nonCash[p.paymentMethod];
    if (target) (b[target] as number) += p.totalAmount;

    let profit = "";
    const allocations = [...p.allocations].sort((x, y) => x.feeSchedule.sortOrder - y.feeSchedule.sortOrder);
    // Ordre des reçus : frais et scolarité, puis rubriques annexes, puis transport.
    const scol = allocations.filter((a) => a.feeSchedule.category !== "TRANSPORT");
    const trans = allocations.filter((a) => a.feeSchedule.category === "TRANSPORT");

    const pushAlloc = (a: (typeof allocations)[number]) => {
      const fs = a.feeSchedule;
      const st = fs.enrollment.student;
      const nom = `${st.firstName} ${st.lastName}`.toUpperCase();
      profit ||= nom;
      switch (fs.category) {
        case "FRAIS_GENERAUX":
          b.inscriptions += a.amount;
          break;
        case "SCOLARITE":
          b.scolariteCourante += a.amount;
          break;
        case "COURS_VACANCES":
          b.coursVacances += a.amount;
          break;
        case "TRANSPORT":
          b.transport += a.amount;
          break;
      }
      b.lines.push({
        nom,
        classe: fs.enrollment.classRoom.name.toUpperCase(),
        designation: DESIGNATION_BY_CATEGORY[fs.category],
        mois: monthNameForPeriod(fs.periodCode),
        montant: a.amount,
      });
    };

    scol.forEach(pushAlloc);
    for (const l of p.annexLines) {
      const st = l.enrollment.student;
      const nom = `${st.firstName} ${st.lastName}`.toUpperCase();
      profit ||= nom;
      switch (l.rubric) {
        case "CANTINE":
          b.cantine += l.amount;
          break;
        case "CAMP":
          b.camp += l.amount;
          break;
        case "UNIFORME":
          b.uniforme += l.amount;
          break;
        case "SCOLARITE_ANTERIEURE":
          b.scolariteAnterieure += l.amount;
          break;
        case "FASCICULES_ARRIERES":
          b.fasciculesArrieres += l.amount;
          break;
        case "UNIFORMES_ARRIERES":
          b.uniformesArrieres += l.amount;
          break;
        case "BEFEM_ARRIERES":
          b.befemArrieres += l.amount;
          break;
        case "AUTRE":
          b.autresPrestations += l.amount;
          break;
      }
      b.lines.push({
        nom,
        classe: l.enrollment.classRoom.name.toUpperCase(),
        designation: l.label.toUpperCase(),
        mois: "",
        montant: l.amount,
      });
    }
    trans.forEach(pushAlloc);

    if (p.paymentMethod === "CHEQUE") {
      b.chequeRows.push({
        numeroEtBanque: [p.externalRef, p.chequeBank].filter(Boolean).join(" "),
        montant: p.totalAmount,
        emetteur: p.chequeIssuer ?? "",
        profit,
      });
    }
  }

  // Recettes hors élèves : même traitement des modes de paiement que les paiements d'élèves.
  for (const o of otherIncomes) {
    const target = nonCash[o.paymentMethod];
    if (target) (b[target] as number) += o.amount;
    b.autresRecettes += o.amount;
    const r = b.autresRecettesParRubrique.find((x) => x.rubrique === o.rubric);
    if (r) r.montant += o.amount;
    else b.autresRecettesParRubrique.push({ rubrique: o.rubric, montant: o.amount });
    const nom = o.payerName.toUpperCase();
    b.lines.push({
      nom,
      classe: "",
      designation: `${o.rubric} – ${o.designation}`.toUpperCase(),
      mois: "",
      montant: o.amount,
    });
    if (o.paymentMethod === "CHEQUE") {
      b.chequeRows.push({
        numeroEtBanque: [o.externalRef, o.chequeBank].filter(Boolean).join(" "),
        montant: o.amount,
        emetteur: o.chequeIssuer ?? "",
        profit: nom,
      });
    }
  }

  b.expenses = expensesRaw.map((e) => ({
    date: e.expenseDate,
    designation: e.designation,
    montant: e.amount,
    observations: e.observations ?? "",
  }));
  b.bons = expensesRaw.reduce((s, e) => s + e.amount, 0);

  b.totalMensualites = b.scolariteCourante + b.scolariteAnterieure;
  b.totalAnnexes = b.cantine + b.coursVacances + b.transport + b.camp + b.uniforme + b.autresPrestations;
  b.totalArrieres = b.fasciculesArrieres + b.uniformesArrieres + b.befemArrieres;
  b.totalRecettes = b.inscriptions + b.totalMensualites + b.totalAnnexes + b.totalArrieres + b.autresRecettes;
  b.totalDepenses = b.bons;
  b.nonEspeces = b.cheques + b.orange + b.wave + b.virement;
  b.especes = b.totalRecettes - b.totalDepenses - b.nonEspeces;
  return b;
}
