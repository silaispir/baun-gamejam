import { execSync } from "node:child_process";
/** Her test çalıştırmasında boş ve güncel şemalı ayrı bir test veritabanı (gerçek veri yok). */
export default function setup() {
  execSync("npx prisma db push --force-reset --skip-generate", { env: { ...process.env, DATABASE_URL: "file:./test.db" }, stdio: "ignore" });
}
