import "server-only";
import { db } from "@/lib/db";
import { deleteStored } from "@/lib/files";

/**
 * Kişisel veri saklama politikası: arşivlenmiş bir etkinliğin sonuç tarihinden itibaren `days` gün geçtiyse
 * o etkinliğe ait başvuruların transkript dosyaları silinir ve transkriptten ayrıştırılan veriler temizlenir.
 * Başvuru kaydı (puanlar, durum) korunur: önceki yıllarda reddedilenlerin tanınması ve arşiv istatistikleri için gerekir.
 * Aynı dosya hâlâ süresi dolmamış bir başvuruda kullanılıyorsa silinmez.
 */
export const RETENTION_DEFAULT_DAYS = 365;

export async function retentionCandidates(days: number, now = new Date()) {
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  const events = await db.event.findMany({ where: { status: "ARCHIVED", resultsAt: { lt: cutoff } }, select: { id: true, name: true, year: true, resultsAt: true }, orderBy: { resultsAt: "asc" } });
  const eventIds = events.map((e) => e.id);
  const apps = await db.application.findMany({ where: { eventId: { in: eventIds } }, select: { id: true, eventId: true, transcriptId: true, transcriptData: true } });
  const ids = [...new Set(apps.map((a) => a.transcriptId))];
  const stillUsed = new Set((await db.application.findMany({ where: { transcriptId: { in: ids }, eventId: { notIn: eventIds } }, select: { transcriptId: true } })).map((a) => a.transcriptId));
  const files = await db.storedFile.findMany({ where: { id: { in: ids.filter((id) => !stillUsed.has(id)) }, kind: "TRANSCRIPT" }, select: { id: true, size: true, storageKey: true, visibility: true } });
  const byId = new Map(files.map((f) => [f.id, f]));
  const rows = events.map((e) => {
    const mine = apps.filter((a) => a.eventId === e.id);
    const fs = mine.map((a) => byId.get(a.transcriptId)).filter((f): f is NonNullable<typeof f> => !!f);
    return { ...e, applications: mine.length, files: fs.length, bytes: fs.reduce((s, f) => s + f.size, 0), parsed: mine.filter((a) => a.transcriptData).length };
  });
  return { cutoff, rows, files, appIds: apps.map((a) => a.id) };
}

export async function purgeExpiredTranscripts(days: number, now = new Date()) {
  const c = await retentionCandidates(days, now);
  for (const f of c.files) await deleteStored(f);
  await db.$transaction([
    db.storedFile.deleteMany({ where: { id: { in: c.files.map((f) => f.id) }, kind: "TRANSCRIPT" } }),
    db.application.updateMany({ where: { id: { in: c.appIds }, transcriptData: { not: null } }, data: { transcriptData: null } }),
  ]);
  return { files: c.files.length, bytes: c.files.reduce((s, f) => s + f.size, 0), events: c.rows.filter((r) => r.files || r.parsed).length };
}
