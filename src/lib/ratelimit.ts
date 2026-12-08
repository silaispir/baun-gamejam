import { db } from "./db";
import { AppError } from "./errors";

/** DB tabanlı sabit pencere hız sınırlayıcı (tek sunucu/çok sunucu fark etmeksizin tutarlı). */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const now = new Date();
  const windowStart = new Date(now.getTime() - windowSec * 1000);
  const rec = await db.rateLimit.findUnique({ where: { key } });
  if (!rec || rec.windowStart < windowStart) {
    await db.rateLimit.upsert({ where: { key }, create: { key, count: 1, windowStart: now }, update: { count: 1, windowStart: now } });
    return;
  }
  if (rec.count >= limit) throw new AppError("Çok fazla deneme yaptınız. Lütfen biraz sonra tekrar deneyin.", 429);
  await db.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
}
