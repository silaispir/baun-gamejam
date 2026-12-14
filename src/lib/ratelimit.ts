import { db } from "./db";
import { AppError } from "./errors";

const isP2002 = (e: unknown) => !!e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002";

/**
 * DB tabanlı sabit pencere hız sınırlayıcı (tek sunucu/çok sunucu fark etmeksizin tutarlı).
 * ATOMİK: "oku → karar ver → yaz" yoktur; her adım tek bir koşullu UPDATE/INSERT'tir, bu yüzden eş zamanlı
 * istekler sınırı aşamaz (sayaç yalnızca `count < limit` iken artar).
 */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowSec * 1000);
  // 1) Pencere dolmuşsa sıfırla (eş zamanlı isteklerden yalnızca biri kazanır, diğerleri 2. adımda artırır)
  if ((await db.rateLimit.updateMany({ where: { key, windowStart: { lt: cutoff } }, data: { count: 1, windowStart: now } })).count === 1) return;
  // 2) Pencere içinde ve sınırın altındaysa artır
  const bump = () => db.rateLimit.updateMany({ where: { key, windowStart: { gte: cutoff }, count: { lt: limit } }, data: { count: { increment: 1 } } });
  if ((await bump()).count === 1) return;
  // 3) Kayıt yok ya da sınır dolu: kaydı (sayaç 0) garantile ve bir kez daha koşullu artır
  await db.rateLimit.upsert({ where: { key }, create: { key, count: 0, windowStart: now }, update: {} }).catch((e) => { if (!isP2002(e)) throw e; });
  if ((await bump()).count === 1) return;
  throw new AppError("Çok fazla deneme yaptınız. Lütfen biraz sonra tekrar deneyin.", 429);
}

/**
 * Route handler'lar için: sınır aşıldıysa 429 yanıtı, değilse null döner.
 * Sayaç yazılamazsa (ör. veritabanı meşgul) istek engellenmez — statik dosya servisi hız sınırlayıcı yüzünden çökmemeli.
 */
export async function limitOr429(key: string, limit: number, windowSec: number, headers: Record<string, string> = {}): Promise<Response | null> {
  try {
    await rateLimit(key, limit, windowSec);
    return null;
  } catch (e) {
    if (e instanceof AppError && e.status === 429) {
      return new Response("Çok fazla istek. Lütfen biraz sonra tekrar deneyin.", { status: 429, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8", "Retry-After": String(windowSec), "Cache-Control": "no-store" } });
    }
    console.error("[ratelimit]", e instanceof Error ? e.message : "unknown");
    return null;
  }
}
