import { sha256, safeEqual } from "@/lib/crypto";
import { limitOr429 } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request";
import { runScheduledJobs } from "@/server/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Zamanlanmış işler tetikleyicisi (harici cron: Render Cron Job, GitHub Actions, cron-job.org, sistem crontab'ı).
 * Kimlik: `Authorization: Bearer <CRON_SECRET>` (veya `X-Cron-Secret`) — sabit zamanlı karşılaştırma. Token URL'de taşınmaz.
 * CRON_SECRET tanımlı değilse uç nokta kapalıdır (her istek 401). Oturum çerezi kullanılmaz.
 */
async function handle(req: Request) {
  const limited = await limitOr429(`cron:${await clientIp()}`, 12, 60);
  if (limited) return limited;
  const secret = process.env.CRON_SECRET ?? "";
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? req.headers.get("x-cron-secret") ?? "";
  // Uzunluk sızdırmamak için özetler karşılaştırılır
  if (secret.length < 16 || !given || !safeEqual(sha256(given), sha256(secret))) return json({ error: "Yetkisiz" }, 401);
  return json({ ok: true, ...(await runScheduledJobs()) });
}

export const GET = handle;
export const POST = handle;
