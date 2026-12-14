import "server-only";
// NOT: Bilerek "use server" DEĞİLDİR — yalnızca /api/cron (token korumalı) ve süreç içi zamanlayıcı (src/instrumentation.ts) çağırır.
import { db } from "@/lib/db";
import { processOutbox } from "@/lib/mail";
import { dispatchDueAnnouncements } from "./notify-core";
import { countOccupied, expireInvitations, inviteNextFromWaitlist } from "./invitations";

export type CronResult = { events: number; announcements: number; invitationsExpired: number; waitlistInvited: number; emailsSent: number; emailsFailed: number; errors: number; ms: number };

let running: Promise<CronResult> | null = null;

/**
 * Zamanlanmış işler (kimse sayfa açmasa da çalışmalı):
 *  1. Zamanı gelen planlı duyuruların dağıtımı (bildirim + isteğe bağlı e-posta)
 *  2. Süresi dolan katılım davetlerinin EXPIRED yapılması ve BOŞALAN kontenjan kadar yedeğin sıradan davet edilmesi
 *  3. E-posta kuyruğu: bekleyen ve yeniden denenecek (üstel bekleme) iletilerin gönderimi
 * Tüm adımlar idempotenttir (koşullu updateMany ile sahiplenme) — HTTP tetikleyici ve süreç içi zamanlayıcı aynı anda
 * çalışsa bile çift bildirim/e-posta/davet oluşmaz. Bir etkinlikteki hata diğerlerini durdurmaz; asla fırlatmaz.
 */
export function runScheduledJobs(): Promise<CronResult> {
  // Aynı süreçte üst üste binen çalıştırmalar tek işe bağlanır
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run(): Promise<CronResult> {
  const t0 = Date.now();
  const r: CronResult = { events: 0, announcements: 0, invitationsExpired: 0, waitlistInvited: 0, emailsSent: 0, emailsFailed: 0, errors: 0, ms: 0 };
  const fail = (step: string, e: unknown) => { r.errors++; console.error(`[cron] ${step}:`, e instanceof Error ? e.message : "unknown"); };
  try {
    const events = await db.event.findMany({ where: { status: { not: "ARCHIVED" } }, select: { id: true, status: true } });
    r.events = events.length;
    for (const ev of events) {
      try { r.announcements += await dispatchDueAnnouncements(ev.id); } catch (e) { fail("duyuru", e); }
      try {
        // Kategori bazında kaç davetin süresi dolacağını önceden say: yalnızca bu kadar yedek çağrılır
        // (organizatörün bilerek boş bıraktığı kontenjan kendiliğinden doldurulmaz).
        const due = await db.invitation.findMany({ where: { status: "PENDING", deadline: { lt: new Date() }, application: { eventId: ev.id } }, select: { application: { select: { category: true } } } });
        if (!due.length) continue;
        r.invitationsExpired += await expireInvitations(ev.id);
        if (ev.status !== "PUBLISHED") continue;
        const quotas = await db.event.findUnique({ where: { id: ev.id }, select: { programmerQuota: true, designerQuota: true } });
        for (const cat of ["PROGRAMMER", "DESIGNER"] as const) {
          let slots = due.filter((d) => d.application.category === cat).length;
          const quota = cat === "PROGRAMMER" ? quotas?.programmerQuota ?? 0 : quotas?.designerQuota ?? 0;
          while (slots-- > 0 && (await countOccupied(db, ev.id, cat)) < quota) {
            if ((await db.application.count({ where: { eventId: ev.id, category: cat, status: "WAITLIST" } })) === 0) break;
            try { await inviteNextFromWaitlist(ev.id, cat, null); r.waitlistInvited++; } catch (e) { fail("yedek daveti", e); break; }
          }
        }
      } catch (e) { fail("davet", e); }
    }
    // Kuyruk: tek çalıştırmada en çok 5 parti (100 ileti) — uzun SMTP kesintisinde iş birikmez, sonraki tur devam eder
    for (let i = 0; i < 5; i++) {
      const o = await processOutbox(20);
      r.emailsSent += o.sent; r.emailsFailed += o.failed;
      if (o.sent + o.failed < 20) break;
    }
  } catch (e) { fail("genel", e); }
  r.ms = Date.now() - t0;
  return r;
}

/** Süreç içi zamanlayıcı. Bir kez başlar (HMR/yeniden içe aktarmada çoğalmaz), asla fırlatmaz, süreci açık tutmaz (unref). */
export function startScheduler() {
  const g = globalThis as typeof globalThis & { __gjCron?: ReturnType<typeof setInterval> };
  if (g.__gjCron) return;
  const raw = Number(process.env.CRON_INTERVAL_MIN ?? "5");
  const min = Number.isFinite(raw) ? raw : 5;
  if (min <= 0) return; // 0: süreç içi zamanlayıcı kapalı (yalnızca /api/cron)
  const tick = () => { runScheduledJobs().catch(() => undefined); };
  g.__gjCron = setInterval(tick, Math.max(1, min) * 60_000);
  g.__gjCron.unref?.();
  setTimeout(tick, 30_000).unref?.(); // açılıştan kısa süre sonra ilk tur (uyuyan servis uyandığında birikenler)
}
