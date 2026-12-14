"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { queueEmail, kickOutbox } from "@/lib/mail";
import { appUrl } from "@/lib/app-url";
import { effectiveFinalVersion } from "./game-utils";
import { eligibleGames, loadResults } from "./results";

type R = Promise<ActionResult<unknown>>;
type Prev = ActionResult<unknown> | null;
const idSchema = z.string().min(1).max(60);

async function organizerGuard(eventId: string) {
  const ctx = await eventAction(eventId, ["ORGANIZER"]);
  assertNotArchived(ctx.event);
  return ctx;
}
const juryPath = (eventId: string) => `/panel/e/${eventId}/juri-yonetim`;

/* ----------------------------- Jüri değerlendirmesi ----------------------------- */

/** Jüri yalnızca KENDİ puanlarını yazar (juryId = oturumdaki kullanıcı); SUBMITTED değerlendirme değiştirilemez. */
export async function saveReview(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const d = z.object({
      eventId: idSchema, gameId: idSchema,
      intent: z.enum(["draft", "submit"]),
      feedback: z.string().trim().max(4000, "Geri bildirim en fazla 4000 karakter.").default(""),
    }).parse(raw);
    const ctx = await eventAction(d.eventId, ["JURY"]);
    assertNotArchived(ctx.event);
    if (ctx.event.resultsPublished) throw new AppError("Sonuçlar yayınlandı; değerlendirme değiştirilemez.");
    const juryId = ctx.user.id;

    const game = await db.game.findUnique({ where: { id: d.gameId }, include: { submissions: true } });
    if (!game || game.eventId !== d.eventId) throw new AppError("Oyun bulunamadı.", 404);
    if (effectiveFinalVersion(game, game.submissions, ctx.event) == null) throw new AppError("Bu oyunun jüriye sunulmuş kesin sürümü yok.");

    const criteria = await db.criterion.findMany({ where: { eventId: d.eventId, scope: "JURY" } });
    if (!criteria.length) throw new AppError("Henüz jüri kriteri tanımlanmamış.");
    const scores: { criterionId: string; score: number | null }[] = [];
    for (const c of criteria) {
      const v = (raw[`score_${c.id}`] ?? "").trim();
      if (v === "") {
        if (d.intent === "submit") throw new AppError(`"${c.name}" kriteri için puan girin.`);
        scores.push({ criterionId: c.id, score: null });
        continue;
      }
      const n = Number(v);
      if (!Number.isInteger(n)) throw new AppError(`"${c.name}" puanı tam sayı olmalı.`);
      if (n < c.minScore || n > c.maxScore) throw new AppError(`"${c.name}" puanı ${c.minScore}-${c.maxScore} aralığında olmalı.`);
      scores.push({ criterionId: c.id, score: n });
    }

    await db.$transaction(async (tx) => {
      await tx.juryReview.upsert({
        where: { gameId_juryId: { gameId: d.gameId, juryId } },
        create: { gameId: d.gameId, juryId, status: "DRAFT" },
        update: {},
      });
      // Koşullu güncelleme: yalnızca DRAFT iken yazılır (eşzamanlı gönderimde de tutarlı)
      const upd = await tx.juryReview.updateMany({
        where: { gameId: d.gameId, juryId, status: "DRAFT" },
        data: { feedback: d.feedback || null, ...(d.intent === "submit" ? { status: "SUBMITTED", submittedAt: new Date() } : {}) },
      });
      if (upd.count !== 1) throw new AppError("Gönderilmiş değerlendirme değiştirilemez.", 403);
      for (const s of scores) {
        if (s.score === null) await tx.juryScore.deleteMany({ where: { gameId: d.gameId, juryId, criterionId: s.criterionId } });
        else await tx.juryScore.upsert({
          where: { gameId_juryId_criterionId: { gameId: d.gameId, juryId, criterionId: s.criterionId } },
          create: { gameId: d.gameId, juryId, criterionId: s.criterionId, score: s.score },
          update: { score: s.score },
        });
      }
    });
    await audit({ actorId: juryId, eventId: d.eventId, action: d.intent === "submit" ? "JURY_REVIEW_SUBMIT" : "JURY_REVIEW_DRAFT", entity: "Game", entityId: d.gameId });
    revalidatePath(`/panel/e/${d.eventId}/juri`);
    revalidatePath(`/panel/e/${d.eventId}/juri/${d.gameId}`);
    return { ok: true, message: d.intent === "submit" ? "Değerlendirme gönderildi. Artık değiştirilemez." : "Taslak kaydedildi." };
  });
}

/* ----------------------------------- Kriterler ----------------------------------- */

const criterionSchema = z.object({
  eventId: idSchema,
  id: z.string().optional(),
  name: z.string().trim().min(2, "Kriter adı en az 2 karakter.").max(60),
  weight: z.coerce.number().gt(0, "Ağırlık 0'dan büyük olmalı.").max(100, "Ağırlık en fazla 100."),
  minScore: z.coerce.number().int().min(0).max(1000),
  maxScore: z.coerce.number().int().min(1).max(1000),
  order: z.coerce.number().int().min(0).max(999).default(0),
}).refine((v) => v.minScore < v.maxScore, { message: "Alt puan üst puandan küçük olmalı.", path: ["maxScore"] });

export async function saveCriterion(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = criterionSchema.parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    if (d.id) {
      const c = await db.criterion.findUnique({ where: { id: d.id } });
      if (!c || c.eventId !== d.eventId || c.scope !== "JURY") throw new AppError("Kriter bulunamadı.", 404);
      const scored = await db.juryScore.count({ where: { criterionId: c.id } });
      if (scored > 0 && (c.minScore !== d.minScore || c.maxScore !== d.maxScore)) {
        throw new AppError("Bu kriter için puan girilmiş; puan aralığı değiştirilemez.");
      }
      // Ağırlık, gönderilmiş değerlendirmelerin nihai puanını sessizce değiştirir → gönderim başladıktan sonra kilitlenir
      if (Math.abs(c.weight - d.weight) > 1e-9 && (await db.juryReview.count({ where: { status: "SUBMITTED", game: { eventId: d.eventId } } })) > 0) {
        throw new AppError("Gönderilmiş jüri değerlendirmesi olduğu için kriter ağırlığı değiştirilemez (sonuç puanları değişirdi).");
      }
      await db.criterion.update({ where: { id: c.id }, data: { name: d.name, weight: d.weight, minScore: d.minScore, maxScore: d.maxScore, order: d.order } });
    } else {
      await db.criterion.create({ data: { eventId: d.eventId, scope: "JURY", name: d.name, weight: d.weight, minScore: d.minScore, maxScore: d.maxScore, order: d.order } });
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.id ? "JURY_CRITERION_UPDATE" : "JURY_CRITERION_CREATE", entity: "Criterion", entityId: d.id ?? null });
    revalidatePath(juryPath(d.eventId));
    return { ok: true, message: "Kriter kaydedildi." };
  });
}

export async function deleteCriterion(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: idSchema, id: idSchema }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    const c = await db.criterion.findUnique({ where: { id: d.id } });
    if (!c || c.eventId !== d.eventId || c.scope !== "JURY") throw new AppError("Kriter bulunamadı.", 404);
    if ((await db.juryScore.count({ where: { criterionId: c.id } })) > 0) throw new AppError("Değerlendirmeler başladığı için kriter silinemez.");
    await db.criterion.delete({ where: { id: c.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "JURY_CRITERION_DELETE", entity: "Criterion", entityId: c.id });
    revalidatePath(juryPath(d.eventId));
    return { ok: true, message: "Kriter silindi." };
  });
}

/* ---------------------------------- Hatırlatma ---------------------------------- */

export async function remindJury(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: idSchema }).parse(formObj(fd));
    const ctx = await organizerGuard(eventId);
    await rateLimit(`jury-remind:${eventId}`, 5, 3600);
    const { items } = await eligibleGames(eventId);
    const juries = await db.eventRole.findMany({ where: { eventId, role: "JURY", active: true, user: { isActive: true } }, select: { userId: true, user: { select: { name: true, email: true } } } });
    const submitted = await db.juryReview.findMany({ where: { status: "SUBMITTED", game: { eventId } }, select: { juryId: true, gameId: true } });
    let sent = 0;
    for (const j of juries) {
      const done = new Set(submitted.filter((s) => s.juryId === j.userId).map((s) => s.gameId));
      const missing = items.filter((i) => !done.has(i.game.id)).length;
      if (!missing) continue;
      const body = `${ctx.event.name} için ${missing} oyunun değerlendirmesi tamamlanmadı.`;
      await db.notification.create({ data: { userId: j.userId, title: "Jüri değerlendirmeniz bekleniyor", body, link: `/panel/e/${eventId}/juri` } });
      await queueEmail({
        to: j.user.email, template: "REMINDER", eventId,
        vars: { name: j.user.name, event: ctx.event.name, title: "Jüri değerlendirmeniz bekleniyor", body, link: `${appUrl()}/panel/e/${eventId}/juri` },
        fallbackSubject: "Hatırlatma: {{event}} jüri değerlendirmesi",
        fallbackBody: "Merhaba {{name}},\n\n{{body}}\n\n{{link}}",
      });
      sent++;
    }
    if (sent) kickOutbox();
    await audit({ actorId: ctx.user.id, eventId, action: "JURY_REMIND", entity: "Event", entityId: eventId, data: { sent } });
    return { ok: true, message: sent ? `${sent} jüri üyesine bildirim ve e-posta ile hatırlatma gönderildi.` : "Eksik değerlendirmesi olan jüri üyesi yok." };
  });
}

/* ------------------------------ Ödüller ve oylama ------------------------------ */

export async function saveAward(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: idSchema, id: z.string().optional(),
      name: z.string().trim().min(2, "Ödül adı en az 2 karakter.").max(80),
      rank: z.coerce.number().int().min(1).max(99),
    }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    if (d.id) {
      const a = await db.award.findUnique({ where: { id: d.id } });
      if (!a || a.eventId !== d.eventId) throw new AppError("Ödül bulunamadı.", 404);
      await db.award.update({ where: { id: a.id }, data: { name: d.name, rank: d.rank } });
    } else {
      await db.award.create({ data: { eventId: d.eventId, name: d.name, rank: d.rank } });
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "AWARD_SAVE", entity: "Award", entityId: d.id ?? null });
    revalidatePath(juryPath(d.eventId));
    return { ok: true, message: "Ödül kaydedildi." };
  });
}

export async function deleteAward(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: idSchema, id: idSchema }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    const a = await db.award.findUnique({ where: { id: d.id } });
    if (!a || a.eventId !== d.eventId) throw new AppError("Ödül bulunamadı.", 404);
    await db.award.delete({ where: { id: a.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "AWARD_DELETE", entity: "Award", entityId: a.id });
    revalidatePath(juryPath(d.eventId));
    return { ok: true, message: "Ödül silindi." };
  });
}

export async function assignAward(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: idSchema, id: idSchema, gameId: z.string().default("") }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    const a = await db.award.findUnique({ where: { id: d.id } });
    if (!a || a.eventId !== d.eventId) throw new AppError("Ödül bulunamadı.", 404);
    if (d.gameId) {
      const g = await db.game.findUnique({ where: { id: d.gameId }, select: { eventId: true } });
      if (!g || g.eventId !== d.eventId) throw new AppError("Oyun bulunamadı.", 404);
    }
    await db.award.update({ where: { id: a.id }, data: { gameId: d.gameId || null } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "AWARD_ASSIGN", entity: "Award", entityId: a.id, data: { gameId: d.gameId || null } });
    revalidatePath(juryPath(d.eventId));
    return { ok: true, message: "Ödül ataması güncellendi." };
  });
}

/** İlk 3 sıradaki oyunu 1./2./3. sıra ödüllerine atar; yoksa Birincilik/İkincilik/Üçüncülük ödüllerini oluşturur. */
export async function autoAssignTop3(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: idSchema }).parse(formObj(fd));
    const ctx = await organizerGuard(eventId);
    const { rows } = await loadResults(eventId);
    const ranked = rows.filter((r) => r.score !== null).slice(0, 3);
    if (!ranked.length) throw new AppError("Gönderilmiş jüri değerlendirmesi olmadığı için sıralama yapılamıyor.");
    const names = ["Birincilik", "İkincilik", "Üçüncülük"];
    await db.$transaction(async (tx) => {
      for (const [i, r] of ranked.entries()) {
        const existing = await tx.award.findFirst({ where: { eventId, rank: i + 1 }, orderBy: { id: "asc" } });
        if (existing) await tx.award.update({ where: { id: existing.id }, data: { gameId: r.gameId } });
        else await tx.award.create({ data: { eventId, name: names[i]!, rank: i + 1, gameId: r.gameId } });
      }
    });
    await audit({ actorId: ctx.user.id, eventId, action: "AWARD_AUTO_TOP3", entity: "Event", entityId: eventId });
    revalidatePath(juryPath(eventId));
    return { ok: true, message: `İlk ${ranked.length} oyun ödüllere atandı.` };
  });
}

export async function setVoting(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: idSchema, open: z.enum(["1", "0"]) }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    await db.event.update({ where: { id: d.eventId }, data: { votingOpen: d.open === "1" } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.open === "1" ? "VOTING_OPEN" : "VOTING_CLOSE", entity: "Event", entityId: d.eventId });
    revalidatePath(juryPath(d.eventId));
    revalidatePath("/oyunlar");
    return { ok: true, message: d.open === "1" ? "Halk oylaması açıldı." : "Halk oylaması kapatıldı." };
  });
}

export async function setResultsPublished(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: idSchema, publish: z.enum(["1", "0"]) }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    await db.event.update({ where: { id: d.eventId }, data: { resultsPublished: d.publish === "1" } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.publish === "1" ? "RESULTS_PUBLISH" : "RESULTS_UNPUBLISH", entity: "Event", entityId: d.eventId });
    revalidatePath(juryPath(d.eventId));
    revalidatePath(`/etkinlik/${ctx.event.slug}/sonuclar`);
    return { ok: true, message: d.publish === "1" ? "Sonuçlar yayınlandı (planlanan zamandan itibaren herkese görünür)." : "Sonuçlar gizlendi." };
  });
}

export async function setGamePublished(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: idSchema, gameId: idSchema, publish: z.enum(["1", "0"]) }).parse(formObj(fd));
    const ctx = await organizerGuard(d.eventId);
    const g = await db.game.findUnique({ where: { id: d.gameId }, include: { submissions: { select: { id: true } } } });
    if (!g || g.eventId !== d.eventId) throw new AppError("Oyun bulunamadı.", 404);
    if (d.publish === "1" && !g.submissions.length) throw new AppError("Hiç sürümü olmayan oyun yayınlanamaz.");
    await db.game.update({ where: { id: g.id }, data: { published: d.publish === "1", publishedAt: d.publish === "1" ? new Date() : null } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.publish === "1" ? "GAME_PUBLISH" : "GAME_UNPUBLISH", entity: "Game", entityId: g.id });
    revalidatePath(juryPath(d.eventId));
    revalidatePath("/oyunlar");
    revalidatePath(`/oyun/${g.slug}`);
    return { ok: true, message: d.publish === "1" ? "Oyun yayınlandı." : "Oyun yayından kaldırıldı." };
  });
}
