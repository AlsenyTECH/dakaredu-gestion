import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import {
  TEN_MONTH_PERIODS,
  normalizeClassName,
} from "@/lib/domain/constants";
import {
  buildInitialSchedulesData,
  computeFeeStatus,
} from "@/lib/domain/accounting";
import {
  parseCellAmount,
  parseFlexibleDate,
  parseSocialCaseCell,
} from "@/lib/excel/parse-utils";
import { parseDakarEduSpreadsheet } from "@/lib/excel/import-dakaredu";
import { generateReceiptPdfBytes } from "@/lib/receipts/generate-pdf";
import { generateDakarEduExcelWorkbook } from "@/lib/excel/export-dakaredu";
import { prisma } from "@/lib/prisma";

describe("Calendrier 10 mois & Normalisation des classes", () => {
  it("contient exactement 10 mois (Juillet + Octobre à Juin)", () => {
    expect(TEN_MONTH_PERIODS).toHaveLength(10);
    expect(TEN_MONTH_PERIODS[0].excelHeader).toBe("Juillet 2027");
    expect(TEN_MONTH_PERIODS[1].excelHeader).toBe("Octobre 2026");
    expect(TEN_MONTH_PERIODS[9].excelHeader).toBe("Juin 2027");
  });

  it("corrige les sections erronées issues d'Excel", () => {
    expect(normalizeClassName("Seconde S")).toMatchObject({
      name: "Seconde S",
      section: "LYCEE",
      tierCode: "LYCEE_2NDE",
    });
    expect(normalizeClassName("CP")).toMatchObject({
      name: "CP",
      section: "ELEMENTAIRE",
      tierCode: "ELEMENTAIRE",
    });
    expect(normalizeClassName("3eme")).toMatchObject({
      name: "3eme",
      section: "COLLEGE",
      tierCode: "COLLEGE_3",
    });
  });
});

describe("Parseur Excel & Nettoyage des anomalies", () => {
  it("gère les dates multi-formats, fautes 2016 et paiements fractionnés", () => {
    const typo = parseFlexibleDate("26-10-2016", {
      expectedSchoolYearStart: 2026,
    });
    expect(typo.date?.getUTCFullYear()).toBe(2026);
    expect(typo.warning).toContain("2016");

    const split = parseFlexibleDate("07-09-2026 : 40000; 06-10-2026 : 22500", {
      expectedSchoolYearStart: 2026,
    });
    expect(split.date?.toISOString().slice(0, 10)).toBe("2026-10-06");
    expect(split.note).toContain("40000");
  });

  it("gère EXONERE, GRATUIT, montants symboliques 1 F et cas sociaux", () => {
    expect(parseCellAmount("EXONERE")).toMatchObject({
      amount: 0,
      isExempt: true,
    });
    expect(parseCellAmount("1")).toMatchObject({
      amount: 0,
      isExempt: true,
      isSymbolicFree: true,
    });
    expect(parseSocialCaseCell("INS 52500, Mens 40000")).toMatchObject({
      isSocialCase: true,
      customRegistrationFee: 52500,
      customMonthlyTuition: 40000,
    });
    expect(parseSocialCaseCell("GRATUIT")).toMatchObject({
      isSocialCase: true,
      isFreeTuition: true,
    });
  });

  it("analyse un CSV DakarEDU complet avec anomalies et doublons de reçus", async () => {
    const csvSample = [
      "Ordre,MOIS,CAS SOCIAUX,N Reçu,Dates,Prénoms,NOMS,DN,LN,Classes,Section,Cours de vacances,Date,Frais Généraux,Date.1, Juillet 2027,Date.2,Octobre 2026,Date.3,Novembre 2026,Date.4,Décembre 2026,Date.5,Janvier 2027,Date.6,Février 2027,Date.7,Mars 2027,Date.8,Avril 2027,Date.9,Mai 2027,Date.10,Juin 2027,Date.11,TOTAL,Observations",
      '1,A-juillet,,DE26237,20-07-2026,Bassine,SARR,11-12-2009,Dakar,Première L2,Lycée,,,60000,20-07-2026,60000,20-07-2026,60000,20-07-2026,,,,,,,,,,,,,,,,,180000,,',
      '2,D-Octobre,,DE26237,23-10-2026,Chaimaa,AKOUKY,21-03-2011,Dakar,Seconde STEG,Collège,,,60000,23-10-2026,EXONERE,23-10-2026,55000,23-10-2026,,,,,,,,,,,,,,,,,NaN,Remise,Extra note',
      ",,,,FIN 02 DEC 10H,,,,,,,0,,120000,,60000,,55000,,,,,,,,,,,,,,,,,,235000,,",
    ].join("\n");

    const preview = await parseDakarEduSpreadsheet(
      Buffer.from(csvSample, "utf8"),
      "test.csv",
      2026
    );

    expect(preview.validStudents).toHaveLength(2);
    expect(preview.skippedRows).toHaveLength(1);
    expect(preview.duplicateReceiptWarnings).toHaveLength(1);
    expect(preview.duplicateReceiptWarnings[0].receiptNumber).toBe("DE26237");
    expect(preview.validStudents[1].section).toBe("LYCEE");
    expect(preview.validStudents[1].computedTotal).toBe(115000);
    expect(preview.validStudents[1].observations).toContain("Extra note");
  });
});

describe("Moteur comptable, PDF et Export Excel", () => {
  it("génère les 10 échéances Scolarité + Frais Généraux + Transport", () => {
    const schedules = buildInitialSchedulesData({
      enrollmentId: "enr-1",
      registrationFee: 60000,
      monthlyTuition: 45000,
      vacationCourseFee: 25000,
      includeVacationCourse: false,
      transportMonthlyFee: 25000,
    });

    const scolarite = schedules.filter((s) => s.category === "SCOLARITE");
    const transport = schedules.filter((s) => s.category === "TRANSPORT");
    expect(scolarite).toHaveLength(10);
    expect(transport).toHaveLength(10);
    expect(computeFeeStatus(45000, 20000)).toBe("PARTIEL");
    expect(computeFeeStatus(45000, 45000)).toBe("SOLDE");
  });

  it("génère un PDF valide pour Scolarité (Option 2) et Transport séparé", async () => {
    const scolaritePdf = await generateReceiptPdfBytes({
      version: 1,
      receiptNumber: "2026120001",
      receiptType: "SCOLARITE",
      schoolYearLabel: "2026/2027",
      issuedAtIso: "2026-12-08T12:00:00Z",
      dateHeaderText: "Dakar, le 8 Décembre 2026",
      student: {
        matricule: "EDU-2026-0001",
        firstName: "Jim",
        lastName: "DIENE",
        className: "5eme",
        birthDateText: "02-09-2014 à Dakar",
        birthPlace: "Dakar",
      },
      paymentMethodLabel: "Espèces",
      cashierName: "Service Comptabilité",
      paidTodayAmount: 45000,
      cumulativeTotalAmount: 195000,
      verificationToken: "tok12345",
      scolariteRows: TEN_MONTH_PERIODS.map((p, idx) => ({
        periodCode: p.periodCode,
        label: p.receiptTuitionLabel,
        cumulativePaidAmount: idx < 4 ? 45000 : 0,
        paidTodayAmount: p.periodCode === "2026-12" ? 45000 : 0,
        dateLabel: idx < 4 ? "8/12/2026" : "",
        isExempt: false,
      })),
    });

    expect(Buffer.from(scolaritePdf.slice(0, 5)).toString()).toBe("%PDF-");

    const transportPdf = await generateReceiptPdfBytes({
      version: 1,
      receiptNumber: "2026120002",
      receiptType: "TRANSPORT",
      schoolYearLabel: "2026/2027",
      issuedAtIso: "2026-12-08T12:00:00Z",
      dateHeaderText: "Dakar, le 8 Décembre 2026",
      student: {
        matricule: "EDU-2026-0001",
        firstName: "Jim",
        lastName: "DIENE",
        className: "5eme",
        birthDateText: "02-09-2014 à Dakar",
        birthPlace: "Dakar",
      },
      paymentMethodLabel: "Espèces",
      cashierName: "Service Comptabilité",
      paidTodayAmount: 25000,
      cumulativeTotalAmount: 25000,
      verificationToken: "tok67890",
      transportLines: [
        {
          periodCode: "2026-12",
          designation: "TRANSPORT DECEMBRE 2026",
          amount: 25000,
          dateLabel: "8/12/2026",
        },
      ],
      transportZoneLabel: "Zone 1",
    });

    expect(Buffer.from(transportPdf.slice(0, 5)).toString()).toBe("%PDF-");
  });

  it("exporte le classeur Excel avec les 37 colonnes exactes et formules SUM", async () => {
    const sy = await prisma.schoolYear.findFirst({ where: { isActive: true } });
    if (!sy) throw new Error("Année scolaire active manquante en base.");

    const buf = await generateDakarEduExcelWorkbook(sy.id);
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(buf as any);

    expect(wb.worksheets).toHaveLength(3);
    const sheet1 = wb.worksheets[0];
    const headerCells = sheet1.getRow(1).values as string[];
    expect(headerCells.slice(1)).toHaveLength(37);
    expect(headerCells[1]).toBe("Ordre");
    expect(headerCells[36]).toBe("TOTAL");
    expect(headerCells[37]).toBe("Observations");
    expect(sheet1.name).toBe("Feuille1");

    // En-têtes strictement identiques à ceux du fichier de l'école
    expect(headerCells.slice(1)).toEqual([
      "Ordre", "MOIS", "CAS SOCIAUX", "N Reçu", "Dates", "Prénoms", "NOMS", "DN", "LN",
      "Classes", "Section", "Cours de vacances", "Date", "Frais Généraux", "Date.1",
      " Juillet 2027", "Date.2", "Octobre 2026", "Date.3", "Novembre 2026", "Date.4",
      "Décembre 2026", "Date.5", "Janvier 2027", "Date.6", "Février 2027", "Date.7",
      "Mars 2027", "Date.8", "Avril 2027", "Date.9", "Mai 2027", "Date.10",
      "Juin 2027", "Date.11", "TOTAL", "Observations",
    ]);

    // Ligne de clôture « FIN jj MOIS HHH »
    const lastRow = sheet1.getRow(sheet1.rowCount);
    expect(String(lastRow.getCell(5).value)).toMatch(/^FIN \d{2} [A-Z]+ \d{2}H$/);

    // Le fichier exporté se réimporte : mêmes élèves, mêmes montants
    const enrollmentCount = await prisma.enrollment.count({ where: { schoolYearId: sy.id } });
    const paidAgg = await prisma.feeSchedule.aggregate({
      _sum: { paidAmount: true },
      where: {
        enrollment: { schoolYearId: sy.id },
        category: { in: ["FRAIS_GENERAUX", "SCOLARITE", "COURS_VACANCES"] },
      },
    });
    const preview = await parseDakarEduSpreadsheet(buf, "export.xlsx", sy.startYear);
    expect(preview.validStudents).toHaveLength(enrollmentCount);
    const reimported = preview.validStudents
      .flatMap((s) => s.payments)
      .reduce((sum, p) => sum + p.amount, 0);
    expect(reimported).toBe(paidAgg._sum.paidAmount ?? 0);

    await prisma.$disconnect();
  });
});
