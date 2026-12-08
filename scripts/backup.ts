/**
 * Yedekleme / geri yükleme.
 *   npm run backup                 → backups/<zaman>/ altına veritabanı + storage kopyası
 *   npm run backup -- --restore <klasör>  → seçilen yedeği geri yükler (uygulama durdurulmuş olmalı)
 * Üretimde (PostgreSQL): `pg_dump -Fc $DATABASE_URL > yedek.dump` / `pg_restore -c -d $DATABASE_URL yedek.dump` kullanılır.
 */
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dbFile = path.join(root, "prisma", (process.env.DATABASE_URL ?? "file:./dev.db").replace(/^file:\.?\/?/, ""));
const args = process.argv.slice(2);

if (args[0] === "--restore") {
  const src = path.resolve(args[1] ?? "");
  if (!existsSync(path.join(src, "db.sqlite"))) throw new Error("Geçersiz yedek klasörü");
  cpSync(path.join(src, "db.sqlite"), dbFile);
  cpSync(path.join(src, "storage"), path.join(root, "storage"), { recursive: true });
  console.log("Geri yüklendi:", src);
} else {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const out = path.join(root, "backups", stamp);
  mkdirSync(out, { recursive: true });
  cpSync(dbFile, path.join(out, "db.sqlite"));
  cpSync(path.join(root, "storage"), path.join(out, "storage"), { recursive: true });
  writeFileSync(path.join(out, "manifest.json"), JSON.stringify({ createdAt: new Date().toISOString(), db: path.basename(dbFile) }, null, 2));
  console.log("Yedek alındı:", out);
}
