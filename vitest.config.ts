import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "file:./test.db", SESSION_SECRET: "test-secret", UNIVERSITY_EMAIL_DOMAINS: "ogr.balikesir.edu.tr,balikesir.edu.tr" },
    fileParallelism: false,
    testTimeout: 30000,
    reporters: ["default", "json"],
    outputFile: { json: "./tests/report.json" },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/server-only-stub.ts") },
  },
});
