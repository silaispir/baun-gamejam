"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { requireTeamAccess } from "@/lib/authz";
import { formObj } from "@/lib/validators";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";

type R = Promise<ActionResult<unknown>>;
const STAFF = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"] as const;
const NEXT: Record<string, string[]> = { OPEN: ["IN_PROGRESS", "RESOLVED"], IN_PROGRESS: ["RESOLVED"], RESOLVED: ["IN_PROGRESS"] };

/** Takım üyesi destek talebi açar. */
export async function createTicket(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string(), teamId: z.string(),
      title: z.string().trim().min(5, "Başlık en az 5 karakter olmalı.").max(120, "Başlık en fazla 120 karakter olabilir."),
      body: z.string().trim().min(10, "Açıklama en az 10 karakter olmalı.").max(2000, "Açıklama en fazla 2000 karakter olabilir."),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["PARTICIPANT"]);
    assertNotArchived(ctx.event);
    const { team, isMember } = await requireTeamAccess(d.teamId);
    if (!isMember || team.eventId !== d.eventId) throw new AppError("Bu takım için talep açamazsınız.", 403);
    await rateLimit(`ticket:${ctx.user.id}`, 10, 3600);
    const open = await db.supportTicket.count({ where: { teamId: team.id, status: { not: "RESOLVED" } } });
    if (open >= 10) throw new AppError("En fazla 10 açık talebiniz olabilir. Önce mevcut talepler çözülmeli.");
    const t = await db.supportTicket.create({ data: { eventId: d.eventId, teamId: team.id, authorId: ctx.user.id, title: d.title, body: d.body } });
    const staff = await db.eventRole.findMany({ where: { eventId: d.eventId, role: { in: [...STAFF] }, active: true }, select: { userId: true } });
    const ids = [...new Set(staff.map((s) => s.userId))];
    if (ids.length) await db.notification.createMany({ data: ids.map((userId) => ({ userId, title: "Yeni destek talebi", body: `${team.name}: ${d.title}`, link: `/panel/e/${d.eventId}/destek` })) });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TICKET_CREATE", entity: "SupportTicket", entityId: t.id });
    revalidatePath(`/panel/e/${d.eventId}/takim`); revalidatePath(`/panel/e/${d.eventId}/destek`);
    return { ok: true, message: "Destek talebiniz iletildi." };
  });
}

async function loadTicket(eventId: string, ticketId: string) {
  const t = await db.supportTicket.findFirst({ where: { id: ticketId, eventId }, include: { team: { select: { name: true } } } });
  if (!t) throw new AppError("Talep bulunamadı.", 404);
  return t;
}
async function notifyTeam(teamId: string, eventId: string, title: string, body: string) {
  const members = await db.teamMember.findMany({ where: { teamId, leftAt: null }, select: { userId: true } });
  if (members.length) await db.notification.createMany({ data: members.map((m) => ({ userId: m.userId, title, body, link: `/panel/e/${eventId}/takim` })) });
}

export async function claimTicket(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), ticketId: z.string() }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, STAFF);
    assertNotArchived(ctx.event);
    const t = await loadTicket(d.eventId, d.ticketId);
    if (t.status === "RESOLVED") throw new AppError("Çözülmüş talep üstlenilemez.");
    const r = await db.supportTicket.updateMany({ where: { id: t.id, status: { not: "RESOLVED" } }, data: { assignedToId: ctx.user.id, status: t.status === "OPEN" ? "IN_PROGRESS" : t.status } });
    if (r.count !== 1) throw new AppError("Talep güncellenemedi.");
    if (t.status === "OPEN") await notifyTeam(t.teamId, d.eventId, "Destek talebiniz işleme alındı", t.title);
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TICKET_CLAIM", entity: "SupportTicket", entityId: t.id });
    revalidatePath(`/panel/e/${d.eventId}/destek`); revalidatePath(`/panel/e/${d.eventId}/takim`);
    return { ok: true, message: "Talebi üstlendiniz." };
  });
}

export async function respondTicket(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string(), ticketId: z.string(),
      response: z.string().trim().max(2000, "Yanıt en fazla 2000 karakter olabilir.").optional(),
      status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, STAFF);
    assertNotArchived(ctx.event);
    const t = await loadTicket(d.eventId, d.ticketId);
    const response = d.response || null;
    const statusChanged = d.status !== t.status;
    if (statusChanged && !NEXT[t.status]?.includes(d.status)) throw new AppError("Durum yalnızca Açık → İşlemde → Çözüldü yönünde ilerletilebilir.");
    if (!response && !statusChanged) throw new AppError("Yanıt yazın veya durumu değiştirin.");
    if (d.status === "RESOLVED" && !response && !t.response) throw new AppError("Çözüldü olarak işaretlemek için bir yanıt yazın.");
    const r = await db.supportTicket.updateMany({
      where: { id: t.id, status: t.status },
      data: { response: response ?? t.response, status: d.status, assignedToId: t.assignedToId ?? ctx.user.id },
    });
    if (r.count !== 1) throw new AppError("Talep başka biri tarafından güncellendi; sayfayı yenileyin.");
    await notifyTeam(t.teamId, d.eventId, d.status === "RESOLVED" ? "Destek talebiniz çözüldü" : "Destek talebinize yanıt var", t.title);
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TICKET_RESPOND", entity: "SupportTicket", entityId: t.id, data: { from: t.status, to: d.status } });
    revalidatePath(`/panel/e/${d.eventId}/destek`); revalidatePath(`/panel/e/${d.eventId}/takim`);
    return { ok: true, message: "Talep güncellendi, takıma bildirim gönderildi." };
  });
}
