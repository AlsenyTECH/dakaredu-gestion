/**
 * Initialisation de la base :
 * - année scolaire 2026-2027, barèmes et classes ;
 * - premier compte « lom » (M. Lom), mot de passe provisoire à changer à la première connexion ;
 * - optionnel : reprise de la fiche Excel réelle (SEED_FICHE=chemin/vers/fiche.xlsx).
 *
 * Le mot de passe provisoire vient de LOM_INIT_PASSWORD ; à défaut, il est tiré au hasard et affiché une fois.
 * Aucun élève fictif n'est créé.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_CLASSROOMS, DEFAULT_FEE_TIERS } from "../src/lib/domain/constants";
import { PASSWORD_MIN_LENGTH } from "../src/lib/auth/password-policy";

const prisma = new PrismaClient();

function randomPassword() {
  // 15 caractères lisibles (sans 0/O, 1/l/I)
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(15);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

async function main() {
  const schoolYear = await prisma.schoolYear.upsert({
    where: { label: "2026-2027" },
    update: { isActive: true },
    create: { label: "2026-2027", startYear: 2026, endYear: 2027, julyColumnLabel: "Juillet 2027", isActive: true },
  });

  const tierIds = new Map<string, string>();
  for (const t of DEFAULT_FEE_TIERS) {
    const tier = await prisma.feeTier.upsert({
      where: { schoolYearId_code: { schoolYearId: schoolYear.id, code: t.code } },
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
    tierIds.set(t.code, tier.id);
  }

  for (const c of DEFAULT_CLASSROOMS) {
    await prisma.classRoom.upsert({
      where: { schoolYearId_name: { schoolYearId: schoolYear.id, name: c.name } },
      update: {},
      create: {
        schoolYearId: schoolYear.id,
        feeTierId: tierIds.get(c.tierCode)!,
        name: c.name,
        section: c.section,
        sortOrder: c.sortOrder,
      },
    });
  }

  if ((await prisma.user.count()) === 0) {
    const password = process.env.LOM_INIT_PASSWORD || randomPassword();
    if (password.length < PASSWORD_MIN_LENGTH) {
      throw new Error(`LOM_INIT_PASSWORD doit faire au moins ${PASSWORD_MIN_LENGTH} caractères.`);
    }
    await prisma.user.create({
      data: {
        username: "lom",
        name: "M. Lom",
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: true,
      },
    });
    console.log("Compte créé : identifiant « lom ».");
    if (!process.env.LOM_INIT_PASSWORD) {
      console.log(`Mot de passe provisoire (affiché une seule fois) : ${password}`);
    }
  }

  const fiche = process.env.SEED_FICHE;
  if (fiche) {
    const already = await prisma.enrollment.count({ where: { schoolYearId: schoolYear.id } });
    if (already > 0) {
      console.log(`Fiche non reprise : ${already} élèves déjà présents.`);
    } else {
      const { parseDakarEduSpreadsheet, commitDakarEduImport } = await import("../src/lib/excel/import-dakaredu");
      const user = await prisma.user.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
      const preview = await parseDakarEduSpreadsheet(fs.readFileSync(fiche), fiche, schoolYear.startYear);
      const result = await commitDakarEduImport(preview, {
        schoolYearId: schoolYear.id,
        importedByUserId: user.id,
      });
      console.log(`Fiche reprise : ${result.importedCount} élèves.`);
    }
  }

  console.log("Base initialisée.");
}

main()
  .catch((err) => {
    console.error("Erreur lors de l'initialisation :", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
