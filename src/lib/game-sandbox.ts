import "server-only";
import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { unzipSync } from "fflate";
import { AppError } from "./errors";
import { STORAGE_ROOT } from "./files";

/**
 * ============================ HTML5 OYUN GÜVENLİK POLİTİKASI ============================
 * Kullanıcının yüklediği oyun kodu GÜVENİLMEZDİR. Aşağıdaki katmanlar birlikte uygulanır:
 *
 * 1. ÇIKARMA (bu dosya): ZIP yalnızca bir HTML5 paketi ise (kökte veya tek alt klasörde index.html)
 *    açılır. Yol geçişi (.., mutlak yol, sürücü harfi, ters slash, NUL) reddedilir; en çok 500 dosya,
 *    toplam 200 MB açılmış boyut; yalnızca beyaz listedeki uzantılar. fflate bildirilen boyutu aşan
 *    veriyi açmaz (zip-bomb koruması). Çıkarılan dosyalar yalnızca storage/games/<submissionId>/
 *    altına, rastgele (sunucunun ürettiği) kimlikli klasöre yazılır.
 * 2. SUNUM (src/app/play/[submissionId]/[...path]/route.ts): Dosyalar sunucuda ASLA çalıştırılmaz,
 *    yalnızca statik bayt olarak servis edilir. Yanıt başlıkları:
 *      Content-Security-Policy: sandbox allow-scripts allow-pointer-lock; default-src 'self' 'unsafe-inline'
 *        'unsafe-eval' data: blob:; connect-src 'self'; frame-ancestors *
 *      X-Content-Type-Options: nosniff
 *    Rota çerez okumaz/yazmaz; anonimdir. Bu yüzden yalnızca yayınlanmış oyunların veya jüriye
 *    kesinleşmiş sürümlerin dosyalarını sunar.
 * 3. İZOLASYON (oyun sayfası): Oyun, `${GAME_ORIGIN}/play/<id>/index.html` adresini
 *    <iframe sandbox="allow-scripts allow-pointer-lock"> ile yükler. `allow-same-origin` YOKTUR →
 *    iframe opak ("null") origin'de çalışır: ana sitenin oturum çerezine, localStorage'ına ve DOM'una
 *    erişemez, üst pencereyi yönlendiremez (allow-top-navigation yok), form gönderemez, popup açamaz.
 *    Üretimde GAME_ORIGIN ayrı bir alan adı olmalıdır (derinlemesine savunma).
 * ========================================================================================
 */

export const GAMES_ROOT = path.join(STORAGE_ROOT, "games");
export const MAX_GAME_FILES = 500;
export const MAX_GAME_BYTES = 200 * 1024 * 1024;
export const ALLOWED_EXT = new Set([
  "html", "js", "css", "json", "png", "jpg", "jpeg", "gif", "webp", "svg", "wasm", "mp3", "ogg", "wav",
  "ttf", "woff", "woff2", "txt", "data", "pck", "glb", "gltf", "bin",
]);

export const MIME_BY_EXT: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", svg: "image/svg+xml", wasm: "application/wasm", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav",
  ttf: "font/ttf", woff: "font/woff", woff2: "font/woff2", txt: "text/plain; charset=utf-8",
  data: "application/octet-stream", pck: "application/octet-stream", glb: "model/gltf-binary",
  gltf: "model/gltf+json", bin: "application/octet-stream",
};

export const GAME_CSP =
  "sandbox allow-scripts allow-pointer-lock; default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src 'self'; frame-ancestors *";

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
export const isValidSubmissionId = (id: string) => ID_RE.test(id);

const JUNK = (n: string) => n.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(n);

/** ZIP girdi adını normalize eder; güvensizse null döner. */
export function normalizeEntryName(raw: string): string | null {
  if (raw.includes("\0")) return null;
  const n = raw.replace(/\\/g, "/");
  if (n.startsWith("/") || /^[A-Za-z]:/.test(n)) return null;
  const parts = n.split("/");
  for (const p of parts) if (p === "..") return null;
  return parts.filter((p) => p !== "" && p !== ".").join("/") + (n.endsWith("/") ? "/" : "");
}

function extOf(name: string) {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/** ZIP içinde index.html kökte veya tek bir üst klasörde mi? Değilse null (HTML5 paketi değil). */
function detectRoot(names: string[]): string | null {
  const files = names.filter((n) => !n.endsWith("/") && !JUNK(n));
  if (files.includes("index.html")) return "";
  const tops = new Set(files.map((n) => n.split("/")[0]));
  const dirs = [...tops].filter((t) => files.some((f) => f.startsWith(t + "/")));
  const rootFiles = files.filter((f) => !f.includes("/"));
  if (dirs.length === 1 && rootFiles.length === 0 && files.includes(`${dirs[0]}/index.html`)) return `${dirs[0]}/`;
  return null;
}

/**
 * ZIP bir HTML5 paketiyse storage/games/<dirId>/ altına güvenle çıkarır ve true döner;
 * HTML5 paketi değilse (yalnızca indirilebilir ZIP) false döner. Sınır ihlalinde AppError fırlatır
 * ve yarım kalan klasörü siler.
 */
export async function extractHtml5(zip: Buffer, dirId: string): Promise<boolean> {
  if (!ID_RE.test(dirId)) throw new AppError("Geçersiz paket kimliği.");

  // 1. geçiş: yalnızca adları listele (hiçbir şey açılmaz)
  const names: string[] = [];
  try {
    unzipSync(new Uint8Array(zip), { filter: (f) => { const n = normalizeEntryName(f.name); if (n) names.push(n); return false; } });
  } catch {
    throw new AppError("ZIP dosyası okunamadı veya bozuk.");
  }
  const root = detectRoot(names);
  if (root === null) return false;

  // 2. geçiş: doğrulayarak çıkar
  let count = 0;
  let declared = 0;
  const bad: string[] = [];
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(zip), {
      filter: (f) => {
        const n = normalizeEntryName(f.name);
        if (n === null) throw new AppError("ZIP içinde güvensiz dosya yolu bulundu (üst dizine çıkma / mutlak yol).");
        if (n.endsWith("/") || JUNK(n) || !n.startsWith(root)) return false;
        const ext = extOf(n);
        if (!ALLOWED_EXT.has(ext)) { bad.push(n); return false; }
        if (++count > MAX_GAME_FILES) throw new AppError(`Paket en fazla ${MAX_GAME_FILES} dosya içerebilir.`);
        declared += f.originalSize;
        if (declared > MAX_GAME_BYTES) throw new AppError("Paketin açılmış boyutu 200 MB sınırını aşıyor.");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError("ZIP dosyası açılamadı (bozuk veya desteklenmeyen sıkıştırma).");
  }
  if (bad.length) {
    throw new AppError(`Pakette izin verilmeyen dosya türleri var: ${[...new Set(bad.map((b) => extOf(b) || b))].slice(0, 8).join(", ")}. İzinli: ${[...ALLOWED_EXT].join(", ")}`);
  }

  const base = path.join(GAMES_ROOT, dirId);
  let total = 0;
  try {
    await mkdir(base, { recursive: true });
    for (const [full, data] of Object.entries(entries)) {
      const rel = normalizeEntryName(full)!.slice(root.length);
      total += data.length;
      if (total > MAX_GAME_BYTES) throw new AppError("Paketin açılmış boyutu 200 MB sınırını aşıyor.");
      const target = path.resolve(base, rel);
      if (target !== base && !target.startsWith(base + path.sep)) throw new AppError("ZIP içinde güvensiz dosya yolu bulundu.");
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data, { flag: "w" });
    }
  } catch (e) {
    await rm(base, { recursive: true, force: true });
    throw e instanceof AppError ? e : new AppError("Oyun dosyaları diske yazılamadı.");
  }
  return true;
}

export async function removeExtracted(dirId: string) {
  if (ID_RE.test(dirId)) await rm(path.join(GAMES_ROOT, dirId), { recursive: true, force: true });
}

/** İstenen yol segmentlerini güvenle çözümler; kök dışına çıkıyorsa null. */
export function resolveGameFile(submissionId: string, segments: string[]): { abs: string; ext: string } | null {
  if (!ID_RE.test(submissionId)) return null;
  const segs: string[] = [];
  for (const s0 of segments) {
    let s: string;
    try { s = decodeURIComponent(s0); } catch { return null; }
    if (!s || s === "." || s === ".." || s.includes("/") || s.includes("\\") || s.includes("\0")) return null;
    segs.push(s);
  }
  if (!segs.length) segs.push("index.html");
  const base = path.join(GAMES_ROOT, submissionId);
  const abs = path.resolve(base, ...segs);
  if (!abs.startsWith(base + path.sep)) return null;
  const ext = extOf(abs);
  if (!ALLOWED_EXT.has(ext)) return null;
  return { abs, ext };
}

/** Oyun iframe adresi (ayrı origin). */
export function gamePlayUrl(submissionId: string) {
  const origin = (process.env.GAME_ORIGIN ?? "").replace(/\/$/, "");
  return `${origin}/play/${submissionId}/index.html`;
}
