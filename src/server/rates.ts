import "server-only";
import { db } from "@/lib/db";
import { parseCfg, attendanceConfigSchema } from "@/lib/settings";

/**
 * Yerel devam oranı hesabı (sertifika/rapor için). PRESENT=1, LATE=lateCountsAs, EXCUSED=excusedCountsAs, ABSENT=0.
 * Payda: başlamış (startsAt <= now) oturum sayısı. Dönen oran yüzde (0-100).
 */
export async function attendanceRates(eventId: string, userIds: string[]): Promise<{ rates: Map<string, number>; heldSessions: number }> {
  const event = await db.event.findUnique({ where: { id: eventId }, select: { attendanceConfig: true } });
  const cfg = parseCfg(attendanceConfigSchema, event?.attendanceConfig);
  const sessions = await db.trainingSession.findMany({ where: { eventId, startsAt: { lte: new Date() } }, select: { id: true } });
  const rates = new Map<string, number>();
  if (!userIds.length) return { rates, heldSessions: sessions.length };
  const rows = sessions.length
    ? await db.attendance.findMany({ where: { sessionId: { in: sessions.map((s) => s.id) }, userId: { in: userIds } }, select: { userId: true, status: true } })
    : [];
  const w: Record<string, number> = { PRESENT: 1, LATE: cfg.lateCountsAs, EXCUSED: cfg.excusedCountsAs, ABSENT: 0 };
  const sum = new Map<string, number>();
  for (const r of rows) sum.set(r.userId, (sum.get(r.userId) ?? 0) + (w[r.status] ?? 0));
  for (const u of userIds) rates.set(u, sessions.length ? Math.min(100, ((sum.get(u) ?? 0) / sessions.length) * 100) : 0);
  return { rates, heldSessions: sessions.length };
}
