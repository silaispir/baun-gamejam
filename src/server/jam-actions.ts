"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj, dateInput } from "@/lib/validators";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { submissionDeadline } from "@/server/jam";

type R = Promise<ActionResult<unknown>>;
const opt = (v: string | undefined) => (v && v.trim() ? v : null);

export async function saveJamSettings(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const o = formObj(fd);
    const d = z.object({
      eventId: z.string(),
      jamTheme: z.string().trim().max(200, "Tema en fazla 200 karakter olabilir.").optional(),
      jamRules: z.string().max(10000, "Kurallar en fazla 10000 karakter olabilir.").optional(),
    }).parse(o);
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const revealRaw = opt(o.themeRevealAt), deadlineRaw = opt(o.submissionDeadline);
    const themeRevealAt = revealRaw ? dateInput.parse(revealRaw) : null;
    const deadline = deadlineRaw ? dateInput.parse(deadlineRaw) : null;
    if (deadline && deadline <= ctx.event.jamStart) throw new AppError("Teslim son tarihi jam başlangıcından sonra olmalı.");
    await db.event.update({ where: { id: d.eventId }, data: { jamTheme: d.jamTheme || null, themeRevealAt, jamRules: d.jamRules ?? "", submissionDeadline: deadline } });
    // Tema metni denetim kaydına yazılmaz (açıklanmadan sızmasın)
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "JAM_SETTINGS_SAVE", entity: "Event", entityId: d.eventId, data: { themeSet: !!d.jamTheme, themeRevealAt, submissionDeadline: deadline } });
    revalidatePath(`/panel/e/${d.eventId}/jam`); revalidatePath(`/panel/e/${d.eventId}/takim`);
    return { ok: true, message: "Jam ayarları kaydedildi." };
  });
}

export async function extendDeadline(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), newDeadline: dateInput, reason: z.string().trim().min(5, "Gerekçe en az 5 karakter olmalı.").max(300) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const old = submissionDeadline(ctx.event);
    if (d.newDeadline <= old) throw new AppError("Yeni tarih mevcut teslim son tarihinden sonra olmalı.");
    await db.event.update({ where: { id: d.eventId }, data: { submissionDeadline: d.newDeadline } });
    const parts = await db.eventRole.findMany({ where: { eventId: d.eventId, role: "PARTICIPANT", active: true }, select: { userId: true } });
    const when = d.newDeadline.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long", timeStyle: "short" });
    await db.notification.createMany({ data: parts.map((p) => ({ userId: p.userId, title: "Teslim süresi uzatıldı", body: `Yeni teslim son tarihi: ${when}. Gerekçe: ${d.reason}`, link: `/panel/e/${d.eventId}/oyun` })) });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "JAM_DEADLINE_EXTEND", entity: "Event", entityId: d.eventId, data: { from: old, to: d.newDeadline, reason: d.reason, notified: parts.length } });
    revalidatePath(`/panel/e/${d.eventId}/jam`);
    return { ok: true, message: `Süre uzatıldı; ${parts.length} katılımcıya bildirim gönderildi.` };
  });
}
