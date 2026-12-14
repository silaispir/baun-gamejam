import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { safeAction, AppError, ForbiddenError, NotFoundError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived, type EventCtx } from "@/lib/event-context";
import { formObj, urlSchema } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { saveUpload } from "@/lib/files";
import { queueEmail, kickOutbox } from "@/lib/mail";
import { rateLimit } from "@/lib/ratelimit";
import { fmtDateTime } from "@/lib/format";
import { syncPayouts } from "./payouts";

type R = ActionResult<unknown>;

// ───────── Yardımcılar (action değil) ─────────

/** Etkinlik saat dilimi Europe/Istanbul (UTC+3, yaz saati yok): datetime-local değerini buna göre yorumlar. */
export function parseIstanbul(s: string): Date {
  const d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? `${s}:00+03:00` : "invalid");
  if (isNaN(d.getTime())) throw new AppError("Geçersiz tarih/saat.");
  return d;
}
export const toIstanbulInput = (d: Date | string) => new Date(new Date(d).getTime() + 3 * 3600e3).toISOString().slice(0, 16);
/** Gün anahtarı (YYYY-MM-DD, İstanbul) */
export const istanbulDayKey = (d: Date | string) => toIstanbulInput(d).slice(0, 10);

const dtLocal = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Geçerli bir başlangıç tarihi/saati girin.");

export async function loadSessionOrThrow(eventId: string, sessionId: string) {
  const s = await db.trainingSession.findUnique({ where: { id: sessionId }, include: { staff: true } });
  if (!s || s.eventId !== eventId) throw new NotFoundError("Eğitim oturumu bulunamadı.");
  return s;
}
export const isSessionStaff = (s: { staff: { userId: string }[] }, userId: string) => s.staff.some((x) => x.userId === userId);
/** Organizatör/admin veya oturumun kendi eğitmen/yardımcısı. */
export const canManageSession = (ctx: EventCtx, s: { staff: { userId: string }[] }) => ctx.is("ORGANIZER") || isSessionStaff(s, ctx.user.id);

export async function activeParticipantIds(eventId: string) {
  const rows = await db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, select: { userId: true } });
  return rows.map((r) => r.userId);
}

/** Uygulama içi bildirim + isteğe bağlı e-posta. */
export async function notifyUsers(userIds: string[], n: { title: string; body: string; link: string }, email?: { subject: string }) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await db.notification.createMany({ data: ids.map((userId) => ({ userId, title: n.title, body: n.body, link: n.link })) });
  if (email) {
    const users = await db.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { email: true, name: true } });
    for (const u of users) {
      await queueEmail({
        to: u.email, template: "TRAINING_NOTICE", vars: { name: u.name, subject: email.subject, message: n.body },
        fallbackSubject: "{{subject}}", fallbackBody: "Merhaba {{name}},\n\n{{message}}",
      });
    }
    kickOutbox();
  }
}

// ───────── Oturum CRUD ─────────

const sessionSchema = z.object({
  eventId: z.string().min(1),
  id: z.string().optional(),
  title: z.string().trim().min(3, "Başlık en az 3 karakter olmalı.").max(140),
  description: z.string().trim().max(3000).default(""),
  location: z.string().trim().min(2, "Konum gerekli.").max(140),
  startsAt: dtLocal,
  plannedMinutes: z.coerce.number().int().min(5, "Süre en az 5 dk.").max(720, "Süre en fazla 720 dk."),
  emailNotify: z.string().optional(),
});

export async function saveSession(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = sessionSchema.parse(formObj(fd));
    const instructorIds = [...new Set(fd.getAll("instructorIds").map(String))];
    const assistantIds = [...new Set(fd.getAll("assistantIds").map(String))];
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    if (instructorIds.some((i) => assistantIds.includes(i))) throw new AppError("Aynı kişi hem eğitmen hem yardımcı eğitmen olamaz.");
    const startsAt = parseIstanbul(d.startsAt);

    // Seçilen kişiler bu etkinlikte gerçekten ilgili role sahip olmalı
    const roleRows = await db.eventRole.findMany({
      where: { eventId: d.eventId, active: true, role: { in: ["INSTRUCTOR", "ASSISTANT"] }, userId: { in: [...instructorIds, ...assistantIds] } },
      select: { userId: true, role: true },
    });
    const has = (uid: string, role: string) => roleRows.some((r) => r.userId === uid && r.role === role);
    if (instructorIds.some((i) => !has(i, "INSTRUCTOR"))) throw new AppError("Seçilen eğitmenlerden biri bu etkinlikte eğitmen rolüne sahip değil.");
    if (assistantIds.some((i) => !has(i, "ASSISTANT"))) throw new AppError("Seçilen yardımcılardan biri bu etkinlikte yardımcı eğitmen rolüne sahip değil.");
    const wanted = new Map<string, string>([...instructorIds.map((i) => [i, "INSTRUCTOR"] as const), ...assistantIds.map((i) => [i, "ASSISTANT"] as const)]);

    let sessionId = d.id ?? "";
    let scheduleChange: string | null = null;
    let oldStaffIds: string[] = [];

    if (d.id) {
      const old = await loadSessionOrThrow(d.eventId, d.id);
      oldStaffIds = old.staff.map((s) => s.userId);
      // Ücret kaydı kilitlenmiş (onaylı/ödenmiş) kişi çıkarılamaz / rolü değiştirilemez
      const locked = await db.payout.findMany({ where: { sessionId: d.id, status: { in: ["APPROVED", "PAID"] } } });
      for (const p of locked) {
        if (wanted.get(p.userId) !== p.role) throw new AppError("Hakedişi onaylanmış/ödenmiş bir eğitmen çıkarılamaz veya rolü değiştirilemez.");
      }
      const changes: string[] = [];
      if (old.startsAt.getTime() !== startsAt.getTime()) changes.push(`Zaman: ${fmtDateTime(old.startsAt)} → ${fmtDateTime(startsAt)}`);
      if (old.location !== d.location) changes.push(`Konum: ${old.location} → ${d.location}`);
      if (changes.length) scheduleChange = changes.join("; ");

      await db.$transaction(async (tx) => {
        await tx.trainingSession.update({ where: { id: d.id }, data: { title: d.title, description: d.description, location: d.location, startsAt, plannedMinutes: d.plannedMinutes } });
        for (const s of old.staff) {
          if (wanted.get(s.userId) !== s.role) {
            await tx.payout.deleteMany({ where: { sessionId: d.id, userId: s.userId, status: "PENDING" } });
            await tx.trainingStaff.delete({ where: { id: s.id } });
          }
        }
        const keep = new Set(old.staff.filter((s) => wanted.get(s.userId) === s.role).map((s) => s.userId));
        for (const [userId, role] of wanted) if (!keep.has(userId)) await tx.trainingStaff.create({ data: { sessionId: d.id!, userId, role } });
      });
      if (old.actualApprovedAt) await syncPayouts(d.id);
    } else {
      const created = await db.trainingSession.create({
        data: {
          eventId: d.eventId, title: d.title, description: d.description, location: d.location, startsAt, plannedMinutes: d.plannedMinutes,
          staff: { create: [...wanted].map(([userId, role]) => ({ userId, role })) },
        },
      });
      sessionId = created.id;
    }

    const link = `/panel/e/${d.eventId}/egitimler/${sessionId}`;
    const wantEmail = d.emailNotify === "on";
    const newStaff = [...wanted.keys()].filter((u) => !oldStaffIds.includes(u));
    if (newStaff.length) {
      await notifyUsers(newStaff, { title: "Eğitim görevlendirmesi", body: `«${d.title}» oturumunda görevlendirildiniz (${fmtDateTime(startsAt)}, ${d.location}).`, link }, wantEmail ? { subject: "Eğitim görevlendirmesi" } : undefined);
    }
    if (scheduleChange) {
      const recipients = [...(await activeParticipantIds(d.eventId)), ...[...wanted.keys()].filter((u) => !newStaff.includes(u))];
      await notifyUsers(recipients, { title: "Eğitim programı değişti", body: `«${d.title}» — ${scheduleChange}`, link }, wantEmail ? { subject: `Program değişikliği: ${d.title}` } : undefined);
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.id ? "SESSION_UPDATE" : "SESSION_CREATE", entity: "TrainingSession", entityId: sessionId });
    revalidatePath(`/panel/e/${d.eventId}/egitimler`);
    revalidatePath(link);
    return { ok: true, message: d.id ? "Oturum güncellendi." + (scheduleChange ? " Program değişikliği bildirildi." : "") : "Oturum oluşturuldu." };
  });
}

export async function deleteSession(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), sessionId: z.string().min(1), emailNotify: z.string().optional() }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const s = await loadSessionOrThrow(d.eventId, d.sessionId);
    const locked = await db.payout.count({ where: { sessionId: s.id, status: { in: ["APPROVED", "PAID"] } } });
    if (locked) throw new AppError("Onaylanmış/ödenmiş hakedişi olan oturum silinemez.");
    const recipients = [...(await activeParticipantIds(d.eventId)), ...s.staff.map((x) => x.userId)];
    await db.trainingSession.delete({ where: { id: s.id } });
    await notifyUsers(recipients, { title: "Eğitim iptal edildi", body: `«${s.title}» (${fmtDateTime(s.startsAt)}) oturumu iptal edildi.`, link: `/panel/e/${d.eventId}/egitimler` }, d.emailNotify === "on" ? { subject: `Eğitim iptal: ${s.title}` } : undefined);
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "SESSION_DELETE", entity: "TrainingSession", entityId: s.id });
    revalidatePath(`/panel/e/${d.eventId}/egitimler`);
    return { ok: true, message: "Oturum silindi ve ilgililere bildirildi." };
  });
}

// ───────── Materyaller ─────────

const MAT_TYPES = ["NOTE", "SLIDE", "PDF", "CODE", "VIDEO", "LINK"] as const;

export async function addMaterial(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), sessionId: z.string().min(1),
      title: z.string().trim().min(2, "Başlık gerekli.").max(140),
      type: z.enum(MAT_TYPES), url: z.string().optional(), body: z.string().optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
    assertNotArchived(ctx.event);
    const s = await loadSessionOrThrow(d.eventId, d.sessionId);
    if (!canManageSession(ctx, s)) throw new ForbiddenError("Yalnızca oturumun eğitmenleri materyal ekleyebilir.");

    const data: { url: string | null; body: string | null; fileId: string | null } = { url: null, body: null, fileId: null };
    if (d.type === "NOTE") {
      const body = (d.body ?? "").trim();
      if (body.length < 1 || body.length > 8000) throw new AppError("Not metni 1-8000 karakter olmalı.");
      data.body = body;
    } else if (d.type === "LINK" || d.type === "VIDEO") {
      data.url = urlSchema.parse(d.url ?? "");
    } else {
      const f = fd.get("file");
      if (!(f instanceof File) || f.size === 0) throw new AppError("Dosya seçin.");
      const head = Buffer.from(await f.slice(0, 8).arrayBuffer());
      if (d.type === "PDF" && head.subarray(0, 5).toString("latin1") !== "%PDF-") throw new AppError("PDF türü için PDF dosyası yükleyin.");
      if (d.type === "CODE" && !(head[0] === 0x50 && head[1] === 0x4b)) throw new AppError("Kaynak kod için ZIP dosyası yükleyin.");
      const stored = await saveUpload(f, "MATERIAL", ctx.user.id);
      data.fileId = stored.id;
    }
    const m = await db.material.create({ data: { sessionId: s.id, uploaderId: ctx.user.id, title: d.title, type: d.type, ...data } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "MATERIAL_ADD", entity: "Material", entityId: m.id });
    revalidatePath(`/panel/e/${d.eventId}/egitimler/${s.id}`);
    return { ok: true, message: "Materyal eklendi." };
  });
}

export async function deleteMaterial(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), materialId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
    assertNotArchived(ctx.event);
    const m = await db.material.findUnique({ where: { id: d.materialId }, include: { session: { select: { id: true, eventId: true } } } });
    if (!m || m.session.eventId !== d.eventId) throw new NotFoundError("Materyal bulunamadı.");
    if (!(ctx.is("ORGANIZER") || m.uploaderId === ctx.user.id)) throw new ForbiddenError("Yalnızca yükleyen veya organizatör silebilir.");
    await db.material.delete({ where: { id: m.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "MATERIAL_DELETE", entity: "Material", entityId: m.id });
    revalidatePath(`/panel/e/${d.eventId}/egitimler/${m.session.id}`);
    return { ok: true, message: "Materyal silindi." };
  });
}

// ───────── Soru-cevap ─────────

export async function askQuestion(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), sessionId: z.string().min(1), body: z.string().trim().min(5, "Soru en az 5 karakter olmalı.").max(1000) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["PARTICIPANT"]);
    assertNotArchived(ctx.event);
    const s = await loadSessionOrThrow(d.eventId, d.sessionId);
    await rateLimit(`question:${ctx.user.id}`, 20, 3600);
    const recent = await db.question.count({ where: { sessionId: s.id, authorId: ctx.user.id, createdAt: { gt: new Date(Date.now() - 10 * 60e3) } } });
    if (recent >= 5) throw new AppError("Kısa sürede çok fazla soru sordunuz. Lütfen biraz bekleyin.");
    await db.question.create({ data: { sessionId: s.id, authorId: ctx.user.id, body: d.body } });
    await notifyUsers(s.staff.map((x) => x.userId), { title: "Yeni soru", body: `«${s.title}» oturumunda yeni bir soru soruldu.`, link: `/panel/e/${d.eventId}/egitimler/${s.id}` });
    revalidatePath(`/panel/e/${d.eventId}/egitimler/${s.id}`);
    return { ok: true, message: "Sorunuz iletildi." };
  });
}

export async function answerQuestion(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), questionId: z.string().min(1), answer: z.string().trim().min(2, "Cevap gerekli.").max(3000) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
    assertNotArchived(ctx.event);
    const q = await db.question.findUnique({ where: { id: d.questionId }, include: { session: { include: { staff: true } } } });
    if (!q || q.session.eventId !== d.eventId) throw new NotFoundError("Soru bulunamadı.");
    if (!canManageSession(ctx, q.session)) throw new ForbiddenError("Yalnızca oturumun eğitmenleri cevaplayabilir.");
    await rateLimit(`answer:${ctx.user.id}`, 120, 3600);
    await db.question.update({ where: { id: q.id }, data: { answer: d.answer, answeredById: ctx.user.id, answeredAt: new Date() } });
    await notifyUsers([q.authorId], { title: "Sorunuz cevaplandı", body: `«${q.session.title}» oturumundaki sorunuz cevaplandı.`, link: `/panel/e/${d.eventId}/egitimler/${q.session.id}` });
    revalidatePath(`/panel/e/${d.eventId}/egitimler/${q.session.id}`);
    return { ok: true, message: "Cevap kaydedildi." };
  });
}

// ───────── Değerlendirme ─────────

export async function submitFeedback(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), sessionId: z.string().min(1),
      rating: z.coerce.number().int().min(1, "Puan seçin (1-5).").max(5, "Puan 1-5 arasında olmalı."),
      comment: z.string().trim().max(1000).optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["PARTICIPANT"]);
    assertNotArchived(ctx.event);
    const s = await loadSessionOrThrow(d.eventId, d.sessionId);
    if (s.startsAt > new Date()) throw new AppError("Değerlendirme oturum başladıktan sonra yapılabilir.");
    // Unique (sessionId,userId): ikinci gönderim P2002 ile reddedilir
    await db.sessionFeedback.create({ data: { sessionId: s.id, userId: ctx.user.id, rating: d.rating, comment: d.comment || null } });
    revalidatePath(`/panel/e/${d.eventId}/egitimler/${s.id}`);
    return { ok: true, message: "Değerlendirmeniz için teşekkürler." };
  });
}
