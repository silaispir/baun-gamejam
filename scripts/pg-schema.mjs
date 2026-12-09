#!/usr/bin/env node
/**
 * prisma/schema.prisma (SQLite, geliştirme) → prisma/postgres/schema.prisma (PostgreSQL, üretim/Render).
 * Tek kaynak şema korunur; yalnızca veri kaynağı satırı değişir. Şema her değiştiğinde:
 *   npm run db:pg-schema   ve gerekirse yeni bir PostgreSQL migrasyonu üretin (README › Canlıya alma).
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const src = readFileSync("prisma/schema.prisma", "utf8");
const out = src.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
if (out === src) throw new Error("sqlite veri kaynağı bulunamadı");
mkdirSync("prisma/postgres", { recursive: true });
writeFileSync("prisma/postgres/schema.prisma", "// OTOMATİK ÜRETİLDİ — scripts/pg-schema.mjs. Elle düzenlemeyin; prisma/schema.prisma'yı değiştirin.\n" + out);
console.log("prisma/postgres/schema.prisma yazıldı");
