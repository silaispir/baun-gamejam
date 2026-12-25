/**
 * Canlı ortam açılış görevi (Render): `npm run start:render` içinde migrasyondan sonra çalışır.
 *  1. Veritabanı boşsa sentetik demo verisini yükler (prisma/seed.ts).
 *  2. Değilse, kalıcı diski olmayan ortamlarda (Render ücretsiz plan) yeniden başlatmada silinen
 *     SENTETİK seed dosyalarını (seed-*.pdf transkriptler, public/demo örnek PDF) kayıtlı verilerden yeniden üretir.
 *     Kullanıcıların yüklediği dosyalar yeniden üretilemez; bu sınırlılık README'de belgelidir.
 */
import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { synthTranscriptPdf, type SynthTranscript } from "../src/server/transcript-synth";
import type { StoredTranscript } from "../src/server/transcript";
import { makeTranscript } from "./seed";

const db = new PrismaClient();
const PRIVATE_DIR = path.join(process.cwd(), "storage", "private");
const DEMO_PDF = path.join(process.cwd(), "public", "demo", "sentetik-transkript-demo-ogrenci.pdf");

function fromStored(t: StoredTranscript): SynthTranscript {
  const terms = new Map<string, SynthTranscript["terms"][number]>();
  for (const c of t.courses) {
    const title = `${c.term} Dönemi`;
    if (!terms.has(title)) terms.set(title, { title, courses: [] });
    terms.get(title)!.courses.push({ code: c.code, name: c.name, grade: c.grade, credit: c.credit, ects: c.ects, elective: c.status === "S" });
  }
  return { studentNo: t.studentNo, firstName: t.firstName, lastName: t.lastName, faculty: t.faculty, program: t.program,
    classYear: t.classYear, semester: t.semester ?? undefined, gpa: t.gpa, credits: t.credits ?? undefined, terms: [...terms.values()] };
}

/**
 * Demo etkinliklerinin ilk (elle değiştirilmemiş) teması yeni tasarımın yazı tipi ve renkleriyle yenilenir.
 * Kural aynen geçerlidir: eski sürüm durur, yenisi eklenir. Organizatör temayı bir kez bile kaydettiyse dokunulmaz.
 */
async function refreshDemoThemes() {
  const fresh = [
    { slug: "bahar-jam-2027", was: "#2540c8", data: { primaryColor: "#3a49a8", accentColor: "#c2452d", bgColor: "#e9f3f7", textColor: "#1d2347", font: "Jersey 15" } },
    { slug: "kis-kampi-2026", was: "#4f6bff", data: { font: "Jersey 15" } },
  ];
  for (const f of fresh) {
    const themes = await db.eventTheme.findMany({ where: { event: { slug: f.slug, status: { not: "ARCHIVED" } } } });
    const t = themes[0];
    if (themes.length !== 1 || !t || !t.isActive || t.primaryColor !== f.was || t.font !== "Space Grotesk") continue;
    const { id, createdAt: _createdAt, ...rest } = t;
    await db.$transaction([
      db.eventTheme.update({ where: { id }, data: { isActive: false } }),
      db.eventTheme.create({ data: { ...rest, ...f.data, version: t.version + 1, isActive: true } }),
    ]);
    console.log(`[boot] ${f.slug}: demo teması v${t.version + 1} olarak yenilendi.`);
  }
}

async function main() {
  if ((await db.user.count()) === 0) {
    console.log("[boot] Veritabanı boş — sentetik demo verisi yükleniyor…");
    const r = spawnSync("npx", ["tsx", "prisma/seed.ts"], { stdio: "inherit", shell: true });
    if (r.status !== 0) throw new Error("seed başarısız");
    return;
  }
  await refreshDemoThemes();
  mkdirSync(PRIVATE_DIR, { recursive: true });
  const files = await db.storedFile.findMany({ where: { kind: "TRANSCRIPT", storageKey: { startsWith: "seed-" } }, select: { id: true, storageKey: true } });
  let repaired = 0;
  for (const f of files) {
    if (existsSync(path.join(PRIVATE_DIR, f.storageKey))) continue;
    const app = await db.application.findFirst({ where: { transcriptId: f.id }, select: { transcriptData: true } });
    if (!app?.transcriptData) continue;
    const pdf = await synthTranscriptPdf(fromStored(JSON.parse(app.transcriptData) as StoredTranscript));
    writeFileSync(path.join(PRIVATE_DIR, f.storageKey), pdf);
    await db.storedFile.update({ where: { id: f.id }, data: { size: pdf.length, sha256: createHash("sha256").update(pdf).digest("hex") } });
    repaired++;
  }
  if (!existsSync(DEMO_PDF)) {
    mkdirSync(path.dirname(DEMO_PDF), { recursive: true });
    writeFileSync(DEMO_PDF, await synthTranscriptPdf(makeTranscript({ studentNo: "202299999", name: "Demo Öğrenci", year: 3, dep: "Bilgisayar Mühendisliği", cat: "PROGRAMMER" }, "Mühendislik Fakültesi", 0.85, 3.2)));
  }
  console.log(`[boot] Veri mevcut; ${repaired}/${files.length} sentetik transkript dosyası yeniden üretildi.`);
}

main().catch((e) => { console.error("[boot]", e); process.exit(1); }).finally(() => db.$disconnect());
