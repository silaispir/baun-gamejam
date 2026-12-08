import "server-only";
import { db } from "@/lib/db";
import { queueEmail, kickOutbox } from "@/lib/mail";

export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Etkinlikte (aktif rolü olan) hedef kitledeki benzersiz kullanıcı kimlikleri. audience: ALL veya rol adı. */
export async function audienceUserIds(eventId: string, audience: string): Promise<string[]> {
  const rows = await db.eventRole.findMany({
    where: { eventId, active: true, ...(audience === "ALL" ? {} : { role: audience }), user: { isActive: true } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

type NotifyOpts = {
  eventId: string;
  eventName: string;
  title: string;
  body: string;
  link: string; // uygulama içi yol (/panel/...)
  email?: { template: string; subject: string };
  /** Aynı başlık+metin bu süre içinde tekrar gönderilmez (hatırlatma tekrarını önler). */
  dedupeHours?: number;
};

/** Bildirim (+ isteğe bağlı e-posta kuyruğu). Gönderilen kullanıcı sayısını döndürür. */
export async function notifyUsers(userIds: string[], o: NotifyOpts): Promise<number> {
  let ids = [...new Set(userIds)];
  if (!ids.length) return 0;
  if (o.dedupeHours) {
    const since = new Date(Date.now() - o.dedupeHours * 36e5);
    const existing = await db.notification.findMany({ where: { userId: { in: ids }, title: o.title, body: o.body, createdAt: { gte: since } }, select: { userId: true } });
    const skip = new Set(existing.map((e) => e.userId));
    ids = ids.filter((i) => !skip.has(i));
    if (!ids.length) return 0;
  }
  await db.notification.createMany({ data: ids.map((userId) => ({ userId, title: o.title, body: o.body, link: o.link })) });
  if (o.email) {
    const users = await db.user.findMany({ where: { id: { in: ids }, isActive: true }, select: { name: true, email: true } });
    for (const u of users) {
      await queueEmail({
        to: u.email,
        template: o.email.template,
        eventId: o.eventId,
        vars: { name: u.name, event: o.eventName, title: o.title, body: o.body, link: `${appUrl()}${o.link}` },
        fallbackSubject: o.email.subject,
        fallbackBody: "Merhaba {{name}},\n\n{{body}}\n\n{{link}}",
      });
    }
    kickOutbox();
  }
  return ids.length;
}

/**
 * Zamanı gelmiş duyuruları dağıtır. Koşullu updateMany (dispatched:false→true) ile kayıt "sahiplenilir";
 * eş zamanlı iki çağrıdan yalnızca biri count=1 alır → çift bildirim/e-posta oluşmaz.
 */
export async function dispatchDueAnnouncements(eventId: string): Promise<number> {
  const now = new Date();
  const due = await db.announcement.findMany({ where: { eventId, dispatched: false, publishAt: { lte: now } }, orderBy: { publishAt: "asc" } });
  if (!due.length) return 0;
  const event = await db.event.findUnique({ where: { id: eventId }, select: { name: true } });
  let done = 0;
  for (const a of due) {
    const claim = await db.announcement.updateMany({ where: { id: a.id, dispatched: false }, data: { dispatched: true } });
    if (claim.count !== 1) continue;
    const ids = await audienceUserIds(eventId, a.audience);
    await notifyUsers(ids, {
      eventId,
      eventName: event?.name ?? "",
      title: a.title,
      body: a.body.length > 400 ? a.body.slice(0, 397) + "…" : a.body,
      link: `/panel/e/${eventId}/duyurular`,
      email: a.sendEmail ? { template: "ANNOUNCEMENT", subject: `${event?.name ?? "Duyuru"}: ${a.title}` } : undefined,
    });
    done++;
  }
  return done;
}
