import { execSync } from "node:child_process";
/** Her test çalıştırmasında boş ve güncel şemalı ayrı bir test veritabanı (gerçek veri yok). */
export default function setup() {
  // TEST_DATABASE_URL=postgresql://… verilirse aynı testler PostgreSQL üzerinde çalışır (üretim veritabanı provası)
  const url = process.env.TEST_DATABASE_URL ?? "file:./test.db";
  const schema = url.startsWith("postgres") ? " --schema prisma/postgres/schema.prisma" : "";
  execSync(`npx prisma db push --force-reset --skip-generate${schema}`, { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
}
