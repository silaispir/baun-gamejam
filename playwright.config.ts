import { defineConfig, devices } from "@playwright/test";

/**
 * Uçtan uca (tarayıcı) testleri. Üretim derlemesine karşı, demo verisinden bağımsız AYRI bir veritabanıyla
 * (prisma/e2e.db, her çalıştırmada sıfırdan sentetik seed) çalışır. Önkoşul: `npm run build`.
 * Tarayıcı indirmez; makinede kurulu Chrome kullanılır (PW_CHANNEL ile değiştirilebilir: msedge, chromium).
 */
const PORT = 3100;
// E2E_BASE_URL verilirse yerel sunucu başlatılmaz; testler o adrese karşı çalışır (ör. PostgreSQL/Render provası).
const EXTERNAL = process.env.E2E_BASE_URL;
const env = {
  DATABASE_URL: "file:./e2e.db",
  APP_URL: `http://localhost:${PORT}`,
  GAME_ORIGIN: `http://127.0.0.1:${PORT}`,
  DEMO_MODE: "1",
  SESSION_SECRET: "e2e-only-secret-0123456789abcdef0123456789abcdef",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  reporter: [["list"], ["json", { outputFile: "e2e/report.json" }]],
  use: {
    baseURL: EXTERNAL ?? `http://localhost:${PORT}`,
    channel: process.env.PW_CHANNEL ?? "chrome",
    locale: "tr-TR",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "masaustu", use: { ...devices["Desktop Chrome"], channel: process.env.PW_CHANNEL ?? "chrome" } },
  ],
  webServer: EXTERNAL ? undefined : {
    command: `npx prisma migrate deploy && npm run db:seed && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    env,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: "ignore",
  },
});
