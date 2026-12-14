/**
 * Sunucu süreci açılırken bir kez çalışır (Next.js instrumentation). Yalnızca Node.js çalışma zamanında
 * süreç içi zamanlayıcıyı başlatır: planlı duyurular, davet süresi/yedek çağrısı ve e-posta kuyruğu
 * CRON_INTERVAL_MIN (varsayılan 5) dakikada bir işlenir. Ayrıntı: src/server/cron.ts
 */
export async function register() {
  // Koşul bu biçimde kalmalı: edge derlemesinde Node'a özgü modüllerin (Prisma, nodemailer) pakete girmemesi buna bağlı
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    try {
      const { startScheduler } = await import("./server/cron");
      startScheduler();
    } catch (e) {
      console.error("[cron] zamanlayıcı başlatılamadı:", e instanceof Error ? e.message : "unknown");
    }
  }
}
