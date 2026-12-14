import "server-only";
import { z } from "zod";
import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { safeAction, AppError, NotFoundError, ForbiddenError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { randomToken, sha256 } from "@/lib/crypto";
import { attendanceConfigSchema, parseCfg } from "@/lib/settings";
import { queueEmail, kickOutbox } from "@/lib/mail";
import { rateLimit } from "@/lib/ratelimit";
import { getCurrentUser } from "@/lib/auth";
import { loadSessionOrThrow, canManageSession } from "./training";
import { appUrl } from "@/lib/app-url";

type R = ActionResult<unknown>;

// ───────── Paylaşılan istatistik (sertifika/rapor modülleri de kullanır) ─────────

export type AttendanceStat = { userId: string; name: string; rate: number; present: number; late: number; excused: number; absent: number; total: number; meets: boolean };

export async function getAttendanceConfig(eventId: string) {
  const ev = await db.event.findUnique({ where: { id: eventId }, select: { attendanceConfig: true } });
  return parseCfg(attendanceConfigSchema, ev?.attendanceConfig);
}

/**
 * Etkinliğin aktif katılımcıları için devam istatistiği.
 * oran = (PRESENT + LATE*lateCountsAs + EXCUSED*excusedCountsAs) / başlamış oturum sayısı * 100
 * Kaydı olmayan başlamış oturum mazeretsiz devamsızlık sayılır. Başlamış oturum yoksa oran 100 kabul edilir.
 */
export async function attendanceStats(eventId: string): Promise<AttendanceStat[]> {
  const cfg = await getAttendanceConfig(eventId);
  const [sessions, roles] = await Promise.all([
    db.trainingSession.findMany({ where: { eventId, startsAt: { lte: new Date() } }, select: { id: true } }),
    db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, include: { user: { select: { id: true, name: true } } } }),
  ]);
  const ids = sessions.map((s) => s.id);
  const rows = ids.length ? await db.attendance.findMany({ where: { sessionId: { in: ids } }, select: { userId: true, status: true } }) : [];
  const byUser = new Map<string, { PRESENT: number; LATE: number; EXCUSED: number; ABSENT: number }>();
  for (const r of rows) {
    const m = byUser.get(r.userId) ?? { PRESENT: 0, LATE: 0, EXCUSED: 0, ABSENT: 0 };
    if (r.status in m) m[r.status as keyof typeof m]++;
    byUser.set(r.userId, m);
  }
  const total = ids.length;
  return roles
    .map((r) => {
      const m = byUser.get(r.userId) ?? { PRESENT: 0, LATE: 0, EXCUSED: 0, ABSENT: 0 };
      const rate = total === 0 ? 100 : Math.round(((m.PRESENT + m.LATE * cfg.lateCountsAs + m.EXCUSED * cfg.excusedCountsAs) / total) * 1000) / 10;
      return { userId: r.userId, name: r.user.name, rate, present: m.PRESENT, late: m.LATE, excused: m.EXCUSED, absent: Math.max(0, total - m.PRESENT - m.LATE - m.EXCUSED), total, meets: rate >= cfg.threshold };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

// ───────── QR ─────────

export async function generateQr(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), sessionId: z.string().min(1), minutes: z.coerce.number().int().min(1, "Süre 1-30 dk olmalı.").max(30, "Süre 1-30 dk olmalı.") }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
    assertNotArchived(ctx.event);
    const s = await loadSessionOrThrow(d.eventId, d.sessionId);
    if (!canManageSession(ctx, s)) throw new ForbiddenError("Yalnızca oturumun eğitmenleri QR üretebilir.");
    await rateLimit(`qr:gen:${ctx.user.id}`, 30, 600);
    const now = new Date();
    // Önceki aktif kodları kapat: aynı anda tek geçerli QR
    await db.attendanceToken.updateMany({ where: { sessionId: s.id, expiresAt: { gt: now } }, data: { expiresAt: now } });
    await db.attendanceToken.deleteMany({ where: { sessionId: s.id, expiresAt: { lt: new Date(now.getTime() - 864e5) } } });
    const token = randomToken(24);
    const expiresAt = new Date(now.getTime() + d.minutes * 60e3);
    await db.attendanceToken.create({ data: { sessionId: s.id, tokenHash: sha256(token), expiresAt } });
    const url = `${appUrl()}/yoklama/${token}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 360, margin: 2, errorCorrectionLevel: "M" });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ATTENDANCE_QR_CREATE", entity: "TrainingSession", entityId: s.id, data: { minutes: d.minutes } });
    return { ok: true, data: { dataUrl, url, expiresAt: expiresAt.toISOString() }, message: "QR oluşturuldu." };
  });
}

/** Katılımcı QR ile yoklamaya katılır. */
export async function joinByQr(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ token: z.string().min(10).max(200) }).parse(formObj(fd));
    const user = await getCurrentUser();
    if (!user) throw new AppError("Oturum açmanız gerekiyor.");
    await rateLimit(`qr:join:${user.id}`, 20, 600);
    const t = await db.attendanceToken.findUnique({ where: { tokenHash: sha256(d.token) }, include: { session: true } });
    if (!t) throw new AppError("Geçersiz yoklama kodu.");
    if (t.expiresAt <= new Date()) throw new AppError("Bu yoklama kodunun süresi dolmuş. Eğitmenden yeni QR isteyin.");
    const s = t.session;
    const ev = await db.event.findUnique({ where: { id: s.eventId }, select: { status: true } });
    if (!ev || ev.status === "ARCHIVED") throw new ForbiddenError("Etkinlik arşivlenmiş.");
    const role = await db.eventRole.findFirst({ where: { eventId: s.eventId, userId: user.id, role: "PARTICIPANT", active: true } });
    if (!role) throw new ForbiddenError("Bu etkinlikte aktif katılımcı değilsiniz.");
    const now = new Date();
    const { lateAfterMin } = await getAttendanceConfig(s.eventId); // etkinlik ayarı (varsayılan 15 dk)
    const status = now.getTime() > s.startsAt.getTime() + lateAfterMin * 60e3 ? "LATE" : "PRESENT";
    try {
      await db.$transaction(async (tx) => {
        const a = await tx.attendance.create({ data: { sessionId: s.id, userId: user.id, status, method: "QR", markedAt: now } });
        await tx.attendanceHistory.create({ data: { attendanceId: a.id, oldStatus: null, newStatus: status, changedById: user.id, reason: "QR ile yoklama" } });
      });
    } catch (e) {
      if (e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002") throw new AppError("Yoklamanız zaten kaydedildi.");
      throw e;
    }
    revalidatePath(`/panel/e/${s.eventId}/yoklamam`);
    revalidatePath(`/panel/e/${s.eventId}/yoklama`);
    return { ok: true, message: status === "LATE" ? "Yoklamanız “geç katıldı” olarak kaydedildi." : "Yoklamanız kaydedildi." };
  });
}

// ───────── Manuel yoklama ─────────

export async function setAttendance(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), sessionId: z.string().min(1), userId: z.string().min(1),
      status: z.enum(["PRESENT", "LATE", "EXCUSED", "ABSENT"], { message: "Durum seçin." }),
      reason: z.string().trim().max(300).optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
    assertNotArchived(ctx.event);
    const s = await loadSessionOrThrow(d.eventId, d.sessionId);
    if (!canManageSession(ctx, s)) throw new ForbiddenError("Yalnızca oturumun eğitmenleri yoklama düzenleyebilir.");
    const part = await db.eventRole.findFirst({ where: { eventId: d.eventId, userId: d.userId, role: "PARTICIPANT", active: true } });
    if (!part) throw new NotFoundError("Katılımcı bu etkinlikte aktif değil.");
    const reason = d.reason || null;
    await db.$transaction(async (tx) => {
      const cur = await tx.attendance.findUnique({ where: { sessionId_userId: { sessionId: s.id, userId: d.userId } } });
      if (!cur) {
        const a = await tx.attendance.create({ data: { sessionId: s.id, userId: d.userId, status: d.status, method: "MANUAL" } });
        await tx.attendanceHistory.create({ data: { attendanceId: a.id, oldStatus: null, newStatus: d.status, changedById: ctx.user.id, reason } });
      } else {
        if (cur.status === d.status) throw new AppError("Durum zaten bu değerde.");
        if (!reason || reason.length < 3) throw new AppError("Mevcut kaydı değiştirirken gerekçe zorunludur.");
        await tx.attendance.update({ where: { id: cur.id }, data: { status: d.status, method: "MANUAL" } });
        await tx.attendanceHistory.create({ data: { attendanceId: cur.id, oldStatus: cur.status, newStatus: d.status, changedById: ctx.user.id, reason } });
      }
    });
    revalidatePath(`/panel/e/${d.eventId}/yoklama`);
    revalidatePath(`/panel/e/${d.eventId}/yoklamam`);
    return { ok: true, message: "Yoklama kaydedildi." };
  });
}

// ───────── Devam koşulu ve uyarılar ─────────

export async function saveAttendanceConfig(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1),
      threshold: z.coerce.number().min(0).max(100),
      warnBelow: z.coerce.number().min(0).max(100),
      latePct: z.coerce.number().min(0).max(100),
      excusedPct: z.coerce.number().min(0).max(100),
      lateAfterMin: z.coerce.number().int("Geç sayılma süresi tam sayı olmalı.").min(0).max(240, "Geç sayılma süresi 0-240 dk olmalı.").optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    if (d.warnBelow < d.threshold) throw new AppError("Uyarı eşiği, devam koşulundan küçük olamaz.");
    const prev = parseCfg(attendanceConfigSchema, ctx.event.attendanceConfig);
    const cfg = attendanceConfigSchema.parse({ threshold: d.threshold, warnBelow: d.warnBelow, lateCountsAs: d.latePct / 100, excusedCountsAs: d.excusedPct / 100, lateAfterMin: d.lateAfterMin ?? prev.lateAfterMin });
    const old = ctx.event.attendanceConfig;
    await db.event.update({ where: { id: d.eventId }, data: { attendanceConfig: JSON.stringify(cfg) } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ATTENDANCE_CONFIG", entity: "Event", entityId: d.eventId, data: { old, new: cfg } });
    revalidatePath(`/panel/e/${d.eventId}/yoklama`);
    revalidatePath(`/panel/e/${d.eventId}/yoklamam`);
    return { ok: true, message: "Devam koşulu kaydedildi." };
  });
}

export async function sendAttendanceWarnings(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const recent = await db.auditLog.findFirst({ where: { eventId: d.eventId, action: "ATTENDANCE_WARN", createdAt: { gt: new Date(Date.now() - 10 * 60e3) } } });
    if (recent) throw new AppError("Uyarılar son 10 dakika içinde zaten gönderildi.");
    const cfg = await getAttendanceConfig(d.eventId);
    const low = (await attendanceStats(d.eventId)).filter((s) => s.total > 0 && s.rate < cfg.warnBelow);
    if (!low.length) return { ok: true, message: "Uyarı eşiğinin altında katılımcı yok." };
    const users = await db.user.findMany({ where: { id: { in: low.map((l) => l.userId) }, isActive: true }, select: { id: true, email: true, name: true } });
    for (const u of users) {
      const st = low.find((l) => l.userId === u.id)!;
      const msg = `Eğitim devam oranınız %${st.rate}. Devam koşulu %${cfg.threshold}; sertifika için bu oranın altına düşmemeniz gerekir.`;
      await db.notification.create({ data: { userId: u.id, title: "Devam durumu uyarısı", body: msg, link: `/panel/e/${d.eventId}/yoklamam` } });
      await queueEmail({
        to: u.email, template: "ATTENDANCE_WARNING", eventId: d.eventId,
        vars: { name: u.name, rate: String(st.rate), threshold: String(cfg.threshold), event: ctx.event.name },
        fallbackSubject: "Devam durumu uyarısı — {{event}}",
        fallbackBody: "Merhaba {{name}},\n\nEğitim devam oranınız %{{rate}}. Devam koşulu %{{threshold}}. Lütfen sonraki oturumlara katılmaya özen gösterin.",
      });
    }
    kickOutbox();
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ATTENDANCE_WARN", entity: "Event", entityId: d.eventId, data: { count: users.length } });
    return { ok: true, message: `${users.length} katılımcıya bildirim ve e-posta gönderildi.` };
  });
}
