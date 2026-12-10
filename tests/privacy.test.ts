import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { db } from "@/lib/db";
import { optimizeImage } from "@/lib/files";
import { AppError } from "@/lib/errors";
import { purgeExpiredTranscripts, retentionCandidates } from "@/server/retention";
import { makeApplication, makeEvent, makeUser } from "./helpers";

const D = 864e5;

describe("Görsel optimizasyonu", () => {
  it("büyük fotoğrafı küçültür, WebP'ye çevirir ve EXIF meta verisini (konum vb.) atar", async () => {
    const src = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#3b82f6" } })
      .withMetadata({ exif: { IFD0: { Copyright: "Sentetik test", Artist: "Test" } } }).jpeg().toBuffer();
    expect((await sharp(src).metadata()).exif).toBeDefined();
    const out = await optimizeImage(src, 1920);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(1920);
    expect(meta.exif).toBeUndefined();
    expect(out.length).toBeLessThan(src.length);
  });
  it("küçük görseli büyütmez", async () => {
    const src = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#f59e0b" } }).png().toBuffer();
    expect((await sharp(await optimizeImage(src, 1920)).metadata()).width).toBe(400);
  });
  it("imzası doğru ama çözümlenemeyen görseli reddeder", async () => {
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("bozuk içerik <script>")]);
    await expect(optimizeImage(fake, 1920)).rejects.toBeInstanceOf(AppError);
  });
});

describe("Kişisel veri saklama", () => {
  it("süresi dolan arşiv etkinliğinin transkriptlerini siler, ayrıştırılmış veriyi temizler; diğerlerine dokunmaz", async () => {
    const old = await makeEvent({ status: "ARCHIVED", resultsAt: new Date(Date.now() - 400 * D) });
    const recent = await makeEvent({ status: "ARCHIVED", resultsAt: new Date(Date.now() - 30 * D) });
    const live = await makeEvent();
    const [a, b, c] = await Promise.all([makeUser(), makeUser(), makeUser()]);
    const expired = await makeApplication(old.id, a.id, { transcriptData: "{\"gno\":3}" });
    const kept = await makeApplication(recent.id, b.id, { transcriptData: "{\"gno\":3}" });
    // Aynı dosya hâlâ süresi dolmamış bir başvuruda kullanılıyorsa silinmez
    const shared = await makeApplication(old.id, c.id);
    await makeApplication(live.id, c.id, { transcriptId: shared.transcriptId });

    const before = await retentionCandidates(365);
    expect(before.files.map((f) => f.id)).toContain(expired.transcriptId);
    expect(before.files.map((f) => f.id)).not.toContain(shared.transcriptId);

    await purgeExpiredTranscripts(365);
    expect(await db.storedFile.findUnique({ where: { id: expired.transcriptId } })).toBeNull();
    expect((await db.application.findUnique({ where: { id: expired.id } }))?.transcriptData).toBeNull();
    expect(await db.application.findUnique({ where: { id: expired.id } })).not.toBeNull();
    expect(await db.storedFile.findUnique({ where: { id: kept.transcriptId } })).not.toBeNull();
    expect((await db.application.findUnique({ where: { id: kept.id } }))?.transcriptData).not.toBeNull();
    expect(await db.storedFile.findUnique({ where: { id: shared.transcriptId } })).not.toBeNull();
  });
});
