#!/usr/bin/env node
/**
 * Ölçümlü performans testi (madde 25).
 * Çalışan bir üretim sunucusuna (`npm run build && npm start`) eş zamanlı istek gönderir; her uç nokta için
 * gecikme yüzdelikleri (p50/p95/p99), saniyedeki istek ve hata sayısını ölçer.
 * Panel sayfaları için demo yönetici hesabıyla bir kez tarayıcıdan giriş yapılır (Playwright), oturum çerezi kullanılır.
 *
 * Kullanım:  npm run test:perf            (varsayılan http://localhost:3000)
 *            BASE=http://localhost:3100 REQUESTS=300 CONCURRENCY=25 npm run test:perf
 * Çıktı:     docs/PERFORMANCE.md (tablo) + tests/perf-report.json (makine okunur)
 * Eşik:      herhangi bir hata ya da p95 > P95_LIMIT_MS (varsayılan 1000) ise çıkış kodu 1.
 */
import { chromium } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";

const BASE = process.env.BASE ?? "http://localhost:3000";
const REQUESTS = Number(process.env.REQUESTS ?? 200);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 20);
const P95_LIMIT = Number(process.env.P95_LIMIT_MS ?? 1000);
const ADMIN = { email: "admin@balikesir.edu.tr", password: "Demo12345!" }; // sentetik demo hesabı

async function sessionCookie() {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });
  const page = await browser.newPage();
  await page.goto(`${BASE}/giris`);
  await page.getByLabel("E-posta").fill(ADMIN.email);
  await page.getByLabel("Şifre", { exact: true }).fill(ADMIN.password);
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await page.waitForURL(/\/panel/);
  const cookies = await page.context().cookies();
  // Etkinlik kimlikleri seed'e göre değişir: panelden okunur
  const ids = await page.$$eval('a[href^="/panel/e/"]', (as) => [...new Set(as.map((a) => a.getAttribute("href").split("/")[3]))]);
  const names = await page.$$eval('a[href^="/panel/e/"]', (as) => as.map((a) => [a.getAttribute("href").split("/")[3], a.textContent]));
  await browser.close();
  const jamId = names.find(([, t]) => /Kış Kampı/.test(t))?.[0] ?? ids[0];
  return { cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; "), jamId };
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function bench(name, path, cookie) {
  const times = []; let errors = 0, bytes = 0, next = 0;
  const started = performance.now();
  async function worker() {
    while (next < REQUESTS) {
      next++;
      const t = performance.now();
      try {
        const res = await fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
        const body = await res.arrayBuffer();
        bytes += body.byteLength;
        if (res.status >= 400) errors++;
      } catch { errors++; }
      times.push(performance.now() - t);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const total = (performance.now() - started) / 1000;
  times.sort((a, b) => a - b);
  return { name, path, requests: times.length, errors, rps: +(times.length / total).toFixed(1),
    p50: +pct(times, 50).toFixed(0), p95: +pct(times, 95).toFixed(0), p99: +pct(times, 99).toFixed(0), max: +times.at(-1).toFixed(0),
    kbPerReq: +(bytes / times.length / 1024).toFixed(1) };
}

const { cookie, jamId } = await sessionCookie();
const cases = [
  ["Ana sayfa", "/", false],
  ["Oyun galerisi", "/oyunlar", false],
  ["Etkinlik sayfası", "/etkinlik/kis-kampi-2026", false],
  ["Arşiv", "/arsiv", false],
  ["Tema API (no-store)", `/api/events/${jamId}/jam-theme`, false],
  ["Panel ana sayfa", "/panel", true],
  ["Etkinlik genel bakış", `/panel/e/${jamId}`, true],
  ["Başvuru listesi (sayfalı)", `/panel/e/${jamId}/basvurular`, true],
  ["Raporlar (grafikler)", `/panel/e/${jamId}/raporlar`, true],
  ["Denetim kayıtları", "/panel/admin/denetim", true],
];

// Isınma: ilk derleme/önbellek etkisini ölçüme katmamak için
for (const [, path, auth] of cases) for (let i = 0; i < 5; i++) await fetch(BASE + path, { headers: auth ? { cookie } : {} }).then((r) => r.arrayBuffer()).catch(() => {});

const results = [];
for (const [name, path, auth] of cases) {
  const r = await bench(name, path, auth ? cookie : null);
  results.push(r);
  console.log(`${name.padEnd(28)} p50 ${String(r.p50).padStart(5)} ms  p95 ${String(r.p95).padStart(5)} ms  ${String(r.rps).padStart(6)} istek/sn  hata ${r.errors}`);
}

const env = `${os.cpus()[0]?.model ?? "?"} (${os.cpus().length} çekirdek), ${Math.round(os.totalmem() / 2 ** 30)} GB RAM, Node ${process.version}, ${os.platform()}`;
const date = new Date().toISOString().slice(0, 16).replace("T", " ");
const failed = results.filter((r) => r.errors > 0 || r.p95 > P95_LIMIT);
mkdirSync("tests", { recursive: true });
writeFileSync("tests/perf-report.json", JSON.stringify({ date, base: BASE, requests: REQUESTS, concurrency: CONCURRENCY, env, p95LimitMs: P95_LIMIT, results }, null, 2));
const md = `# Performans Testi

Otomatik olarak \`npm run test:perf\` tarafından üretilir (\`scripts/perf.mjs\`). Makine okunur çıktı: \`tests/perf-report.json\`.

- **Tarih:** ${date} (UTC)
- **Hedef:** üretim derlemesi (\`npm run build && npm start\`), SQLite, sentetik seed verisi
- **Yük:** uç nokta başına ${REQUESTS} istek, ${CONCURRENCY} eş zamanlı bağlantı (uç nokta başına 5 ısınma isteği ölçüme dahil değil)
- **Ortam:** ${env}
- **Kabul eşiği:** hata yok ve p95 ≤ ${P95_LIMIT} ms → **${failed.length ? "BAŞARISIZ: " + failed.map((f) => f.name).join(", ") : "BAŞARILI"}**

| Uç nokta | Oturum | p50 (ms) | p95 (ms) | p99 (ms) | En yüksek (ms) | İstek/sn | Hata | Boyut (KB) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
${results.map((r) => `| ${r.name} | ${cases.find((c) => c[0] === r.name)[2] ? "yönetici" : "ziyaretçi"} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.max} | ${r.rps} | ${r.errors} | ${r.kbPerReq} |`).join("\n")}

## Yorum ve uygulanan optimizasyonlar

- Liste sayfaları (başvurular, kullanıcılar, denetim, oyunlar) **sunucu tarafında sayfalanır, filtrelenir ve sıralanır**; tek istekte tüm tablo çekilmez.
- Sorgularda yalnızca gereken alanlar \`select\` ile seçilir; sık filtrelenen sütunlarda indeksler vardır (\`prisma/schema.prisma\`).
- Bağımsız sorgular \`Promise.all\` ile paralel çalışır; GitHub API yanıtları önbelleğe alınır (5 sn zaman aşımı).
- Görseller boyut sınırıyla yüklenir; galeri ve ekran görüntüleri \`loading="lazy"\` ile gecikmeli yüklenir.
- Tema API'si bilerek \`no-store\`: yarışma teması açıklanma anına kadar önbellekten sızmamalıdır.
- **Eş zamanlılık doğruluğu** ayrıca \`npm test\` içinde ölçülür: son kontenjan için iki eş zamanlı kabul, eş zamanlı 5 oy,
  tek kullanımlık token'ın eş zamanlı iki kullanımı (bkz. \`docs/TEST_REPORT.md\`).

## Sınırlılıklar

Ölçüm tek makinede, istemci ve sunucu aynı bilgisayarda çalışırken yapılmıştır; ağ gecikmesi içermez.
SQLite tek yazıcılıdır; yüksek eş zamanlı yazma yükü için üretimde PostgreSQL önerilir (README › Canlıya alma).
`;
writeFileSync("docs/PERFORMANCE.md", md);
console.log(`\ndocs/PERFORMANCE.md yazıldı — ${failed.length ? "EŞİK AŞILDI" : "tüm uç noktalar eşik içinde"}`);
process.exit(failed.length ? 1 : 0);
