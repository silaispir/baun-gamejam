"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { parseCfg, creativeConfigSchema } from "@/lib/settings";
import { fmtDateTime } from "@/lib/format";
import { dispatchDueAnnouncements, notifyUsers, audienceUserIds } from "./notify-core";

const AUDIENCES = ["ALL", "PARTICIPANT", "INSTRUCTOR", "ASSISTANT", "JURY", "ORGANIZER"] as const;

/** datetime-local değeri Europe/Istanbul (UTC+3) yerel saati olarak yorumlanır. */
function parseLocal(s: string | undefined): Date {
  if (!s) return new Date();
  const d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? `${s}:00+03:00` : s);
  if (isNaN(d.getTime())) throw new AppError("Geçersiz yayın zamanı.");
  return d;
}

export async function createAnnouncement(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1),
      title: z.string().trim().min(3, "Başlık en az 3 karakter.").max(140),
      body: z.string().trim().min(3, "Metin en az 3 karakter.").max(5000),
      audience: z.enum(AUDIENCES),
      publishAt: z.string().optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const publishAt = parseLocal(d.publishAt);
    const sendEmail = fd.get("sendEmail") === "on";
    const a = await db.announcement.create({
      data: { eventId: d.eventId, title: d.title, body: d.body, audience: d.audience, publishAt, sendEmail, createdById: ctx.user.id },
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ANNOUNCEMENT_CREATE", entity: "Announcement", entityId: a.id, data: { audience: d.audience, sendEmail, publishAt } });
    const sent = await dispatchDueAnnouncements(d.eventId);
    revalidatePath(`/panel/e/${d.eventId}/duyurular`);
    revalidatePath("/panel", "layout");
    return { ok: true, message: publishAt.getTime() > Date.now() ? "Duyuru planlandı; zamanı geldiğinde yayınlanacak." : sent ? "Duyuru yayınlandı ve bildirimler gönderildi." : "Duyuru kaydedildi." };
  });
}

export async function deleteAnnouncement(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), id: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const del = await db.announcement.deleteMany({ where: { id: d.id, eventId: d.eventId } }); // IDOR: eventId eşleşmeli
    if (del.count !== 1) throw new AppError("Duyuru bulunamadı.");
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ANNOUNCEMENT_DELETE", entity: "Announcement", entityId: d.id });
    revalidatePath(`/panel/e/${d.eventId}/duyurular`);
    return { ok: true, message: "Duyuru silindi." };
  });
}

const KINDS = ["APPLICATION_DEADLINE", "PENDING_INVITES", "MISSING_CREATIVE", "TOMORROW_TRAINING", "NO_GAME", "MISSING_JURY"] as const;

/** Europe/Istanbul'a göre "yarın" aralığı (UTC+3, DST yok). */
function tomorrowRange() {
  const off = 3 * 36e5;
  const dayStart = Math.floor((Date.now() + off) / 864e5) * 864e5 - off;
  return { from: new Date(dayStart + 864e5), to: new Date(dayStart + 2 * 864e5) };
}

export async function sendReminder(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), kind: z.enum(KINDS) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const ev = ctx.event;
    const base = { eventId: ev.id, eventName: ev.name, email: { template: "REMINDER", subject: `Hatırlatma: ${ev.name}` }, dedupeHours: 12 };
    let n = 0;

    if (d.kind === "APPLICATION_DEADLINE") {
      // Başvuru son tarihi: doğrulanmış hesabı olup bu etkinliğe başvurmamış ve etkinlikte görevi olmayan kullanıcılar
      const now = new Date();
      if (ev.status !== "PUBLISHED" || now < ev.applicationStart || now > ev.applicationEnd) throw new AppError("Başvurular şu anda açık değil; son tarih hatırlatması gönderilemez.");
      const users = await db.user.findMany({
        where: { isActive: true, systemRole: "USER", emailVerifiedAt: { not: null }, applications: { none: { eventId: ev.id } }, eventRoles: { none: { eventId: ev.id } } },
        select: { id: true },
      });
      n = await notifyUsers(users.map((u) => u.id), { ...base, dedupeHours: 24, title: "Başvuru için son günler", body: `${ev.name} başvuruları ${fmtDateTime(ev.applicationEnd)} tarihinde kapanıyor. Başvurunuzu süresi dolmadan tamamlayın.`, link: `/etkinlik/${ev.slug}/basvuru` });
    } else if (d.kind === "PENDING_INVITES") {
      const inv = await db.invitation.findMany({ where: { status: "PENDING", deadline: { gt: new Date() }, application: { eventId: ev.id } }, select: { application: { select: { userId: true } } } });
      n = await notifyUsers(inv.map((i) => i.application.userId), { ...base, title: "Katılım onayınız bekleniyor", body: `${ev.name} için kabul edildiniz. Katılımınızı süresi dolmadan onaylamanız gerekiyor.`, link: `/panel/e/${ev.id}` });
    } else if (d.kind === "MISSING_CREATIVE") {
      const cfg = parseCfg(creativeConfigSchema, ev.creativeConfig);
      const need = cfg.fields.reduce((s, f) => s + f.count, 0);
      if (need === 0) throw new AppError("Bu etkinlikte yaratıcı girdi alanı tanımlı değil.");
      const parts = await audienceUserIds(ev.id, "PARTICIPANT");
      const inputs = await db.creativeInput.groupBy({ by: ["userId"], where: { eventId: ev.id, userId: { in: parts }, value: { not: "" } }, _count: { _all: true } });
      const have = new Map(inputs.map((i) => [i.userId, i._count._all]));
      const missing = parts.filter((u) => (have.get(u) ?? 0) < need);
      n = await notifyUsers(missing, { ...base, title: "Yaratıcı girdileriniz eksik", body: "Yaratıcı girdi alanlarının tamamını doldurmanız gerekiyor.", link: `/panel/e/${ev.id}/yaratici` });
    } else if (d.kind === "TOMORROW_TRAINING") {
      const r = tomorrowRange();
      const sessions = await db.trainingSession.findMany({ where: { eventId: ev.id, startsAt: { gte: r.from, lt: r.to } }, orderBy: { startsAt: "asc" } });
      if (!sessions.length) throw new AppError("Yarın için planlanmış eğitim yok.");
      const parts = await audienceUserIds(ev.id, "PARTICIPANT");
      const list = sessions.map((s) => `${s.title} (${s.startsAt.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" })}, ${s.location})`).join("; ");
      n = await notifyUsers(parts, { ...base, title: "Yarın eğitiminiz var", body: `Yarınki eğitimler: ${list}`, link: `/panel/e/${ev.id}/egitimler` });
    } else if (d.kind === "NO_GAME") {
      const teams = await db.team.findMany({ where: { eventId: ev.id }, include: { game: { include: { _count: { select: { submissions: true } } } }, members: { where: { leftAt: null }, select: { userId: true } } } });
      const ids = teams.filter((t) => !t.game || t.game._count.submissions === 0).flatMap((t) => t.members.map((m) => m.userId));
      n = await notifyUsers(ids, { ...base, title: "Oyununuzu henüz teslim etmediniz", body: "Takımınız için oyun teslimi bulunamadı. Teslim süresi dolmadan oyununuzu yükleyin.", link: `/panel/e/${ev.id}/oyun` });
    } else {
      const games = await db.game.findMany({ where: { eventId: ev.id }, select: { id: true } });
      const jury = await audienceUserIds(ev.id, "JURY");
      const subs = await db.juryReview.groupBy({ by: ["juryId"], where: { gameId: { in: games.map((g) => g.id) }, status: "SUBMITTED", juryId: { in: jury } }, _count: { _all: true } });
      const done = new Map(subs.map((s) => [s.juryId, s._count._all]));
      const lacking = jury.filter((j) => (done.get(j) ?? 0) < games.length);
      if (!games.length) throw new AppError("Değerlendirilecek oyun yok.");
      n = await notifyUsers(lacking, { ...base, title: "Jüri değerlendirmeniz eksik", body: "Tamamlamadığınız oyun değerlendirmeleri var. Lütfen değerlendirmelerinizi gönderin.", link: `/panel/e/${ev.id}/juri` });
    }
    await audit({ actorId: ctx.user.id, eventId: ev.id, action: "REMINDER_SENT", entity: "Event", entityId: ev.id, data: { kind: d.kind, recipients: n } });
    revalidatePath(`/panel/e/${ev.id}/duyurular`);
    return { ok: true, message: n ? `${n} kişiye hatırlatma gönderildi.` : "Hatırlatılacak kimse yok (ya da kısa süre önce zaten gönderildi)." };
  });
}
