import { defineConfig } from "vitest/config";
import path from "node:path";

// Les tests utilisent une base dédiée, jamais la base de développement ni la production.
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dakaredu:dakaredu_dev_password@localhost:5432/dakaredu_test";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    fileParallelism: false,
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      DIRECT_URL: TEST_DATABASE_URL,
      AUTH_SECRET: "test-secret-0123456789abcdef",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
