"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { safeAction, AppError, NotFoundError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { acceptApplication, decideApplication, computeRanking, expireInvitations, inviteNextFromWaitlist } from "@/server/invitations";

type R = Promise<ActionResult<unknown>>;
type Prev = ActionResult<unknown> | null;
const reval = (eventId: string) => { revalidatePath(`/panel/e/${eventId}/secim`); revalidatePath(`/panel/e/${eventId}/basvurular`, "layout"); };

// ───────────────────────── Kriterler ─────────────────────────

const critSchema = z.object({
  eventId: z.string().min(1),
  name: z.string().trim().min(2, "Kriter adı en az 2 karakter.").max(80),
  weight: z.coerce.number({ invalid_type_error: "Ağırlık sayı olmalı." }).gt(0, "Ağırlık 0'dan büyük olmalı.").max(1000, "Ağırlık en fazla 1000."),
  minScore: z.coerce.number().int("Alt sınır tam sayı olmalı.").min(0).max(1000),
  maxScore: z.coerce.number().int("Üst sınır tam sayı olmalı.").min(1).max(1000),
  source: z.enum(["MANUAL", "GITHUB", "GPA", "PROG"]).default("MANUAL"),
  category: z.enum(["ALL", "PROGRAMMER", "DESIGNER"]).default("ALL"),
}).refine((c) => c.minScore < c.maxScore, { message: "Alt sınır, üst sınırdan küçük olmalı.", path: ["maxScore"] });

export async function createCriterion(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = critSchema.parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const last = await db.criterion.findFirst({ where: { eventId: d.eventId, scope: "SELECTION" }, orderBy: { order: "desc" }, select: { order: true } });
    const c = await db.criterion.create({ data: { eventId: d.eventId, scope: "SELECTION", source: d.source, category: d.category, name: d.name, weight: d.weight, minScore: d.minScore, maxScore: d.maxScore, order: (last?.order ?? 0) + 1 } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "CRITERION_CREATED", entity: "Criterion", entityId: c.id });
    reval(d.eventId);
    return { ok: true, message: "Kriter eklendi. Puanları yeniden hesaplamayı unutmayın." };
  });
}

export async function updateCriterion(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const criterionId = z.string().min(1).parse(raw.criterionId);
    const d = critSchema.parse(raw);
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const c = await db.criterion.findUnique({ where: { id: criterionId } });
    if (!c || c.eventId !== d.eventId || c.scope !== "SELECTION") throw new NotFoundError("Kriter bulunamadı.");
    // Verilmiş puanlar yeni aralığın dışında kalıyorsa reddet
    const out = await db.applicationScore.count({ where: { criterionId, OR: [{ score: { lt: d.minScore } }, { score: { gt: d.maxScore } }] } });
    if (out > 0) throw new AppError(`Mevcut ${out} puan yeni aralığın dışında kalıyor; önce aralığı genişletin.`);
    await db.criterion.update({ where: { id: criterionId }, data: { name: d.name, source: d.source, category: d.category, weight: d.weight, minScore: d.minScore, maxScore: d.maxScore } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "CRITERION_UPDATED", entity: "Criterion", entityId: criterionId });
    reval(d.eventId);
    return { ok: true, message: "Kriter güncellendi. Puanları yeniden hesaplayın." };
  });
}

export async function deleteCriterion(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), criterionId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const c = await db.criterion.findUnique({ where: { id: d.criterionId } });
    if (!c || c.eventId !== d.eventId || c.scope !== "SELECTION") throw new NotFoundError("Kriter bulunamadı.");
    await db.criterion.delete({ where: { id: d.criterionId } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "CRITERION_DELETED", entity: "Criterion", entityId: d.criterionId });
    reval(d.eventId);
    return { ok: true, message: "Kriter ve bu kritere verilen puanlar silindi." };
  });
}

// ───────────────────────── Skor hesaplama ─────────────────────────

async function persistScores(eventId: string) {
  const r = await computeRanking(eventId);
  await db.$transaction(r.rows.map((x) => db.application.updateMany({ where: { id: x.id, eventId }, data: { computedScore: x.total } })));
  return r;
}

export async function recomputeScores(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const r = await persistScores(eventId);
    await audit({ actorId: ctx.user.id, eventId, action: "SCORES_RECOMPUTED", entity: "Event", entityId: eventId, data: { count: r.rows.length } });
    reval(eventId);
    return { ok: true, message: `${r.rows.length} başvurunun puanı yeniden hesaplandı.` };
  });
}

export async function applyRecommendation(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    if (ctx.event.status !== "PUBLISHED") throw new AppError("Yalnızca yayındaki etkinlikte seçim uygulanabilir.");
    await expireInvitations(eventId);
    const r = await persistScores(eventId);
    let accepted = 0, waitlisted = 0, failed = 0;
    for (const row of r.rows) {
      if (row.status !== "SUBMITTED" || !row.suggestion) continue;
      try {
        if (row.suggestion === "ASIL") {
          try { await acceptApplication(row.id, ctx.user.id, null, eventId); accepted++; }
          catch (e) {
            if (e instanceof AppError && e.message === "Kontenjan dolu") { await decideApplication(row.id, ctx.user.id, "WAITLIST", null, eventId); waitlisted++; } else throw e;
          }
        } else { await decideApplication(row.id, ctx.user.id, "WAITLIST", null, eventId); waitlisted++; }
      } catch { failed++; }
    }
    await audit({ actorId: ctx.user.id, eventId, action: "RECOMMENDATION_APPLIED", entity: "Event", entityId: eventId, data: { accepted, waitlisted, failed } });
    reval(eventId);
    return { ok: true, message: `Öneri uygulandı: ${accepted} asil, ${waitlisted} yedek${failed ? `, ${failed} işlem başarısız` : ""}.` };
  });
}

// ───────────────────────── Manuel karar ─────────────────────────

export async function manualDecision(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), appId: z.string().min(1), decision: z.enum(["ACCEPTED", "WAITLIST", "REJECTED"], { message: "Geçersiz karar." }),
      reason: z.string().trim().min(5, "Gerekçe en az 5 karakter olmalı (zorunlu).").max(500),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const app = await db.application.findUnique({ where: { id: d.appId }, select: { eventId: true } });
    if (!app || app.eventId !== d.eventId) throw new NotFoundError("Başvuru bulunamadı.");
    if (d.decision === "ACCEPTED") await acceptApplication(d.appId, ctx.user.id, d.reason, d.eventId);
    else await decideApplication(d.appId, ctx.user.id, d.decision, d.reason, d.eventId);
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "MANUAL_DECISION", entity: "Application", entityId: d.appId, data: { decision: d.decision } });
    reval(d.eventId);
    return { ok: true, message: "Karar kaydedildi ve aday bilgilendirildi." };
  });
}

// ───────────────────────── Davetler ─────────────────────────

export async function processExpiredInvitations(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const n = await expireInvitations(eventId);
    reval(eventId);
    return { ok: true, message: n ? `${n} davetin süresi doldu olarak işlendi.` : "Süresi dolan davet yok." };
  });
}

export async function inviteNextWaitlist(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), category: z.enum(["PROGRAMMER", "DESIGNER"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await expireInvitations(d.eventId);
    await inviteNextFromWaitlist(d.eventId, d.category, ctx.user.id);
    reval(d.eventId);
    return { ok: true, message: "Sıradaki yedek aday davet edildi." };
  });
}

/** Etkinliğin tüm başvurularının GitHub özetlerini toplu günceller (4'lü eşzamanlılık, GitHub kesintisinde atlanır). */
export async function refreshAllGithub(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(eventId, ["ORGANIZER"]);
    const { getGithubSummary } = await import("@/server/github");
    const apps = await db.application.findMany({ where: { eventId, github: { not: null } }, select: { id: true, github: true, githubSummary: true } });
    let ok = 0, fail = 0;
    for (let i = 0; i < apps.length; i += 4) {
      const res = await Promise.all(apps.slice(i, i + 4).map((a) => getGithubSummary(a, true).catch(() => ({ summary: null, unavailable: true }))));
      for (const r of res) r.summary && !("unavailable" in r && r.unavailable) ? ok++ : fail++;
    }
    await audit({ actorId: ctx.user.id, eventId, action: "GITHUB_BULK_REFRESH", entity: "Event", entityId: eventId, data: { ok, fail } });
    reval(eventId);
    return { ok: true, message: `${apps.length} GitHub profili tarandı: ${ok} güncellendi${fail ? `, ${fail} başarısız (önbellek kullanılıyor)` : ""}. Puanları yeniden hesaplayın.` };
  });
}
