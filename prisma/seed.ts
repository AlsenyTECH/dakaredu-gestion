import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_CLASSROOMS,
  DEFAULT_FEE_TIERS,
} from "../src/lib/domain/constants";
import {
  buildInitialSchedulesData,
  recordPaymentWithSeparatedReceipts,
} from "../src/lib/domain/accounting";

const prisma = new PrismaClient();

async function main() {
  console.log("Initialisation de la base DakarEDU Gestion...");

  const adminInitPassword =
    process.env.ADMIN_INIT_PASSWORD || "DakarEDU#2026!";

  const usersToSeed = [
    {
      email: "direction@dakaredu.sn",
      name: "Direction DakarEDU",
      role: "ADMIN" as const,
      password: adminInitPassword,
    },
    {
      email: "comptabilite@dakaredu.sn",
      name: "Service Comptabilité",
      role: "COMPTABLE" as const,
      password: process.env.COMPTA_INIT_PASSWORD || "Compta#2026!",
    },
    {
      email: "secretariat@dakaredu.sn",
      name: "Secrétariat Pédagogique",
      role: "SECRETARIAT" as const,
      password: process.env.SECRETARIAT_INIT_PASSWORD || "Secretaire#2026!",
    },
  ];

  for (const u of usersToSeed) {
    const existing = await prisma.user.findUnique({
      where: { email: u.email },
    });
    if (!existing) {
      const passwordHash = await bcrypt.hash(u.password, 12);
      await prisma.user.create({
        data: {
          email: u.email,
          name: u.name,
          role: u.role,
          passwordHash,
          isActive: true,
        },
      });
    }
  }

  const schoolYear = await prisma.schoolYear.upsert({
    where: { label: "2026-2027" },
    update: {},
    create: {
      label: "2026-2027",
      startYear: 2026,
      endYear: 2027,
      julyColumnLabel: "Juillet 2027",
      isActive: true,
    },
  });

  const tierMap = new Map<string, string>();
  for (const t of DEFAULT_FEE_TIERS) {
    const tier = await prisma.feeTier.upsert({
      where: {
        schoolYearId_code: {
          schoolYearId: schoolYear.id,
          code: t.code,
        },
      },
      update: {},
      create: {
        schoolYearId: schoolYear.id,
        code: t.code,
        label: t.label,
        section: t.section,
        registrationFee: t.registrationFee,
        monthlyTuition: t.monthlyTuition,
        vacationCourseFee: t.vacationCourseFee,
        uniformFee: t.uniformFee,
      },
    });
    tierMap.set(t.code, tier.id);
  }

  const classMap = new Map<
    string,
    { id: string; registrationFee: number; monthlyTuition: number; vacationCourseFee: number }
  >();
  for (const c of DEFAULT_CLASSROOMS) {
    const feeTierId = tierMap.get(c.tierCode)!;
    const tierDef = DEFAULT_FEE_TIERS.find((t) => t.code === c.tierCode)!;
    const cls = await prisma.classRoom.upsert({
      where: {
        schoolYearId_name: {
          schoolYearId: schoolYear.id,
          name: c.name,
        },
      },
      update: {},
      create: {
        schoolYearId: schoolYear.id,
        feeTierId,
        name: c.name,
        section: c.section,
        sortOrder: c.sortOrder,
      },
    });
    classMap.set(c.name, {
      id: cls.id,
      registrationFee: tierDef.registrationFee,
      monthlyTuition: tierDef.monthlyTuition,
      vacationCourseFee: tierDef.vacationCourseFee,
    });
  }

  // Créer quelques dossiers de démonstration réalistes uniquement si la base est vide
  const existingCount = await prisma.enrollment.count({
    where: { schoolYearId: schoolYear.id },
  });

  // En production : SEED_DEMO=0 pour ne créer aucun élève fictif
  if (existingCount === 0 && process.env.SEED_DEMO !== "0") {
    const cashier = await prisma.user.findUnique({
      where: { email: "comptabilite@dakaredu.sn" },
    });

    const familyDiene = await prisma.family.create({
      data: {
        primaryContactName: "Parent DIENE",
        phone: "77 123 45 67",
        whatsappPhone: "77 123 45 67",
        address: "Point E, Dakar",
      },
    });

    const demoStudents = [
      {
        matricule: "EDU-2026-0001",
        firstName: "Jim",
        lastName: "DIENE",
        birthDate: new Date("2014-09-02T00:00:00Z"),
        birthPlace: "Dakar",
        className: "5eme",
        orderNumber: 1,
        entryMonthLabel: "D-Octobre",
        registrationDate: new Date("2026-10-06T00:00:00Z"),
        transportZone: "ZONE_1" as const,
        transportMonthlyFee: 25000,
        familyId: familyDiene.id,
        isSocialCase: false,
        socialCaseLabel: null,
        customMonthlyTuition: null,
        payPeriods: [
          { cat: "FRAIS_GENERAUX", code: "FRAIS_GEN", amount: 60000, date: "2026-10-06" },
          { cat: "SCOLARITE", code: "2026-07", amount: 45000, date: "2026-10-06" },
          { cat: "SCOLARITE", code: "2026-10", amount: 45000, date: "2026-10-06" },
          { cat: "SCOLARITE", code: "2026-11", amount: 45000, date: "2026-11-02" },
          { cat: "SCOLARITE", code: "2026-12", amount: 45000, date: "2026-12-08" },
          { cat: "TRANSPORT", code: "2026-12", amount: 25000, date: "2026-12-08" },
        ],
      },
      {
        matricule: "EDU-2026-0002",
        firstName: "Papa Sega",
        lastName: "DIENE",
        birthDate: new Date("2010-11-04T00:00:00Z"),
        birthPlace: "Dakar",
        className: "3eme",
        orderNumber: 2,
        entryMonthLabel: "D-Octobre",
        registrationDate: new Date("2026-10-06T00:00:00Z"),
        transportZone: "ZONE_1" as const,
        transportMonthlyFee: 25000,
        familyId: familyDiene.id,
        isSocialCase: false,
        socialCaseLabel: null,
        customMonthlyTuition: null,
        payPeriods: [
          { cat: "FRAIS_GENERAUX", code: "FRAIS_GEN", amount: 62500, date: "2026-10-06" },
          { cat: "SCOLARITE", code: "2026-07", amount: 50000, date: "2026-10-06" },
          { cat: "SCOLARITE", code: "2026-10", amount: 50000, date: "2026-10-06" },
          { cat: "SCOLARITE", code: "2026-11", amount: 50000, date: "2026-11-02" },
        ],
      },
      {
        matricule: "EDU-2026-0003",
        firstName: "Bassine",
        lastName: "SARR",
        birthDate: new Date("2009-12-11T00:00:00Z"),
        birthPlace: "Dakar",
        className: "Première L2",
        orderNumber: 3,
        entryMonthLabel: "A-juillet",
        registrationDate: new Date("2026-07-20T00:00:00Z"),
        transportZone: "AUCUN" as const,
        transportMonthlyFee: 0,
        familyId: null,
        isSocialCase: false,
        socialCaseLabel: null,
        customMonthlyTuition: null,
        payPeriods: [
          { cat: "FRAIS_GENERAUX", code: "FRAIS_GEN", amount: 60000, date: "2026-07-20" },
          { cat: "SCOLARITE", code: "2026-07", amount: 60000, date: "2026-07-20" },
          { cat: "SCOLARITE", code: "2026-10", amount: 60000, date: "2026-07-20" },
          { cat: "SCOLARITE", code: "2026-11", amount: 60000, date: "2026-11-02" },
        ],
      },
      {
        matricule: "EDU-2026-0004",
        firstName: "Anne Zihan",
        lastName: "KOITA",
        birthDate: new Date("2012-05-15T00:00:00Z"),
        birthPlace: "Koutiala",
        className: "Seconde S",
        orderNumber: 4,
        entryMonthLabel: "B-Aout",
        registrationDate: new Date("2026-08-28T00:00:00Z"),
        transportZone: "ZONE_2" as const,
        transportMonthlyFee: 35000,
        familyId: null,
        isSocialCase: true,
        socialCaseLabel: "45000",
        customMonthlyTuition: 45000,
        payPeriods: [
          { cat: "FRAIS_GENERAUX", code: "FRAIS_GEN", amount: 60000, date: "2026-08-28" },
          { cat: "SCOLARITE", code: "2026-07", amount: 45000, date: "2026-08-28" },
          { cat: "SCOLARITE", code: "2026-10", amount: 45000, date: "2026-11-04" },
          { cat: "SCOLARITE", code: "2026-11", amount: 45000, date: "2026-11-30" },
          { cat: "TRANSPORT", code: "2026-10", amount: 35000, date: "2026-11-04" },
          { cat: "TRANSPORT", code: "2026-11", amount: 35000, date: "2026-11-30" },
        ],
      },
      {
        matricule: "EDU-2026-0005",
        firstName: "Khady",
        lastName: "BADIANE",
        birthDate: new Date("2007-10-31T00:00:00Z"),
        birthPlace: "Dakar",
        className: "Terminale L2",
        orderNumber: 5,
        entryMonthLabel: "B-Aout",
        registrationDate: new Date("2026-08-07T00:00:00Z"),
        transportZone: "AUCUN" as const,
        transportMonthlyFee: 0,
        familyId: null,
        isSocialCase: false,
        socialCaseLabel: null,
        customMonthlyTuition: null,
        includeVacationCourse: true,
        payPeriods: [
          { cat: "COURS_VACANCES", code: "VACANCES", amount: 25000, date: "2026-08-07" },
          { cat: "FRAIS_GENERAUX", code: "FRAIS_GEN", amount: 67500, date: "2026-10-24" },
          { cat: "SCOLARITE", code: "2026-07", amount: 65000, date: "2026-10-24" },
          { cat: "SCOLARITE", code: "2026-10", amount: 65000, date: "2026-10-24" },
          { cat: "SCOLARITE", code: "2026-11", amount: 65000, date: "2026-10-24" },
          { cat: "SCOLARITE", code: "2026-12", amount: 65000, date: "2026-10-24" },
        ],
      },
    ];

    for (const demo of demoStudents) {
      const clsInfo = classMap.get(demo.className)!;
      const student = await prisma.student.create({
        data: {
          matricule: demo.matricule,
          firstName: demo.firstName,
          lastName: demo.lastName,
          birthDate: demo.birthDate,
          birthPlace: demo.birthPlace,
          familyId: demo.familyId,
        },
      });

      const enrollment = await prisma.enrollment.create({
        data: {
          schoolYearId: schoolYear.id,
          studentId: student.id,
          classRoomId: clsInfo.id,
          orderNumber: demo.orderNumber,
          entryMonthLabel: demo.entryMonthLabel,
          registrationDate: demo.registrationDate,
          isSocialCase: demo.isSocialCase,
          socialCaseLabel: demo.socialCaseLabel,
          customMonthlyTuition: demo.customMonthlyTuition,
          transportZone: demo.transportZone,
          transportMonthlyFee: demo.transportMonthlyFee,
          status: "ACTIF",
        },
      });

      const scheduleRows = buildInitialSchedulesData({
        enrollmentId: enrollment.id,
        registrationFee: clsInfo.registrationFee,
        monthlyTuition: demo.customMonthlyTuition ?? clsInfo.monthlyTuition,
        vacationCourseFee: clsInfo.vacationCourseFee,
        includeVacationCourse: demo.includeVacationCourse,
        transportMonthlyFee: demo.transportMonthlyFee,
      });

      await prisma.feeSchedule.createMany({ data: scheduleRows });

      const schedules = await prisma.feeSchedule.findMany({
        where: { enrollmentId: enrollment.id },
      });

      // Regrouper les paiements de démo par date pour émettre de vrais reçus séparés Scolarité / Transport
      const byDate = new Map<string, typeof demo.payPeriods>();
      for (const p of demo.payPeriods) {
        const list = byDate.get(p.date) ?? [];
        list.push(p);
        byDate.set(p.date, list);
      }

      if (cashier) {
        for (const [dateStr, items] of byDate.entries()) {
          const allocations = items
            .map((item) => {
              const found = schedules.find(
                (s) => s.category === item.cat && s.periodCode === item.code
              );
              return found ? { feeScheduleId: found.id, amount: item.amount } : null;
            })
            .filter((x): x is { feeScheduleId: string; amount: number } => x !== null);

          if (allocations.length > 0) {
            await prisma.$transaction((tx) =>
              recordPaymentWithSeparatedReceipts(tx, {
                schoolYearId: schoolYear.id,
                cashierId: cashier.id,
                cashierName: cashier.name,
                paymentMethod: "ESPECES",
                paymentDate: new Date(`${dateStr}T10:00:00Z`),
                allocations,
              })
            );
          }
        }
      }
    }
  }

  console.log("Base DakarEDU Gestion initialisée avec succès.");
}

main()
  .catch((err) => {
    console.error("Erreur lors du seed :", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
