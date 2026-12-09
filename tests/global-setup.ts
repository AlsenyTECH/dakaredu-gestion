import { execSync } from "node:child_process";

/** Applique le schéma à la base de test (sans effacer de données). */
export default function setup() {
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgresql://dakaredu:dakaredu_dev_password@localhost:5432/dakaredu_test";
  execSync("npx prisma db push --skip-generate", {
    stdio: "ignore",
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
}
