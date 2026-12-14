import { headers } from "next/headers";
import { sha256, sessionSecret } from "./crypto";

/** Uygulamanın önündeki güvenilir ters vekil sayısı (Render/Caddy/Nginx = 1). 0: X-Forwarded-For'a hiç güvenilmez. */
export function trustedProxyHops() {
  const n = Number(process.env.TRUSTED_PROXY_HOPS ?? "1");
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : 1;
}

/**
 * X-Forwarded-For'dan istemci IP'si. Listenin SOLU istemcinin kontrolündedir (sahte değer eklenebilir);
 * her güvenilir vekil gerçek karşı ucu SAĞA ekler. Bu yüzden sağdan `hops`'uncu değer alınır.
 * Liste beklenenden kısaysa (vekil zinciri eksik) eldeki en soldaki değer kullanılır.
 */
export function pickClientIp(xff: string | null | undefined, hops = trustedProxyHops()): string | null {
  if (hops <= 0) return null;
  const parts = (xff ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  return (parts[Math.max(0, parts.length - hops)] ?? "").slice(0, 64) || null;
}

export async function clientIp() {
  const h = await headers();
  return pickClientIp(h.get("x-forwarded-for")) ?? "local";
}
/** IP'yi asla ham saklamayız — loglarda kişisel veri olmaması için hash'lenir. */
export async function ipHash() {
  return sha256((await clientIp()) + sessionSecret("")).slice(0, 32);
}
