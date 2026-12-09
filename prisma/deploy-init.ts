/**
 * Initialisation de la base au déploiement (exécutée par la construction Netlify).
 *
 * Si la base ne contient encore aucun compte et qu'un fichier de reprise est fourni
 * (INITIAL_DATA_FILE, par défaut prisma/private/initial-data.sql, jamais versionné),
 * ses données sont chargées une seule fois. Une base déjà remplie n'est jamais touchée.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const file = process.env.INITIAL_DATA_FILE || "prisma/private/initial-data.sql";
  const users = await prisma.user.count();
  if (users > 0) {
    console.log("Base déjà initialisée : aucune reprise.");
    return;
  }
  if (!existsSync(file)) {
    console.log("Aucun fichier de reprise : la base sera initialisée par le seed.");
    return;
  }
  execFileSync("npx", ["prisma", "db", "execute", "--file", file, "--schema", "prisma/schema.prisma"], {
    stdio: "inherit",
  });
  console.log(`Reprise chargée : ${await prisma.student.count()} élèves.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
