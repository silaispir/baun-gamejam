import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { safeAction, AppError, NotFoundError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { fmtMoney } from "@/lib/format";

type R = ActionResult<unknown>;

// ───────── Yardımcılar (action değil) ─────────

export const payoutAmount = (minutes: number, hourlyRate: number) => Math.round((minutes * hourlyRate) / 60);

/** "125,50" / "125.5" → kuruş. */
export function tlToKurus(s: string): number {
  const n = Number(String(s).trim().replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100000) throw new AppError("Saatlik ücret 0 ile 100.000 TL arasında geçerli bir tutar olmalı.");
  return Math.round(n * 100);
}

/**
 * Tarife önceliği: (oturum + kişi) > (kişi) > (rol varsayılanı). Eğitmen ve yardımcı eğitmen tarifeleri bağımsızdır (role göre).
 * Tarife bulunamazsa null.
 */
export async function resolveHourlyRate(eventId: string, sessionId: string, userId: string, role: string): Promise<number | null> {
  const cards = await db.rateCard.findMany({
    where: { eventId, role, OR: [{ userId, sessionId }, { userId, sessionId: null }, { userId: null, sessionId: null }] },
    orderBy: { createdAt: "desc" },
  });
  const pick = cards.find((c) => c.userId === userId && c.sessionId === sessionId) ?? cards.find((c) => c.userId === userId && c.sessionId === null) ?? cards.find((c) => c.userId === null && c.sessionId === null);
  return pick ? pick.hourlyRate : null;
}

/**
 * Onaylı gerçekleşen süreye göre hakedişleri oluşturur/günceller.
 * Yalnızca PENDING kayıtlar yeniden hesaplanır; APPROVED/PAID kayıtlara DOKUNULMAZ (anlık görüntü korunur).
 */
export async function syncPayouts(sessionId: string) {
  const s = await db.trainingSession.findUnique({ where: { id: sessionId }, include: { staff: true } });
  const res = { created: 0, updated: 0, locked: 0, missingRate: 0 };
  if (!s || s.actualMinutes == null || !s.actualApprovedAt) return res;
  for (const st of s.staff) {
    const rate = await resolveHourlyRate(s.eventId, s.id, st.userId, st.role);
    if (rate == null) res.missingRate++;
    const hourlyRate = rate ?? 0;
    const data = { role: st.role, minutes: s.actualMinutes, hourlyRate, amount: payoutAmount(s.actualMinutes, hourlyRate) };
    const upd = await db.payout.updateMany({ where: { sessionId: s.id, userId: st.userId, status: "PENDING" }, data });
    if (upd.count === 1) { res.updated++; continue; }
    const existing = await db.payout.findUnique({ where: { sessionId_userId: { sessionId: s.id, userId: st.userId } } });
    if (existing) { res.locked++; continue; }
    try {
      await db.payout.create({ data: { sessionId: s.id, userId: st.userId, status: "PENDING", ...data } });
      res.created++;
    } catch (e) {
      if (!(e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002")) throw e;
    }
  }
  return res;
}

const paths = (eventId: string) => {
  revalidatePath(`/panel/e/${eventId}/ucretler`);
  revalidatePath(`/panel/e/${eventId}/hakedis`);
  revalidatePath(`/panel/e/${eventId}/egitimler`, "layout");
};

// ───────── Tarifeler ─────────

export async function saveRateCard(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), id: z.string().optional(), role: z.enum(["INSTRUCTOR", "ASSISTANT"], { message: "Rol seçin." }),
      userId: z.string().optional(), sessionId: z.string().optional(), hourlyTl: z.string().min(1, "Saatlik ücret gerekli."),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const userId = d.userId || null;
    const sessionId = d.sessionId || null;
    if (sessionId && !userId) throw new AppError("Oturuma özel tarife için kişi seçmelisiniz.");
    if (userId) {
      const r = await db.eventRole.findFirst({ where: { eventId: d.eventId, userId, role: d.role, active: true } });
      if (!r) throw new AppError("Seçilen kişi bu etkinlikte bu role sahip değil.");
    }
    if (sessionId) {
      const s = await db.trainingSession.findUnique({ where: { id: sessionId }, select: { eventId: true } });
      if (!s || s.eventId !== d.eventId) throw new NotFoundError("Oturum bulunamadı.");
    }
    const hourlyRate = tlToKurus(d.hourlyTl);
    const dup = await db.rateCard.findFirst({ where: { eventId: d.eventId, role: d.role, userId, sessionId, ...(d.id ? { NOT: { id: d.id } } : {}) } });
    if (dup) throw new AppError("Bu kapsam için zaten bir tarife var; mevcut tarifeyi düzenleyin.");
    if (d.id) {
      const old = await db.rateCard.findUnique({ where: { id: d.id } });
      if (!old || old.eventId !== d.eventId) throw new NotFoundError("Tarife bulunamadı.");
      await db.rateCard.update({ where: { id: d.id }, data: { role: d.role, userId, sessionId, hourlyRate } });
      await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "RATECARD_UPDATE", entity: "RateCard", entityId: d.id, data: { old: old.hourlyRate, new: hourlyRate } });
    } else {
      const c = await db.rateCard.create({ data: { eventId: d.eventId, role: d.role, userId, sessionId, hourlyRate } });
      await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "RATECARD_CREATE", entity: "RateCard", entityId: c.id, data: { hourlyRate } });
    }
    paths(d.eventId);
    return { ok: true, message: "Tarife kaydedildi. Onaylı hakedişler etkilenmez; bekleyenler için “Bekleyenleri yeniden hesapla” kullanın." };
  });
}

export async function deleteRateCard(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), id: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const c = await db.rateCard.findUnique({ where: { id: d.id } });
    if (!c || c.eventId !== d.eventId) throw new NotFoundError("Tarife bulunamadı.");
    await db.rateCard.delete({ where: { id: c.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "RATECARD_DELETE", entity: "RateCard", entityId: c.id });
    paths(d.eventId);
    return { ok: true, message: "Tarife silindi (mevcut hakedişler korunur)." };
  });
}

// ───────── Gerçekleşen süre onayı ve hakediş üretimi ─────────

export async function approveActualMinutes(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), sessionId: z.string().min(1),
      minutes: z.coerce.number().int().min(1, "Süre en az 1 dk.").max(1440, "Süre en fazla 1440 dk."),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const s = await db.trainingSession.findUnique({ where: { id: d.sessionId } });
    if (!s || s.eventId !== d.eventId) throw new NotFoundError("Oturum bulunamadı.");
    if (s.startsAt > new Date()) throw new AppError("Oturum henüz başlamadı; gerçekleşen süre girilemez.");
    await db.trainingSession.update({ where: { id: s.id }, data: { actualMinutes: d.minutes, actualApprovedAt: new Date(), actualApprovedById: ctx.user.id } });
    const r = await syncPayouts(s.id);
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ACTUAL_MINUTES_APPROVE", entity: "TrainingSession", entityId: s.id, data: { old: s.actualMinutes, new: d.minutes, payouts: r } });
    paths(d.eventId);
    revalidatePath(`/panel/e/${d.eventId}/egitimler/${s.id}`);
    const notes: string[] = [];
    if (r.locked) notes.push(`${r.locked} onaylı/ödenmiş hakediş değişmedi (gerekirse “düzeltme” kullanın)`);
    if (r.missingRate) notes.push(`${r.missingRate} kişi için tarife bulunamadı, 0 TL olarak oluşturuldu — tarife ekleyip yeniden hesaplayın`);
    return { ok: true, message: `Süre onaylandı: ${r.created} hakediş oluşturuldu, ${r.updated} güncellendi.${notes.length ? " " + notes.join("; ") + "." : ""}` };
  });
}

export async function recalcPending(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), sessionId: z.string().optional() }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const sessions = await db.trainingSession.findMany({ where: { eventId: d.eventId, actualApprovedAt: { not: null }, ...(d.sessionId ? { id: d.sessionId } : {}) }, select: { id: true } });
    let created = 0, updated = 0, missing = 0;
    for (const s of sessions) { const r = await syncPayouts(s.id); created += r.created; updated += r.updated; missing += r.missingRate; }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "PAYOUT_RECALC", entity: "Payout", data: { created, updated } });
    paths(d.eventId);
    return { ok: true, message: `${updated} bekleyen hakediş yeniden hesaplandı, ${created} yeni oluşturuldu.${missing ? ` ${missing} kişi için tarife yok.` : ""}` };
  });
}

// ───────── Hakediş durum geçişleri ─────────

async function loadPayout(eventId: string, payoutId: string) {
  const p = await db.payout.findUnique({ where: { id: payoutId }, include: { session: { select: { eventId: true, title: true } } } });
  if (!p || p.session.eventId !== eventId) throw new NotFoundError("Hakediş bulunamadı.");
  return p;
}

export async function approvePayout(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), payoutId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const p = await loadPayout(d.eventId, d.payoutId);
    // Onay + bildirim + denetim kaydı TEK transaction: denetim kaydı yazılamazsa onay da geri alınır
    await db.$transaction(async (tx) => {
      const r = await tx.payout.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "APPROVED" } });
      if (r.count !== 1) throw new AppError("Hakediş zaten onaylanmış veya durumu değişmiş.");
      await tx.notification.create({ data: { userId: p.userId, title: "Hakedişiniz onaylandı", body: `«${p.session.title}» için ${fmtMoney(p.amount)} hakediş onaylandı.`, link: `/panel/e/${d.eventId}/hakedis` } });
      await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "PAYOUT_APPROVE", entity: "Payout", entityId: p.id, data: { amount: p.amount } }, tx);
    });
    paths(d.eventId);
    return { ok: true, message: "Hakediş onaylandı." };
  });
}

export async function approveAllPending(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const pend = await db.payout.findMany({ where: { status: "PENDING", session: { eventId: d.eventId } }, select: { id: true, userId: true, amount: true } });
    const n = await db.$transaction(async (tx) => {
      let k = 0;
      for (const p of pend) {
        const r = await tx.payout.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "APPROVED" } });
        k += r.count;
      }
      await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "PAYOUT_APPROVE_ALL", entity: "Payout", data: { count: k } }, tx);
      return k;
    });
    paths(d.eventId);
    return { ok: true, message: `${n} hakediş onaylandı.` };
  });
}

export async function markPaid(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), payoutId: z.string().min(1),
      paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ödeme tarihi gerekli."),
      paymentNote: z.string().trim().min(3, "Ödeme açıklaması zorunlu.").max(300),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const p = await loadPayout(d.eventId, d.payoutId);
    const paidAt = new Date(`${d.paidAt}T12:00:00+03:00`);
    if (isNaN(paidAt.getTime()) || paidAt.getTime() > Date.now() + 864e5) throw new AppError("Ödeme tarihi geçersiz veya gelecekte.");
    await db.$transaction(async (tx) => {
      const r = await tx.payout.updateMany({ where: { id: p.id, status: "APPROVED" }, data: { status: "PAID", paidAt, paymentNote: d.paymentNote } });
      if (r.count !== 1) throw new AppError("Yalnızca onaylanmış hakediş ödendi olarak işaretlenebilir.");
      await tx.notification.create({ data: { userId: p.userId, title: "Hakedişiniz ödendi", body: `«${p.session.title}» için ${fmtMoney(p.amount)} ödeme yapıldı.`, link: `/panel/e/${d.eventId}/hakedis` } });
      await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "PAYOUT_PAID", entity: "Payout", entityId: p.id, data: { amount: p.amount } }, tx);
    });
    paths(d.eventId);
    return { ok: true, message: "Ödendi olarak işaretlendi." };
  });
}

/** Onaylı (APPROVED) hakedişin ayrı, gerekçeli ve denetim kayıtlı düzeltmesi. PAID düzeltilemez. */
export async function correctPayout(_: R | null, fd: FormData): Promise<R> {
  "use server";
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1), payoutId: z.string().min(1),
      minutes: z.coerce.number().int().min(0, "Süre negatif olamaz.").max(1440),
      hourlyTl: z.string().min(1, "Saatlik ücret gerekli."),
      reason: z.string().trim().min(5, "Düzeltme gerekçesi zorunlu (en az 5 karakter).").max(500),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const p = await loadPayout(d.eventId, d.payoutId);
    if (p.status === "PAID") throw new AppError("Ödenmiş hakediş düzeltilemez.");
    if (p.status !== "APPROVED") throw new AppError("Bekleyen hakediş için “yeniden hesapla” kullanın; düzeltme yalnızca onaylı hakedişler içindir.");
    const hourlyRate = tlToKurus(d.hourlyTl);
    const amount = payoutAmount(d.minutes, hourlyRate);
    if (p.minutes === d.minutes && p.hourlyRate === hourlyRate) throw new AppError("Değer değişmedi.");
    // Düzeltme + gerekçeli denetim kaydı + bildirim TEK transaction: kayıtsız (izlenemeyen) düzeltme oluşamaz
    await db.$transaction(async (tx) => {
      const r = await tx.payout.updateMany({ where: { id: p.id, status: "APPROVED" }, data: { minutes: d.minutes, hourlyRate, amount } });
      if (r.count !== 1) throw new AppError("Hakediş durumu değişmiş; sayfayı yenileyin.");
      await audit({
        actorId: ctx.user.id, eventId: d.eventId, action: "PAYOUT_CORRECTION", entity: "Payout", entityId: p.id,
        data: { old: { minutes: p.minutes, hourlyRate: p.hourlyRate, amount: p.amount }, new: { minutes: d.minutes, hourlyRate, amount }, reason: d.reason },
      }, tx);
      await tx.notification.create({ data: { userId: p.userId, title: "Hakedişiniz düzeltildi", body: `«${p.session.title}» hakedişi ${fmtMoney(p.amount)} → ${fmtMoney(amount)} olarak düzeltildi. Gerekçe: ${d.reason}`, link: `/panel/e/${d.eventId}/hakedis` } });
    });
    paths(d.eventId);
    return { ok: true, message: `Düzeltildi: ${fmtMoney(p.amount)} → ${fmtMoney(amount)}.` };
  });
}
