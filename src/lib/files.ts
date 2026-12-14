import "server-only";
import { mkdir, writeFile, readFile, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { AppError } from "./errors";

export const STORAGE_ROOT = path.join(process.cwd(), "storage");

type Kind = "TRANSCRIPT" | "MATERIAL" | "GAME" | "MEDIA" | "IMAGE";

/** Uzantı + MIME tek başına güvenilmez: dosyanın ilk baytları (magic number) kontrol edilir. */
const SIGNATURES: Record<string, { mime: string; test: (b: Buffer) => boolean }> = {
  pdf: { mime: "application/pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  png: { mime: "image/png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  jpg: { mime: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  webp: { mime: "image/webp", test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  gif: { mime: "image/gif", test: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
  zip: { mime: "application/zip", test: (b) => b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05) },
  mp4: { mime: "video/mp4", test: (b) => b.subarray(4, 8).toString("latin1") === "ftyp" },
};

// `visibility` yalnızca diskteki klasörü ve varsayılanı belirler. MEDIA ve GAME dosyalarının erişimi her istekte bağlı
// gönderinin/oyunun güncel durumuna göre verilir (src/lib/file-access.ts) — "PUBLIC" klasörde olmak herkese açık demek değildir.
const POLICY: Record<Kind, { types: string[]; maxBytes: number; visibility: "PRIVATE" | "PUBLIC"; quotaBytes: number }> = {
  TRANSCRIPT: { types: ["pdf"], maxBytes: 10 * 1024 * 1024, visibility: "PRIVATE", quotaBytes: 30 * 1024 * 1024 },
  MATERIAL: { types: ["pdf", "zip", "png", "jpg", "mp4"], maxBytes: 50 * 1024 * 1024, visibility: "PRIVATE", quotaBytes: 500 * 1024 * 1024 },
  GAME: { types: ["zip"], maxBytes: 100 * 1024 * 1024, visibility: "PUBLIC", quotaBytes: 600 * 1024 * 1024 },
  MEDIA: { types: ["png", "jpg", "webp", "gif", "mp4"], maxBytes: 25 * 1024 * 1024, visibility: "PUBLIC", quotaBytes: 300 * 1024 * 1024 },
  IMAGE: { types: ["png", "jpg", "webp"], maxBytes: 5 * 1024 * 1024, visibility: "PUBLIC", quotaBytes: 100 * 1024 * 1024 },
};

/** Basit zararlı içerik sezgisi: PDF içinde JavaScript/otomatik eylem, görüntüde gömülü script. */
function looksMalicious(ext: string, b: Buffer) {
  const head = b.toString("latin1");
  if (ext === "pdf" && /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction\s*<<[^>]*\/JS)/.test(head)) return true;
  if (["png", "jpg", "gif", "webp"].includes(ext) && /<script|<\?php/i.test(head)) return true;
  return false;
}

/** Dosya adını yalnızca görüntüleme amaçlı temizler. Diskteki ad her zaman rastgele üretilir. */
export function safeDisplayName(name: string) {
  return name.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/\.{2,}/g, ".").slice(0, 120) || "dosya";
}

/** Görsel optimizasyonu: fotoğraflar en fazla bu genişliğe küçültülür ve WebP'ye dönüştürülür. */
const IMAGE_MAX_WIDTH: Partial<Record<Kind, number>> = { MEDIA: 1920, IMAGE: 1600 };

/**
 * PNG/JPEG/WebP görselleri yeniden kodlar: EXIF yönüne göre döndürür, büyükse küçültür, WebP'ye çevirir.
 * Yeniden kodlama gömülü meta verileri (EXIF/GPS konumu dahil) ve görüntüye eklenmiş gizli baytları da atar.
 * GIF (animasyon) dokunulmadan saklanır. Çözümlenemeyen görüntü reddedilir.
 */
export async function optimizeImage(buf: Buffer, maxWidth: number): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  try {
    return await sharp(buf, { limitInputPixels: 40_000_000 }).rotate().resize({ width: maxWidth, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new AppError("Görsel okunamadı; dosya bozuk olabilir.");
  }
}

export async function saveUpload(file: File, kind: Kind, ownerId: string | null, opts: { visibility?: "PRIVATE" | "PUBLIC" } = {}) {
  const policy = POLICY[kind];
  if (!file || typeof file.arrayBuffer !== "function" || file.size === 0) throw new AppError("Dosya seçilmedi.");
  if (file.size > policy.maxBytes) throw new AppError(`Dosya en fazla ${Math.round(policy.maxBytes / 1024 / 1024)} MB olabilir.`);
  let buf = Buffer.from(await file.arrayBuffer());
  let ext = policy.types.find((t) => SIGNATURES[t].test(buf));
  if (!ext) throw new AppError(`İzin verilmeyen dosya türü. İzinli: ${policy.types.join(", ").toUpperCase()}`);
  if (looksMalicious(ext, buf)) throw new AppError("Dosya güvenlik kontrolünden geçemedi (zararlı içerik şüphesi).");
  const maxW = IMAGE_MAX_WIDTH[kind];
  if (maxW && ["png", "jpg", "webp"].includes(ext)) { buf = await optimizeImage(buf, maxW); ext = "webp"; }

  if (ownerId) {
    const used = await db.storedFile.aggregate({ where: { ownerId, kind }, _sum: { size: true } });
    if ((used._sum.size ?? 0) + buf.length > policy.quotaBytes) throw new AppError("Depolama kotanız doldu.");
  }
  const visibility = opts.visibility ?? policy.visibility;
  const storageKey = `${randomToken(18)}.${ext}`;
  const dir = path.join(STORAGE_ROOT, visibility === "PRIVATE" ? "private" : "public");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, storageKey), buf, { flag: "wx" });
  return db.storedFile.create({
    data: { ownerId, kind, visibility, storageKey, originalName: safeDisplayName(file.name), mime: SIGNATURES[ext].mime, size: buf.length, sha256: sha256(buf) },
  });
}

export async function readStored(f: { storageKey: string; visibility: string }) {
  if (!/^[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(f.storageKey)) throw new AppError("Geçersiz dosya.");
  const p = path.join(STORAGE_ROOT, f.visibility === "PRIVATE" ? "private" : "public", f.storageKey);
  await stat(p);
  return readFile(p);
}

/** Diskteki dosyayı siler (saklama politikası). Dosya zaten yoksa sessizce geçer. */
export async function deleteStored(f: { storageKey: string; visibility: string }) {
  if (!/^[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(f.storageKey)) throw new AppError("Geçersiz dosya.");
  await unlink(path.join(STORAGE_ROOT, f.visibility === "PRIVATE" ? "private" : "public", f.storageKey)).catch(() => undefined);
}

export const fileUrl = (id: string) => `/api/files/${id}`;
