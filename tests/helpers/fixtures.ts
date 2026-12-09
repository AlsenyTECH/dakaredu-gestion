import { prisma } from "@/lib/prisma";
import { buildInitialSchedulesData } from "@/lib/domain/accounting";

let counter = 0;

export async function getTestSchoolYear() {
  return prisma.schoolYear.upsert({
    where: { label: "2026-2027" },
    update: {},
    create: { label: "2026-2027", startYear: 2026, endYear: 2027, isActive: true },
  });
}

export async function getTestUser() {
  return prisma.user.upsert({
    where: { username: "caisse-test" },
    update: {},
    create: { username: "caisse-test", name: "Caisse Test", passwordHash: "x", mustChangePassword: false },
  });
}

/** Élève de 5eme : frais généraux 60 000, mensualité 45 000, transport 30 000 d'octobre à juin. */
export async function createTestEnrollment(opts: { transportMonthlyFee?: number; lastName?: string } = {}) {
  const sy = await getTestSchoolYear();
  const tier = await prisma.feeTier.upsert({
    where: { schoolYearId_code: { schoolYearId: sy.id, code: "COLLEGE_6_5" } },
    update: {},
    create: {
      schoolYearId: sy.id,
      code: "COLLEGE_6_5",
      label: "Collège",
      section: "COLLEGE",
      registrationFee: 60000,
      monthlyTuition: 45000,
    },
  });
  const classRoom = await prisma.classRoom.upsert({
    where: { schoolYearId_name: { schoolYearId: sy.id, name: "5eme" } },
    update: {},
    create: { schoolYearId: sy.id, feeTierId: tier.id, name: "5eme", section: "COLLEGE" },
  });
  counter += 1;
  const student = await prisma.student.create({
    data: {
      matricule: `T-${Date.now()}-${counter}`,
      firstName: "Jim",
      lastName: opts.lastName ?? `DIENE${counter}`,
      birthPlace: "Dakar",
      birthDate: new Date("2014-09-02T00:00:00Z"),
    },
  });
  const transportMonthlyFee = opts.transportMonthlyFee ?? 30000;
  const enrollment = await prisma.enrollment.create({
    data: {
      schoolYearId: sy.id,
      studentId: student.id,
      classRoomId: classRoom.id,
      transportMonthlyFee,
      transportZone: transportMonthlyFee > 0 ? "PERSONNALISE" : "AUCUN",
    },
  });
  await prisma.feeSchedule.createMany({
    data: buildInitialSchedulesData({
      enrollmentId: enrollment.id,
      registrationFee: 60000,
      monthlyTuition: 45000,
      vacationCourseFee: 25000,
      transportMonthlyFee,
    }),
  });
  const schedules = await prisma.feeSchedule.findMany({ where: { enrollmentId: enrollment.id } });
  const find = (category: string, periodCode: string) =>
    schedules.find((s) => s.category === category && s.periodCode === periodCode)!;
  return { schoolYear: sy, enrollment, student, schedules, find };
}
