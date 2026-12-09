import ExcelJS from "exceljs";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import {
  DEFAULT_CLASSROOMS,
  DEFAULT_FEE_TIERS,
  TEN_MONTH_PERIODS,
  normalizeClassName,
} from "../domain/constants";
import { buildInitialSchedulesData, computeFeeStatus } from "../domain/accounting";
import {
  parseCellAmount,
  parseFlexibleDate,
  parseSocialCaseCell,
} from "./parse-utils";

export interface ParsedExcelPeriodPayment {
  category: "FRAIS_GENERAUX" | "COURS_VACANCES" | "SCOLARITE";
  periodCode: string;
  amount: number;
  isExempt: boolean;
  date: Date | null;
  displayDateNote?: string;
}

export interface ParsedExcelStudentRow {
  rowIndex: number;
  orderNumber: number | null;
  entryMonthLabel: string | null;
  socialCaseRaw: string | null;
  isSocialCase: boolean;
  customRegistrationFee: number | null;
  customMonthlyTuition: number | null;
  isFreeTuition: boolean;
  legacyReceiptRaw: string | null;
  legacyDatesRaw: string | null;
  firstName: string;
  lastName: string;
  birthDate: Date | null;
  birthPlace: string | null;
  className: string;
  section: "PRESCOLAIRE" | "ELEMENTAIRE" | "COLLEGE" | "LYCEE";
  tierCode: string;
  registrationDate: Date | null;
  observations: string | null;
  payments: ParsedExcelPeriodPayment[];
  computedTotal: number;
  rowWarnings: string[];
}

export interface ParseImportPreview {
  totalRowsRead: number;
  validStudents: ParsedExcelStudentRow[];
  skippedRows: { rowIndex: number; reason: string }[];
  duplicateReceiptWarnings: { receiptNumber: string; rows: number[] }[];
  totalAmountDetected: number;
  warningsCount: number;
}

/**
 * Parse RFC-4180 CSV en gérant les guillemets, virgules internes et séparateur ';' ou ','.
 */
export function parseCsvMatrix(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, "");
  const firstLine = cleanText.split(/\r?\n/, 1)[0] || "";
  // Détecter si le CSV utilise ';' (Excel français) ou ','
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows;
}

function normalizeHeaderKey(h: unknown): string {
  return String(h ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export async function parseDakarEduSpreadsheet(
  buffer: Buffer,
  fileName: string,
  expectedSchoolYearStart = 2026
): Promise<ParseImportPreview> {
  let matrix: unknown[][] = [];

  if (fileName.toLowerCase().endsWith(".csv") || fileName.toLowerCase().endsWith(".txt")) {
    const utf8 = buffer.toString("utf8");
    // Fallback Windows-1252 / Latin-1 si caractères invalides détectés
    const text = utf8.includes("\uFFFD") ? buffer.toString("latin1") : utf8;
    matrix = parseCsvMatrix(text);
  } else {
    const workbook = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await workbook.xlsx.load(buffer as any);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error("Le classeur Excel ne contient aucune feuille.");
    }
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      matrix.push(
        values.map((v) => {
          if (v && typeof v === "object" && "result" in v) {
            return (v as { result: unknown }).result;
          }
          if (v && typeof v === "object" && "text" in v) {
            return (v as { text: unknown }).text;
          }
          return v;
        })
      );
    });
  }

  if (matrix.length < 2) {
    throw new Error("Le fichier est vide ou ne contient pas de lignes de données.");
  }

  // Trouver la ligne d'en-tête (contenant Prénoms et NOMS)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(5, matrix.length); i++) {
    const joined = matrix[i].map(normalizeHeaderKey).join("|");
    if (joined.includes("prenoms") && joined.includes("noms")) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = matrix[headerRowIdx].map(normalizeHeaderKey);
  const findCol = (predicate: (h: string) => boolean): number =>
    headers.findIndex(predicate);

  const colOrdre = findCol((h) => h === "ordre");
  const colMois = findCol((h) => h === "mois");
  const colCasSociaux = findCol((h) => h.includes("cas soc"));
  const colRecu = findCol((h) => h.includes("recu"));
  const colDates = findCol((h) => h === "dates");
  const colPrenoms = findCol((h) => h.includes("prenom"));
  const colNoms = findCol((h) => h === "noms" || h === "nom");
  const colDN = findCol((h) => h === "dn" || h.includes("naissance"));
  const colLN = findCol((h) => h === "ln" || h.includes("lieu"));
  const colClasses = findCol((h) => h.startsWith("class"));
  const colSection = findCol((h) => h === "section");
  const colVacances = findCol((h) => h.includes("vacances"));
  const colFraisGen = findCol((h) => h.includes("frais generaux"));
  const colTotal = findCol((h) => h === "total");
  const colObs = findCol((h) => h.startsWith("observation"));

  if (colPrenoms === -1 || colNoms === -1) {
    throw new Error(
      "En-têtes invalides : les colonnes 'Prénoms' et 'NOMS' sont introuvables."
    );
  }

  const monthColumnMap: { periodCode: string; amountCol: number; dateCol: number }[] = [];
  for (const period of TEN_MONTH_PERIODS) {
    const targetPrefix =
      period.periodCode === "2026-07"
        ? "juillet"
        : normalizeHeaderKey(period.excelHeader);
    const idx = findCol((h) =>
      period.periodCode === "2026-07" ? h.startsWith("juillet") : h === targetPrefix
    );
    if (idx !== -1) {
      const nextH = headers[idx + 1] ?? "";
      const dateCol = nextH.startsWith("date") ? idx + 1 : -1;
      monthColumnMap.push({ periodCode: period.periodCode, amountCol: idx, dateCol });
    }
  }

  const validStudents: ParsedExcelStudentRow[] = [];
  const skippedRows: { rowIndex: number; reason: string }[] = [];
  const receiptTracker = new Map<string, number[]>();
  let totalAmountDetected = 0;
  let warningsCount = 0;

  for (let i = headerRowIdx + 1; i < matrix.length; i++) {
    const row = matrix[i];
    const excelLineNumber = i + 1;
    const firstName = String(row[colPrenoms] ?? "").trim().replace(/\s+/g, " ");
    const lastName = String(row[colNoms] ?? "").trim().replace(/\s+/g, " ");

    // Ignorer les lignes de total ou lignes vides (ex: "FIN 02 DEC 10H")
    if (!firstName && !lastName) {
      const nonEmpty = row.some((c) => String(c ?? "").trim() !== "");
      if (nonEmpty) {
        skippedRows.push({
          rowIndex: excelLineNumber,
          reason: "Ligne de synthèse ou ligne sans nom d'élève ignorée.",
        });
      }
      continue;
    }

    const rowWarnings: string[] = [];

    const rawOrdre = colOrdre !== -1 ? Number(String(row[colOrdre] ?? "").trim()) : NaN;
    const orderNumber = Number.isFinite(rawOrdre) && rawOrdre > 0 ? Math.round(rawOrdre) : null;

    const entryMonthLabel =
      colMois !== -1 && String(row[colMois] ?? "").trim()
        ? String(row[colMois]).trim()
        : null;

    const socialRaw =
      colCasSociaux !== -1 && String(row[colCasSociaux] ?? "").trim()
        ? String(row[colCasSociaux]).trim()
        : null;
    const socialParsed = parseSocialCaseCell(socialRaw);

    const legacyReceiptRaw =
      colRecu !== -1 && String(row[colRecu] ?? "").trim()
        ? String(row[colRecu]).trim()
        : null;

    if (legacyReceiptRaw) {
      const tokens = legacyReceiptRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const t of tokens) {
        const list = receiptTracker.get(t) ?? [];
        list.push(excelLineNumber);
        receiptTracker.set(t, list);
      }
    }

    const legacyDatesRaw =
      colDates !== -1 && String(row[colDates] ?? "").trim()
        ? String(row[colDates]).trim()
        : null;

    const regDateParsed = parseFlexibleDate(legacyDatesRaw, {
      expectedSchoolYearStart,
    });
    if (regDateParsed.warning) rowWarnings.push(regDateParsed.warning);

    const dnParsed =
      colDN !== -1
        ? parseFlexibleDate(row[colDN], { isBirthDate: true })
        : { date: null };
    if (dnParsed.warning) rowWarnings.push(dnParsed.warning);

    const birthPlace =
      colLN !== -1 && String(row[colLN] ?? "").trim()
        ? String(row[colLN]).trim()
        : null;

    const rawClass = colClasses !== -1 ? String(row[colClasses] ?? "").trim() : "";
    const normalizedClass = normalizeClassName(rawClass);
    const rawSection = colSection !== -1 ? String(row[colSection] ?? "").trim() : "";
    if (!rawSection) {
      rowWarnings.push(
        `Section manquante complétée automatiquement (${normalizedClass.section}).`
      );
    }

    const payments: ParsedExcelPeriodPayment[] = [];
    let rowComputedTotal = 0;

    // Cours de vacances
    if (colVacances !== -1) {
      const vacAmt = parseCellAmount(row[colVacances]);
      if (vacAmt.warning) rowWarnings.push(`Vacances : ${vacAmt.warning}`);
      const vacDateCol = (headers[colVacances + 1] ?? "").startsWith("date")
        ? colVacances + 1
        : -1;
      const vacDate =
        vacDateCol !== -1
          ? parseFlexibleDate(row[vacDateCol], { expectedSchoolYearStart })
          : { date: null };
      if (vacDate.warning) rowWarnings.push(`Date vacances : ${vacDate.warning}`);

      if (vacAmt.amount > 0) {
        payments.push({
          category: "COURS_VACANCES",
          periodCode: "VACANCES",
          amount: vacAmt.amount,
          isExempt: false,
          date: vacDate.date ?? regDateParsed.date,
          displayDateNote: vacDate.note,
        });
      }
    }

    // Frais généraux
    if (colFraisGen !== -1) {
      const fgAmt = parseCellAmount(row[colFraisGen]);
      if (fgAmt.warning) rowWarnings.push(`Frais Généraux : ${fgAmt.warning}`);
      const fgDateCol = (headers[colFraisGen + 1] ?? "").startsWith("date")
        ? colFraisGen + 1
        : -1;
      const fgDate =
        fgDateCol !== -1
          ? parseFlexibleDate(row[fgDateCol], { expectedSchoolYearStart })
          : { date: null };
      if (fgDate.warning) rowWarnings.push(`Date Frais Généraux : ${fgDate.warning}`);

      if (fgAmt.amount > 0 || fgAmt.isExempt) {
        payments.push({
          category: "FRAIS_GENERAUX",
          periodCode: "FRAIS_GEN",
          amount: fgAmt.amount,
          isExempt: fgAmt.isExempt,
          date: fgDate.date ?? regDateParsed.date,
          displayDateNote: fgDate.note,
        });
        rowComputedTotal += fgAmt.amount;
      }
    }

    // 10 mois de scolarité
    for (const mCol of monthColumnMap) {
      const amtRes = parseCellAmount(row[mCol.amountCol]);
      if (amtRes.warning) rowWarnings.push(`${mCol.periodCode} : ${amtRes.warning}`);
      const dRes =
        mCol.dateCol !== -1
          ? parseFlexibleDate(row[mCol.dateCol], { expectedSchoolYearStart })
          : { date: null };
      if (dRes.warning) rowWarnings.push(`Date ${mCol.periodCode} : ${dRes.warning}`);

      if (amtRes.amount > 0 || amtRes.isExempt) {
        payments.push({
          category: "SCOLARITE",
          periodCode: mCol.periodCode,
          amount: amtRes.amount,
          isExempt: amtRes.isExempt,
          date: dRes.date ?? regDateParsed.date,
          displayDateNote: dRes.note,
        });
        rowComputedTotal += amtRes.amount;
      }
    }

    // Vérification écart avec la colonne TOTAL d'origine
    if (colTotal !== -1) {
      const rawTotal = String(row[colTotal] ?? "").trim();
      if (rawTotal) {
        if (rawTotal.toUpperCase() === "NAN") {
          rowWarnings.push("TOTAL Excel était 'NaN' (corrigé automatiquement).");
        } else {
          const parsedTotal = parseCellAmount(rawTotal);
          if (parsedTotal.warning || (parsedTotal.amount > 0 && parsedTotal.amount !== rowComputedTotal)) {
            rowWarnings.push(
              `TOTAL Excel (${rawTotal}) différent de la somme réelle (${rowComputedTotal} F CFA).`
            );
          }
        }
      }
    }

    // Rassembler Observations + éventuelles colonnes supplémentaires débordées (ex: ligne 172)
    const obsParts: string[] = [];
    if (colObs !== -1) {
      for (let c = colObs; c < row.length; c++) {
        const val = String(row[c] ?? "").trim();
        if (val) obsParts.push(val);
      }
    }
    const observations = obsParts.length > 0 ? obsParts.join(" | ") : null;

    warningsCount += rowWarnings.length;
    totalAmountDetected += rowComputedTotal;

    validStudents.push({
      rowIndex: excelLineNumber,
      orderNumber,
      entryMonthLabel,
      socialCaseRaw: socialParsed.label,
      isSocialCase: socialParsed.isSocialCase,
      customRegistrationFee: socialParsed.customRegistrationFee,
      customMonthlyTuition: socialParsed.customMonthlyTuition,
      isFreeTuition: socialParsed.isFreeTuition,
      legacyReceiptRaw,
      legacyDatesRaw,
      firstName,
      lastName,
      birthDate: dnParsed.date,
      birthPlace,
      className: normalizedClass.name,
      section: normalizedClass.section,
      tierCode: normalizedClass.tierCode,
      registrationDate: regDateParsed.date,
      observations,
      payments,
      computedTotal: rowComputedTotal,
      rowWarnings,
    });
  }

  const duplicateReceiptWarnings = Array.from(receiptTracker.entries())
    .filter(([, rows]) => rows.length > 1)
    .map(([receiptNumber, rows]) => ({ receiptNumber, rows }));

  return {
    totalRowsRead: matrix.length - headerRowIdx - 1,
    validStudents,
    skippedRows,
    duplicateReceiptWarnings,
    totalAmountDetected,
    warningsCount,
  };
}

export async function commitDakarEduImport(
  preview: ParseImportPreview,
  options: {
    schoolYearId: string;
    importedByUserId: string;
    replaceExistingEnrollments?: boolean;
  }
) {
  return prisma.$transaction(
    async (tx) => {
      const schoolYear = await tx.schoolYear.findUniqueOrThrow({
        where: { id: options.schoolYearId },
      });

      if (options.replaceExistingEnrollments) {
        await tx.receipt.deleteMany({
          where: { enrollment: { schoolYearId: schoolYear.id } },
        });
        await tx.payment.deleteMany({
          where: { schoolYearId: schoolYear.id },
        });
        await tx.enrollment.deleteMany({
          where: { schoolYearId: schoolYear.id },
        });
        // Supprimer les élèves orphelins sans inscription restante
        await tx.student.deleteMany({
          where: { enrollments: { none: {} } },
        });
      }

      // S'assurer que tous les FeeTiers et ClassRooms existent
      const tierByCode = new Map<
        string,
        { id: string; registrationFee: number; monthlyTuition: number; vacationCourseFee: number }
      >();
      for (const def of DEFAULT_FEE_TIERS) {
        const tier = await tx.feeTier.upsert({
          where: {
            schoolYearId_code: { schoolYearId: schoolYear.id, code: def.code },
          },
          update: {},
          create: {
            schoolYearId: schoolYear.id,
            code: def.code,
            label: def.label,
            section: def.section,
            registrationFee: def.registrationFee,
            monthlyTuition: def.monthlyTuition,
            vacationCourseFee: def.vacationCourseFee,
            uniformFee: def.uniformFee,
          },
        });
        tierByCode.set(def.code, {
          id: tier.id,
          registrationFee: tier.registrationFee,
          monthlyTuition: tier.monthlyTuition,
          vacationCourseFee: tier.vacationCourseFee,
        });
      }

      const classMap = new Map<string, string>();
      const existingClasses = await tx.classRoom.findMany({
        where: { schoolYearId: schoolYear.id },
      });
      for (const c of existingClasses) classMap.set(c.name, c.id);

      const maxOrderRow = await tx.enrollment.aggregate({
        where: { schoolYearId: schoolYear.id },
        _max: { orderNumber: true },
      });
      let nextOrder = (maxOrderRow._max.orderNumber ?? 0) + 1;

      const existingStudentCount = await tx.student.count();
      let matriculeCounter = existingStudentCount + 1;

      let importedCount = 0;
      let totalImportedPayments = 0;

      for (const item of preview.validStudents) {
        let classId = classMap.get(item.className);
        const tier = tierByCode.get(item.tierCode) ?? tierByCode.get("LYCEE_2NDE")!;

        if (!classId) {
          const defCls = DEFAULT_CLASSROOMS.find((d) => d.name === item.className);
          const createdCls = await tx.classRoom.create({
            data: {
              schoolYearId: schoolYear.id,
              feeTierId: tier.id,
              name: item.className,
              section: item.section,
              sortOrder: defCls?.sortOrder ?? 99,
            },
          });
          classId = createdCls.id;
          classMap.set(item.className, classId);
        }

        // Même élève = même prénom, même nom, même date de naissance (ou aucune) ET déjà inscrit
        // dans la même classe cette année (réimport). Deux homonymes de classes différentes
        // restent deux élèves distincts.
        const existingStudent = await tx.student.findFirst({
          where: {
            firstName: { equals: item.firstName, mode: "insensitive" },
            lastName: { equals: item.lastName, mode: "insensitive" },
            birthDate: item.birthDate ?? null,
            enrollments: { some: { schoolYearId: schoolYear.id, classRoomId: classId } },
          },
        });

        const student =
          existingStudent ??
          (await tx.student.create({
            data: {
              matricule: `EDU-${schoolYear.startYear}-${String(matriculeCounter++).padStart(4, "0")}`,
              firstName: item.firstName,
              lastName: item.lastName,
              birthDate: item.birthDate,
              birthPlace: item.birthPlace,
            },
          }));

        const orderNum = item.orderNumber ?? nextOrder++;
        if (item.orderNumber && item.orderNumber >= nextOrder) {
          nextOrder = item.orderNumber + 1;
        }

        // Inférer tarif réduit si un élève n'a pas de cas social explicite mais paie un montant inférieur régulier
        const fgPayment = item.payments.find((p) => p.periodCode === "FRAIS_GEN");
        const regFeeExpected =
          item.customRegistrationFee ??
          (item.isFreeTuition ? 0 : tier.registrationFee);
        const tuitionExpected =
          item.customMonthlyTuition ??
          (item.isFreeTuition ? 0 : tier.monthlyTuition);
        const hasVacation = item.payments.some((p) => p.category === "COURS_VACANCES");

        const existingEnrollment = await tx.enrollment.findUnique({
          where: {
            schoolYearId_studentId: {
              schoolYearId: schoolYear.id,
              studentId: student.id,
            },
          },
        });

        if (existingEnrollment) {
          continue; // Éviter les doublons lors d'un import incrémental
        }

        const enrollment = await tx.enrollment.create({
          data: {
            schoolYearId: schoolYear.id,
            studentId: student.id,
            classRoomId: classId,
            orderNumber: orderNum,
            entryMonthLabel: item.entryMonthLabel,
            registrationDate: item.registrationDate,
            isSocialCase: item.isSocialCase,
            socialCaseLabel: item.socialCaseRaw,
            customRegistrationFee: item.customRegistrationFee,
            customMonthlyTuition: item.customMonthlyTuition,
            isFreeTuition: item.isFreeTuition,
            transportZone: "AUCUN",
            transportMonthlyFee: 0,
            legacyReceiptRaw: item.legacyReceiptRaw,
            legacyDatesRaw: item.legacyDatesRaw,
            observations: item.observations,
            status: "ACTIF",
          },
        });

        const scheduleInputs = buildInitialSchedulesData({
          enrollmentId: enrollment.id,
          registrationFee: fgPayment && fgPayment.isExempt ? 0 : regFeeExpected,
          monthlyTuition: tuitionExpected,
          vacationCourseFee:
            item.payments.find((p) => p.category === "COURS_VACANCES")?.amount ??
            tier.vacationCourseFee,
          includeVacationCourse: hasVacation,
          isFreeTuition: item.isFreeTuition,
          transportMonthlyFee: 0,
        });

        await tx.feeSchedule.createMany({ data: scheduleInputs });

        const schedules = await tx.feeSchedule.findMany({
          where: { enrollmentId: enrollment.id },
        });

        // Créer une écriture Payment REPRISE_EXCEL si des montants ont été payés
        const paidItems = item.payments.filter((p) => p.amount > 0);
        const exemptItems = item.payments.filter((p) => p.isExempt && p.amount === 0);

        for (const ex of exemptItems) {
          const sched = schedules.find(
            (s) => s.category === ex.category && s.periodCode === ex.periodCode
          );
          if (sched) {
            await tx.feeSchedule.update({
              where: { id: sched.id },
              data: {
                expectedAmount: 0,
                status: "EXONERE",
                lastPaymentDate: ex.date,
              },
            });
          }
        }

        if (paidItems.length > 0) {
          const rowTotal = paidItems.reduce((s, p) => s + p.amount, 0);
          const payment = await tx.payment.create({
            data: {
              schoolYearId: schoolYear.id,
              cashierId: options.importedByUserId,
              totalAmount: rowTotal,
              paymentMethod: "REPRISE_EXCEL",
              externalRef: item.legacyReceiptRaw,
              paymentDate: item.registrationDate ?? new Date(),
              notes: "Import historique depuis fiche Excel",
              status: "VALIDE",
            },
          });

          for (const p of paidItems) {
            const sched = schedules.find(
              (s) => s.category === p.category && s.periodCode === p.periodCode
            );
            if (!sched) continue;

            // Si le parent a payé plus que le tarif par défaut (ex: ajustement manuel), relever expectedAmount pour cohérence
            const finalExpected = Math.max(sched.expectedAmount, p.amount);
            const newStatus = computeFeeStatus(finalExpected, p.amount);

            await tx.paymentAllocation.create({
              data: {
                paymentId: payment.id,
                feeScheduleId: sched.id,
                amount: p.amount,
                effectiveDate: p.date ?? item.registrationDate ?? new Date(),
              },
            });

            await tx.feeSchedule.update({
              where: { id: sched.id },
              data: {
                expectedAmount: finalExpected,
                paidAmount: p.amount,
                status: newStatus,
                lastPaymentDate: p.date,
                displayDateNote: p.displayDateNote || null,
              },
            });
          }

          totalImportedPayments += rowTotal;
        }

        importedCount++;
      }

      await tx.auditLog.create({
        data: {
          userId: options.importedByUserId,
          action: "EXCEL_IMPORTED",
          entityType: "SchoolYear",
          entityId: schoolYear.id,
          details: {
            importedCount,
            totalImportedPayments,
            replaceExistingEnrollments: Boolean(options.replaceExistingEnrollments),
          } as Prisma.InputJsonValue,
        },
      });

      return {
        importedCount,
        totalImportedPayments,
      };
    },
    { timeout: 60000 }
  );
}
